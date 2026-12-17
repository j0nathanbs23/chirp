#!/usr/bin/env bash
#
# Installs the Android build toolchain Chirp needs, without sudo and without
# Gradle: a Temurin JDK 17, the Android command-line tools, platform 33 and
# build-tools 34.0.0.
#
# Why: scripts/build-apk.sh needs JAVA_HOME, ANDROID_SDK_ROOT, android.jar and
# aapt2, and a machine that only has the repo has none of them.
#
# Usage:
#   scripts/setup-toolchain.sh            # install (or reuse) the toolchain
#   scripts/setup-toolchain.sh --check    # report what is missing, exit 2, no download
#
# Env overrides:
#   CHIRP_TOOLCHAIN_ROOT  install root            (default: $HOME/android-build)
#   CHIRP_JDK_URL         Temurin 17 archive URL  (default: resolved from api.adoptium.net)
#   CHIRP_CMDLINE_ZIP     command-line tools zip  (default: dl.google.com, pinned build)
#   SDK_PLATFORM          platform to install     (default: android-33)
#   BUILD_TOOLS           build-tools to install  (default: 34.0.0)
#
# The layout matches what scripts/build-apk.sh expects:
#   $ROOT/jdk/bin/java
#   $ROOT/sdk/platforms/android-33/android.jar
#   $ROOT/sdk/build-tools/34.0.0/aapt2
#
set -euo pipefail

ROOT="${CHIRP_TOOLCHAIN_ROOT:-$HOME/android-build}"
SDK="$ROOT/sdk"
JDK="$ROOT/jdk"
CMDLINE="$SDK/cmdline-tools/latest"
DOWNLOADS="$ROOT/downloads"
SDK_PLATFORM="${SDK_PLATFORM:-android-33}"
BUILD_TOOLS="${BUILD_TOOLS:-34.0.0}"
CMDLINE_BUILD="11076708"

CHECK_ONLY=0
if [[ "${1:-}" == "--check" ]]; then
  CHECK_ONLY=1
fi

say() { printf '%s\n' "$*"; }
fail() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

for tool in curl tar unzip; do
  command -v "$tool" >/dev/null 2>&1 || fail "required tool not found: $tool"
done

# ── platform detection ───────────────────────────────────────────────────────

os_name="$(uname -s)"
arch_name="$(uname -m)"

case "$os_name" in
  Linux) adoptium_os="linux" ;;
  Darwin) adoptium_os="mac" ;;
  *) fail "unsupported OS: $os_name (this script targets Linux and macOS)" ;;
esac

case "$arch_name" in
  x86_64 | amd64) adoptium_arch="x64" ;;
  arm64 | aarch64) adoptium_arch="aarch64" ;;
  *) fail "unsupported architecture: $arch_name" ;;
esac

case "$adoptium_os" in
  linux) cmdline_suffix="linux" ;;
  mac) cmdline_suffix="mac" ;;
esac

JDK_URL="${CHIRP_JDK_URL:-https://api.adoptium.net/v3/binary/latest/17/ga/${adoptium_os}/${adoptium_arch}/jdk/hotspot/normal/eclipse}"
CMDLINE_URL="${CHIRP_CMDLINE_ZIP:-https://dl.google.com/android/repository/commandlinetools-${cmdline_suffix}-${CMDLINE_BUILD}_latest.zip}"

# ── what is already there ────────────────────────────────────────────────────

have_jdk() { [[ -x "$JDK/bin/java" ]]; }
have_cmdline() { [[ -x "$CMDLINE/bin/sdkmanager" ]]; }
have_platform() { [[ -f "$SDK/platforms/$SDK_PLATFORM/android.jar" ]]; }
have_build_tools() { [[ -x "$SDK/build-tools/$BUILD_TOOLS/aapt2" ]]; }

missing=()
have_jdk || missing+=("jdk (Temurin 17)")
have_cmdline || missing+=("cmdline-tools ($CMDLINE_BUILD)")
have_platform || missing+=("platform $SDK_PLATFORM")
have_build_tools || missing+=("build-tools $BUILD_TOOLS")

print_env() {
  say ""
  say "Add these to your shell (or prefix individual build commands):"
  say "  export JAVA_HOME=\"$JDK\""
  say "  export ANDROID_SDK_ROOT=\"$SDK\""
  say "  export PATH=\"\$JAVA_HOME/bin:\$PATH\""
}

