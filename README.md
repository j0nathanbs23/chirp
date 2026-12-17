# Chirp

A quiet X / Twitter reader. No ads, no trackers, no login.

Chirp is a React app that also ships as one installable Android 13 app (an APK of
about 394 kB). On the phone it opens `x.com` and `twitter.com` links and shows the
post, its thread, its replies and its media.

![Chirp timeline](ui-preview.png)

## What it does

- **For you** tab: bundled sample posts. It works with no account and no network.
- **Following** tab: the accounts you list, merged newest first, read from a public
  mirror that needs no account.
- **Post view**: the post, the posts before it in the thread, up to 12 replies per
  page, polls, quoted posts and photos or videos. Posts marked sensitive stay
  hidden until you tap them.
- **Media viewer**: tap a photo or video and it opens in a floating window, as wide
  as the screen. Close it with the X, a tap outside, or the back button.
- **Profiles**: an account's header, bio and recent posts. Search finds an account
  by handle, a post by link or id, or a profile by link.
- **Settings**: the following list, the mirror address, and the state of X link
  handling on the phone.
- **Read-only by design**: there are no likes, replies, posting or notifications.

| Profile | Settings |
| --- | --- |
| ![Profile](profile-preview.png) | ![Settings](settings-preview.png) |

## Run it in a browser

Needs Node 20.19 or newer (or 22.12 or newer) and npm.

```bash
git clone https://github.com/j0nathanbs23/chirp.git
cd chirp
npm install
npm run dev       # http://localhost:3001
```

Other commands:

```bash
npm test                         # 19 unit tests
npm run build                    # TypeScript check + Vite build to dist/
node scripts/inline-web.mjs      # inlines CSS and JS into dist/index.html
```

## Build the Android app

Built APKs are not in this repository, so build the APK yourself:

```bash
scripts/setup-toolchain.sh           # JDK 17, Android SDK 33, build-tools 34; no sudo
export JAVA_HOME="$HOME/android-build/jdk"
export ANDROID_SDK_ROOT="$HOME/android-build/sdk"
npm run build
node scripts/inline-web.mjs
scripts/build-apk.sh                 # -> artifacts/chirp-debug.apk
scripts/build-apk.sh --release       # -> artifacts/chirp-release.apk
```

Install a built APK with `adb install -r artifacts/chirp-debug.apk`, or copy it
to the phone and open it.

`build-apk.sh` goes straight through the Android SDK tools (`aapt2`, `javac`,
`d8`, `zipalign`, `apksigner`). It does not need Gradle. The UI is a single
`index.html` loaded from `assets/www`, so the WebView never loads the interface from
the network.

### Signing

| build | key | output |
| --- | --- | --- |
| `build-apk.sh` | `android/chirp-debug.keystore` | `artifacts/chirp-debug.apk` |
| `build-apk.sh --release` | `android/chirp-release.keystore` (+ `.pass`) | `artifacts/chirp-release.apk` |

The keys are **not** in this repository (`.gitignore` keeps them out), because
anyone with the release key and its password can sign an update that Android
treats as yours. The script makes a new key on the first build.

