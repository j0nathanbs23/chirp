#!/usr/bin/env bash
#
# Builds a debug-signed APK without Gradle, straight through the SDK tools:
#   aapt2 -> javac -> d8 -> zip -> zipalign -> apksigner
#
# Usage:
#   scripts/build-apk.sh                # packages ./dist (the web build)
#   scripts/build-apk.sh path/to/dist   # packages another web build
#
# Writes the signed APK to artifacts/chirp-debug.apk — that folder is the
# deliverable, so it survives a clean of the web build output in ./dist.
#
# Env overrides: ANDROID_SDK_ROOT, JAVA_HOME, BUILD_TOOLS (default 34.0.0),
#                PLATFORM (default 33), CHIRP_BUILD_DIR (default /tmp/chirp-apk-build),
#                APK_OUT (default $ROOT/artifacts/chirp-debug.apk),
#                CHIRP_KEYSTORE (default android/chirp-debug.keystore)
#
set -euo pipefail

# "--release" signs with the release key and writes chirp-release.apk; the default
# stays the debug build that installs over itself.
MODE="debug"
if [[ "${1:-}" == "--release" ]]; then
  MODE="release"
  shift
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/tmp/android-build/sdk}}"
JAVA_HOME="${JAVA_HOME:-/tmp/android-build/jdk}"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

BUILD_TOOLS="${BUILD_TOOLS:-34.0.0}"
PLATFORM="${PLATFORM:-33}"
WEB_DIR="${1:-${WEB_DIST:-$ROOT/dist}}"
WORK="${CHIRP_BUILD_DIR:-/tmp/chirp-apk-build}"
OUT="${APK_OUT:-$ROOT/artifacts/chirp-$MODE.apk}"

AAPT2="$SDK/build-tools/$BUILD_TOOLS/aapt2"
D8="$SDK/build-tools/$BUILD_TOOLS/d8"
ZIPALIGN="$SDK/build-tools/$BUILD_TOOLS/zipalign"
APKSIGNER="$SDK/build-tools/$BUILD_TOOLS/apksigner"
ANDROID_JAR="$SDK/platforms/android-$PLATFORM/android.jar"
JAVAC="$JAVA_HOME/bin/javac"
KEYTOOL="$JAVA_HOME/bin/keytool"
APP="$ROOT/android/app"

for tool in "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER" "$JAVAC" "$KEYTOOL" "$ANDROID_JAR"; do
  if [[ ! -e "$tool" ]]; then
    echo "Missing build dependency: $tool" >&2
    echo "See README.md for the one-time toolchain setup." >&2
    exit 1
  fi
done

if [[ ! -f "$WEB_DIR/index.html" ]]; then
  echo "No web build at $WEB_DIR/index.html — build the web app first (npm run build)." >&2
  exit 1
fi

if [[ $(wc -c < "$WEB_DIR/index.html") -lt 2048 ]]; then
  echo "Warning: $WEB_DIR/index.html is only $(wc -c < "$WEB_DIR/index.html") bytes — this looks like a placeholder, not a real web build." >&2
  if [[ "${ALLOW_PLACEHOLDER:-0}" != "1" ]]; then
    echo "Set ALLOW_PLACEHOLDER=1 to package it anyway." >&2
    exit 1
  fi
fi

rm -rf "$WORK"
mkdir -p "$WORK/assets/www" "$WORK/classes" "$WORK/dex" "$WORK/res" "$(dirname "$OUT")"

echo "==> Staging web assets"
cp "$WEB_DIR/index.html" "$WORK/assets/www/index.html"
if [[ -d "$WEB_DIR/media" ]]; then
  cp -R "$WEB_DIR/media" "$WORK/assets/www/media"
fi
if [[ -d "$ROOT/public/media" ]]; then
  mkdir -p "$WORK/assets/www/media"
  cp -R "$ROOT/public/media/." "$WORK/assets/www/media/"
fi

echo "==> Compiling resources"
"$AAPT2" compile --dir "$APP/src/main/res" -o "$WORK/res/resources.zip"

echo "==> Linking manifest and assets"
"$AAPT2" link \
  -o "$WORK/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP/src/main/AndroidManifest.xml" \
  -A "$WORK/assets" \
  "$WORK/res/resources.zip"

echo "==> Compiling Java"
find "$APP/src/main/java" -name '*.java' > "$WORK/sources.txt"
if ! "$JAVAC" -source 8 -target 8 -bootclasspath "$ANDROID_JAR" \
    -d "$WORK/classes" @"$WORK/sources.txt" 2> "$WORK/javac.log"; then
  cat "$WORK/javac.log" >&2
  exit 1
fi

echo "==> Dexing"
find "$WORK/classes" -name '*.class' > "$WORK/classes.txt"
"$D8" --min-api 24 --lib "$ANDROID_JAR" --output "$WORK/dex" @"$WORK/classes.txt"

echo "==> Packaging"
cp "$WORK/base.apk" "$WORK/unsigned.apk"
(cd "$WORK/dex" && zip -q -X "$WORK/unsigned.apk" classes.dex)
"$ZIPALIGN" -p -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"

echo "==> Signing ($MODE)"
# The key lives in the project so it survives rebuilds and restores: reusing one
# key is what lets a new APK install over the old one instead of failing with a
# signature mismatch.
if [[ "$MODE" == "release" ]]; then
  KEYSTORE="${CHIRP_RELEASE_KEYSTORE:-$ROOT/android/chirp-release.keystore}"
  PASSFILE="$KEYSTORE.pass"
  mkdir -p "$(dirname "$KEYSTORE")"
  if [[ ! -f "$KEYSTORE" ]]; then
    PASS=$(head -c 32 /dev/urandom | base64 | tr -d '/+=' | head -c 28)
    "$KEYTOOL" -genkeypair -keystore "$KEYSTORE" -storetype PKCS12 \
      -storepass "$PASS" -keypass "$PASS" -alias chirp \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -dname "CN=Chirp,O=Chirp,C=US" >/dev/null 2>&1
    printf '%s' "$PASS" > "$PASSFILE"
    chmod 600 "$KEYSTORE" "$PASSFILE"
    echo "    new release key at $KEYSTORE (password kept in $PASSFILE)"
    echo "    keep both private: they are what updates of a shared build depend on."
  fi
  KS_PASS="$(cat "$PASSFILE")"
  "$APKSIGNER" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
    --v4-signing-enabled false --out "$OUT" "$WORK/aligned.apk"
else
  KEYSTORE="${CHIRP_KEYSTORE:-$ROOT/android/chirp-debug.keystore}"
  mkdir -p "$(dirname "$KEYSTORE")"
  if [[ ! -f "$KEYSTORE" ]]; then
    "$KEYTOOL" -genkeypair -keystore "$KEYSTORE" -storetype PKCS12 \
      -storepass android -keypass android -alias androiddebugkey \
      -keyalg RSA -keysize 2048 -validity 10000 \
      -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
    echo "    no key found — generated a NEW debug key at $KEYSTORE"
    echo "    APKs signed with it will not install over copies signed with a previous key."
  fi
  "$APKSIGNER" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
    --v4-signing-enabled false --out "$OUT" "$WORK/aligned.apk"
fi

echo "==> Verifying"
"$APKSIGNER" verify --print-certs "$OUT" | sed -n '1,3p'

echo
echo "APK: $OUT"