if [[ ${#missing[@]} -eq 0 ]]; then
  java_line="$("$JDK/bin/java" -version 2>&1)"
  java_line="${java_line%%$'\n'*}"
  say "Toolchain already complete at $ROOT — nothing to do."
  say "  java:        $java_line"
  say "  android.jar: $SDK/platforms/$SDK_PLATFORM/android.jar"
  say "  aapt2:       $SDK/build-tools/$BUILD_TOOLS/aapt2"
  print_env
  exit 0
fi

say "Toolchain at $ROOT is missing: ${missing[*]}"

if [[ $CHECK_ONLY -eq 1 ]]; then
  say ""
  say "Run without --check to install them."
  exit 2
fi

# ── downloads ────────────────────────────────────────────────────────────────

mkdir -p "$ROOT" "$DOWNLOADS"

fetch() {
  local url="$1" target="$2"
  if [[ -s "$target" ]]; then
    say "    reusing $target"
    return
  fi
  say "    GET $url"
  curl -fsSL --retry 3 --retry-delay 2 -o "$target.part" "$url" ||
    fail "download failed: $url"
  mv "$target.part" "$target"
}

if ! have_jdk; then
  say "==> JDK 17 ($adoptium_os/$adoptium_arch)"
  jdk_archive="$DOWNLOADS/jdk17-${adoptium_os}-${adoptium_arch}.tar.gz"
  fetch "$JDK_URL" "$jdk_archive"

  say "    extracting"
  unpack="$DOWNLOADS/jdk-unpack"
  rm -rf "$unpack"
  mkdir -p "$unpack"
  tar -xzf "$jdk_archive" -C "$unpack"
  # macOS archives nest the runtime under Contents/Home, hence the search.
  release_file="$(find "$unpack" -maxdepth 4 -type f -name release -print -quit)"
  jdk_home=""
  if [[ -n "$release_file" ]]; then
    jdk_home="$(dirname "$release_file")"
  fi
  [[ -n "$jdk_home" && -x "$jdk_home/bin/java" ]] || fail "could not find the JDK inside $jdk_archive"
  rm -rf "$JDK"
  mv "$jdk_home" "$JDK"
  rm -rf "$unpack"
fi

export JAVA_HOME="$JDK"
export PATH="$JDK/bin:$PATH"
have_jdk || fail "JDK still missing at $JDK"

if ! have_cmdline; then
  say "==> Android command-line tools"
  cmdline_zip="$DOWNLOADS/cmdline-tools-${cmdline_suffix}-${CMDLINE_BUILD}.zip"
  fetch "$CMDLINE_URL" "$cmdline_zip"

  say "    extracting"
  unpack="$DOWNLOADS/cmdline-unpack"
  rm -rf "$unpack"
  mkdir -p "$unpack"
  unzip -q "$cmdline_zip" -d "$unpack"
  [[ -d "$unpack/cmdline-tools" ]] || fail "unexpected archive layout in $cmdline_zip"
  rm -rf "$CMDLINE"
  mkdir -p "$SDK/cmdline-tools"
  mv "$unpack/cmdline-tools" "$CMDLINE"
  rm -rf "$unpack"
fi

export ANDROID_SDK_ROOT="$SDK"
export ANDROID_HOME="$SDK"

if ! have_platform || ! have_build_tools; then
  say "==> SDK packages: $SDK_PLATFORM, build-tools $BUILD_TOOLS"
  sdkmanager="$CMDLINE/bin/sdkmanager"
  "$sdkmanager" --version >/dev/null 2>&1 || fail "sdkmanager at $sdkmanager is not runnable"

  # Licences have to be accepted before anything installs; the tools print a lot.
  yes | "$sdkmanager" --sdk_root="$SDK" --licenses >"$DOWNLOADS/licenses.log" 2>&1 || true

  # shellcheck disable=SC2086
  "$sdkmanager" --sdk_root="$SDK" "platforms;$SDK_PLATFORM" "build-tools;$BUILD_TOOLS" |
    tail -n 5
fi

# ── verify ───────────────────────────────────────────────────────────────────

say ""
say "==> Verifying"
java_line="$("$JDK/bin/java" -version 2>&1)"
java_line="${java_line%%$'\n'*}"
say "    $java_line"
"$CMDLINE/bin/sdkmanager" --version 2>/dev/null | tail -1 | sed 's/^/    sdkmanager /'
[[ -f "$SDK/platforms/$SDK_PLATFORM/android.jar" ]] ||
  fail "android.jar missing at $SDK/platforms/$SDK_PLATFORM/android.jar"
[[ -x "$SDK/build-tools/$BUILD_TOOLS/aapt2" ]] ||
  fail "aapt2 missing at $SDK/build-tools/$BUILD_TOOLS/aapt2"

say "    android.jar: $SDK/platforms/$SDK_PLATFORM/android.jar"
say "    aapt2:       $SDK/build-tools/$BUILD_TOOLS/aapt2"
say ""
say "Toolchain ready. Next: npm run build && node scripts/inline-web.mjs && scripts/build-apk.sh"
print_env