Keep the same key between builds: a new APK signed with a new key will not install
over an old copy (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`); you must uninstall the old
copy first. `CHIRP_KEYSTORE` and `CHIRP_RELEASE_KEYSTORE` point at other key files.

## Where the content comes from

One source, in this order:

1. **`api.fxtwitter.com/2`**: a public mirror that needs no account, cookie or
   token. `/conversation/{id}` gives a post, the posts before it in the thread and
   a page of replies plus a cursor. `/status/{id}` gives one post.
   `/profile/{handle}` and `/profile/{handle}/statuses` give accounts and their
   posts.
2. **`publish.twitter.com/oembed`**: post text and author only, used when the
   mirror cannot be reached. The reply is marked `fallback: true`, so the screen
   says what is missing.

X's own timeline and conversation endpoints need a session. That is why *For you*
shows bundled sample posts and *Following* reads only the accounts you list.

Every reply is cached by path in the app cache folder and served from the cache
when a request fails. A post you opened before still shows offline. The mirror
address can be changed in settings, for networks that block the default one.

## Opening X links in the app

The Android activity declares `VIEW` / `DEFAULT` / `BROWSABLE` filters over https
for `x.com`, `www.x.com`, `mobile.x.com`, `twitter.com`, `www.twitter.com`,
`mobile.twitter.com` and `m.twitter.com`.

**Android 12 and later will not hand these links over by themselves.** A third-party
app cannot pass App Links verification for `x.com`: that needs
`https://x.com/.well-known/assetlinks.json`, which only X controls. Since Android
12, unverified web links open in the default browser with no chooser.

To use Chirp for X links, approve each domain by hand: Settings → Apps → Chirp →
Open by default → *Open supported links*, then tick `x.com` and `twitter.com`. If
the official X app is installed, turn its link handling off first: Android lets
only one app own a domain.

`Bridge.linkStatus()` reports the state of each domain.

### Share target

The activity also accepts `ACTION_SEND` with `text/plain` and `text/uri-list`. So
**Share → Chirp** from Chrome, Messages, Gmail or any other app opens the first
x.com or twitter.com link in the text. This needs no approval, and it is the
reliable path on Android 12 and later.

### Links inside posts

Links in post text go through one router (`openLink` in `src/App.tsx`):

- a `/user/status/123` link opens the post view,
- an `@handle` opens the profile,
- an X link the reader cannot show shows a notice,
- any other link opens in the browser through `Bridge.openExternally`.

A link from another app replaces the stack, so back returns to the timeline.
`MainActivity.shouldOverrideUrlLoading` also stops the WebView from loading any
http(s) URL, so a link can never open x.com inside the app.

## Project layout

```
src/          React UI, the only renderer for sample and live posts
  components/ timeline card, post screen, media grid, media viewer, profile, settings
  lib/        link parsing, text entities, number and date formatting, viewer event
android/      Android shell: WebView activity, mirror client, disk cache, manifest
scripts/      APK build, toolchain setup, HTML inliner
public/media/ sample photos for the bundled posts
artifacts/    media screenshots; built APKs land here too (not committed)
```

`public/media/` holds the two sample photos that the bundled posts show in the
*For you* tab.

## Sample and live posts use one renderer

Bundled posts (the *For you* tab) are `LivePost` objects, built in `src/data.ts`
with their sample replies. A post opened from the timeline goes through the same
`PostScreen` whether it is bundled or live, and a single `LivePostCard` draws both.

## Media in posts and grids

Each attachment in a multi-photo grid keeps its own shape (aspect ratio). A cell
stretches to the tallest picture in its row, and a blurred copy of the same picture
fills the height that is left. Photos fade into that fill at the bottom edge.
Videos show a poster and a play circle; a tap opens the viewer, where they play
with controls.

| Grid | Viewer |
| --- | --- |
| ![Grid](artifacts/media-grid.png) | ![Viewer](artifacts/media-viewer.png) |

## JS bridge (`window.ChirpAndroid`)

| method | purpose |
| --- | --- |
| `ready()` | page booted; the app then sends any pending link |
| `linkStatus()` | JSON `{"x":boolean,"twitter":boolean}` |
| `openLinkSettings()` | opens the app's "Open by default" settings screen |
| `openExternally(url)` | opens a system chooser without Chirp itself |
| `resolvePost(id, cursor, requestId)` | post, posts before it, replies (`cursor` empty for page 1) |
| `resolveProfile(handle, requestId)` | account and its recent posts |
| `resolveTimeline(requestId)` | every account in the stored list, newest first |
| `following()` / `setFollowing(json)` | the account list, as a JSON array string |
| `mirror()` / `setMirror(value)` | mirror address override |
| `share(url)` / `copy(text)` | system share sheet / clipboard |
| `version()` | JSON `{"name":"1.2","code":3}` |
| `exit()` | finishes the activity, used when back has nothing to pop |

The app calls into the page with `chirpOpen(url)`, `chirpPost`, `chirpProfile` and
`chirpTimeline`, each with `(requestId, json)`. Payloads:

```json
{"ok":true,"post":{…},"thread":[…],"replies":[…],"cursor":"…","fallback":false,"cached":false}
{"ok":true,"account":{…},"posts":[…],"cached":false}
{"ok":true,"posts":[…],"cached":false}
```

`cached` is true when the mirror could not be reached and the disk cache answered.
The page then says the content is a saved copy.

A post looks like this:

```json
{"id":"20","url":"https://x.com/jack/status/20","text":"…","timestamp":1142986814,
 "dateLabel":"21 Mar 2006, 20:50",
 "author":{"handle":"jack","name":"jack","bio":"…","avatar":"https://…","banner":"",
           "followers":12439539,"verified":true},
 "media":[{"kind":"photo","url":"https://…?name=medium","alt":"…","width":1200,"height":800}],
 "poll":{"choices":[{"label":"Yes","count":1,"percentage":60}],"totalVotes":2,
         "endsAt":"…","timeLeft":"1 day left"},
 "quote":{…}|null,"sensitive":false,"repostedBy":{"handle":"NASA","name":"NASA"}|null,
 "likes":1,"replies":1,"reposts":1,"views":1}
```

A failed request returns `{"ok":false,"error":"…"}`. Each request carries a
`requestId`, so a slow answer for a screen you already left is dropped.

Back is the page's decision. `onBackPressed` asks `window.chirpBack()`, which closes
the media viewer or pops the view stack. It calls `Bridge.exit()` only when the
stack is empty. The stack and the active tab are saved to `localStorage`
(`chirp-view`), so the app comes back to the same screen after it is closed.

## Checks

- `npm test`: 19 unit tests over link parsing, text entities and formatting.
- `npm run build`: TypeScript check plus the Vite build. `scripts/inline-web.mjs`
  then inlines the bundle and checks that its bytes survived.
- `scripts/build-apk.sh`: `javac`, `d8`, `apksigner`. `aapt dump badging` reports
  `versionCode='3' versionName='1.2'`, `targetSdkVersion:'33'`, the INTERNET
  permission and the launcher activity.
- Mirror replies were checked live: `/2/status/20`, `/2/conversation/20`
  (33 replies plus a cursor), `/2/profile/{handle}` (`{code, message, user}`),
  `/2/profile/{handle}/statuses`, and the photo and video attachment shapes.
- The web layer was run in a browser with a fake bridge: following timeline,
  profile, thread, quote, poll, sensitive reveal, reply paging, settings, back,
  view restore after reload, grid shapes and the media viewer.

**Not checked on a device:** WebView rendering, video playback, the JS bridge on
Android, real link interception, the native HTTP path from a phone's network, and
the system back gesture. All checks above used a desktop browser.

## Known limits

- Opening X links on tap needs the manual domain approval above. A third-party
  app has no way around it.
- Search finds a profile from a handle. X's search API is not open without an
  account.
- You keep the following list by hand (up to 25 accounts). There is no login to
  import it.
- No notifications, and no way to like, reply or post.
