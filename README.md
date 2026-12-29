# Zoitify

An ad-free **Android** music player with BitChord and Mochy-style features. No ads, no subscription, no telemetry. Your data stays on your device. The same code also runs in a browser for development.

[**Download Zoitify 3.1.0 APK**](https://github.com/Auragotrukia/zoitify/releases/tag/v3.1.0)

![Zoitify with the Liquid Glass theme playing an add-on track](docs/screenshots/addons-player.png)

> Zoitify is an independent project. It is not connected to or endorsed by Spotify, YouTube, BitChord or Mochy. The built-in catalog is original demo music made for this project. Spotify's public API does not let other apps send listens into an account, so scrobbling goes to Last.fm and ListenBrainz instead.

## What is new in 3.1.0 (Android)

- **Native Kotlin playback engine**: Media3 / ExoPlayer with a MediaSessionService foreground service. Android streams now play in the native player with background playback, notification and lock-screen controls, headset/Bluetooth buttons, gapless options, speed/pitch control, skip silence and an Android equalizer + bass boost. (The UI is still the existing React + Capacitor app; it was not rewritten in Jetpack Compose.)
- **InnerTubeX** (`MetrolistGroup/innertubex`, GPL-3.0) integrated as a Kotlin library: YouTube Music search and stream resolution (PO tokens, client fallback). Used by the YouTube Music view and the source manager.
- **Source manager** (`src/lib/sources.js`): ordered providers, retry with the next provider, matching/dedupe helpers, and a true source + audio-quality display in the full player and Stats for nerds.
- **Add-on API v2**: version information, compatibility checks (`apiVersion`, `minAppVersion`), capabilities and permissions fields, update links with user-confirmed updates, and a documented interface in [docs/ADDONS.md](docs/ADDONS.md). Add-ons stay declarative JSON: no downloaded code runs in the app.
- **More themes**: **Frost**, **Classic Dark**, **Minimal**, **Light** and **Dynamic Artwork** (background follows the album colour), plus an **accent colour** override for any theme.
- See [docs/SOURCES.md](docs/SOURCES.md) for the source layer, InnerTubeX details and the LegacyX status.

## What was new in 3.0.0 (Android)

- **Android app** built with Capacitor 9 (`app.zoitify.music`), with APKs for arm64, arm32 and universal.
- **New app logo** (the green wave play mark) as the launcher icon, adaptive icon, splash screen and in-app brand.
- **Token-based Discord Rich Presence** like BitChord: paste your Discord account token and Zoitify connects to Discord's user gateway as "Discord Android". The PC bridge mode is still there under **Local bridge (PC)**.
- **Add-ons**: install small JSON add-ons (from JSON, a link, or the built-in sample "Archive Gems") that add extra playable songs from stream URLs. Add-on tracks show up in Search, the Add-ons page and play with crossfade, equalizer and all player features.
- **Spotify login**: Authorization Code + PKCE with your own Spotify app Client ID. Loads your liked songs and playlists. In-app playback uses Spotify's Web Playback SDK; otherwise the track opens in the Spotify app and plays through your account.
- **YouTube Music token login**: connect with your own YouTube Music cookie. Loads your liked songs and playlists; in-app streaming is best-effort and falls back to opening the track in YouTube Music.
- **Themes**: Midnight, **Liquid Glass** (frosted, glossy, glowing panels), AMOLED Black, Aurora, Ocean, Ember. Pick one in **Settings -> Look -> Theme**.
- **Lock screen and notification player**: native Android media session with play/pause, next/previous, 10 s seek, scrub, cover art, title, artist and live progress. Headphone and Bluetooth buttons work through the media session.

## Download and install

Get the APKs from the [v3.1.0 release](https://github.com/Auragotrukia/zoitify/releases/tag/v3.1.0):

| File | Use |
| --- | --- |
| `Zoitify-3.1.0-arm64-v8a.apk` | Most phones (64-bit ARM) |
| `Zoitify-3.1.0-armeabi-v7a.apk` | Older 32-bit ARM phones |
| `Zoitify-3.1.0-universal.apk` | Any ARM phone, if you are not sure |

The app needs **Android 8.0 (API 26) or newer**. It is signed with a self-signed release key (bundled in `android/` so the same key can sign updates); Android will ask you to allow installs from your browser or file manager the first time.

The app has no ABI-specific native C/C++ libraries (Kotlin and Media3 are JVM bytecode), so all three APKs contain the same code and each runs on both 64-bit and 32-bit ARM. The ABI splits are kept so the file names match what you asked for.

## Features

**Playback and sound**
- Queue, shuffle, repeat (off / all / one), seek, volume, next/previous, auto-advance
- Crossfade (0-12 s) and **Automix** (cuts the bass while one song fades into the next)
- 6-band equalizer with 7 presets and a custom mode
- **Audio Lab**: bass boost, room reverb, left/right balance, playback speed (0.5x-2x) with pitch lock on/off
- **Sleep timer** with live countdown and cancel
- **Stats for nerds**: source format, audio graph state, sample rate, latency, buffer ahead, rate, Audio Lab values

**Lyrics**
- Synced lyrics for every catalog song, click a line to jump
- **Word-by-word highlight** of the current line
- **Lyrics timing offset** (-1000 ms to +1000 ms)
- **Share lyric**: copies the current line as text

**Look**
- Six themes, including **Liquid Glass**
- Three full player styles: Studio, Classic, Lyrics
- Glass blur levels: Full, Lite, Off
- Home section switches (Top Picks, Gacha, Mixes, Recently played, New releases, Artists)

**Library and discovery**
- Search across songs, albums, artists, add-ons and genres
- Liked Songs, playlists, local files (MP3, WAV, OGG, M4A, FLAC, with `Artist - Title` parsing)
- **Add-ons** with playable stream tracks (see below)
- **Top Picks** and **Gacha pick**
- **Offline downloads** (Cache Storage) and an offline app shell

**Listening history and Replay**
- History view with timestamps, play again and remove
- **Replay**: minutes, plays, top songs, top artists, top albums, a 14-day chart, and a downloadable PNG share card
- Plays count at half the song (or 4 minutes), the same rule Last.fm and ListenBrainz use

**Integrations**
- **Discord Rich Presence**, two modes: account token (Android, like BitChord) or local PC bridge
- **Spotify login** (own app Client ID, PKCE): liked songs, playlists, in-app playback or open in Spotify
- **YouTube Music token login**: liked songs, playlists, best-effort in-app stream or open in YouTube Music
- **Scrobbling to Last.fm** and **ListenBrainz** with an offline queue; Spotify cannot receive listens from other apps, so Zoitify also exports your listens as JSON

**Android**
- **Lock screen and notification player** (media session service, foreground playback, artwork from the current cover)
- Back button closes sheets and walks back through views
- Logo launcher icon (adaptive), dark splash screen

## Connect accounts

### Discord token (BitChord-style)

1. Open **Settings -> Connect -> Discord Rich Presence**.
2. Pick **Token (Android, like BitChord)** and turn on "Show what I play on Discord".
3. Get your account token: on a computer, open discord.com in a browser, log in, open Developer Tools -> Network, click a request to `/api/`, copy the `Authorization` request header value.
4. Paste it and press **Connect Discord**. Zoitify validates the token with Discord and connects to the user gateway.

**Use at your own risk.** Discord has no official API for this. Zoitify connects with your user token and identifies as "Discord Android", the same method BitChord uses. This is unofficial and Discord may treat it as a Terms of Service violation (account limits are possible). The token stays on your device and is sent only to Discord. Never share it.

The bridge mode on the same screen is the official local RPC path for the desktop app (see [bridge/presence-bridge.mjs](bridge/presence-bridge.mjs)).

### Spotify

1. Open <https://developer.spotify.com/dashboard> and create a free app.
2. Add the Redirect URI `zoitify://callback` to the app settings. On the Android app also add the package name `app.zoitify.music` with the signing SHA-1 fingerprint listed below.
3. In Zoitify open **Settings -> Connect -> Your streaming accounts -> Spotify**, paste the **Client ID** and press **Log in with Spotify**.
4. When you return, Zoitify loads your liked songs and playlists under **Open my Spotify library**.

**Playback limits:** in-app playback uses Spotify's Web Playback SDK, which needs Spotify **Premium** and a browser with DRM. The Android WebView does not support the SDK, so in the Android app a selected track opens in the Spotify app and plays through your account. Without Premium, tracks also open in Spotify. Spotify's API has no endpoint that accepts listens/scrobbles from other apps.

### YouTube Music (token login)

1. Log in at <https://music.youtube.com> in a desktop browser.
2. Open Developer Tools -> Network, click any request and copy the whole `Cookie` request header (it must contain `SAPISID` or `__Secure-3PAPISID`).
3. In Zoitify open **Settings -> Connect -> YouTube Music (token login)**, paste it and press **Connect YouTube Music**.
4. **Open my YouTube Music library** lists your liked songs and playlists.

**Limits:** there is no official YouTube Music API for apps. Zoitify uses the same internal endpoints as the web player with your cookie (kept on the device, sent only to YouTube). Reading the library is reliable. Direct in-app streaming is best-effort (YouTube often requires a PoToken); when no stream comes back, the track opens in the YouTube Music app.

### Last.fm and ListenBrainz scrobbling

- **Last.fm**: create a free API account at <https://www.last.fm/api/account/create>, paste the API key and shared secret, press "Connect with Last.fm", approve in the Last.fm tab, then "Finish connection".
- **ListenBrainz**: copy your user token from <https://listenbrainz.org/settings/> and save it.
- Scrobbles wait in an offline queue and go out when the network is back.

## Add-ons

An add-on is a small JSON manifest with playable stream links:

```json
{
  "id": "my-addon",
  "name": "My Add-on",
  "version": "1.0.0",
  "description": "My own stream list",
  "tracks": [
    {
      "title": "Song name",
      "artist": "Artist",
      "album": "Album",
      "duration": 180,
      "src": "https://example.com/song.mp3"
    }
  ]
}
```

Install one in **Settings -> Add-ons** by pasting JSON, pasting a link to a JSON file, or pressing **Add sample add-on** (installs "Archive Gems", two songs from the Internet Archive). Enabled add-ons appear in the **Add-ons** page and in Search. On Android add-on streams play through Media3, so the stream server does not need CORS headers there; in the browser they play through the equalizer graph and need CORS. An add-on can hold up to 500 tracks.

Add-on API v2 adds `apiVersion`, `minAppVersion`, `capabilities`, `permissions`, `homepage` and `updateUrl`. Updates are only installed after you confirm them. The full interface, compatibility rules and security model are in [docs/ADDONS.md](docs/ADDONS.md).

## Lock screen player

On Android, remote and bundled streams play in the Kotlin Media3/ExoPlayer service (`PlaybackService`, a Media3 `MediaSessionService`). Its MediaSession drives the notification, lock screen, headphone and Bluetooth buttons and Android's media output switcher. Next/previous in the notification ask the app to change queue entry (the queue, shuffle and repeat logic stays in one place). Local imported files and offline `blob:` copies still use WebView audio; on the web the app uses the HTML audio element and the browser Media Session API.

## Android build from source

Requirements: Node.js 24+, JDK 21, Android SDK Platform 37 (`platforms/android-37.0`) and Build-Tools 37.0.0.

```bash
npm install

# Demo audio is generated, not committed (needs Python 3, numpy and ffmpeg):
python3 -m pip install numpy
python3 scripts/synth.py                 # writes 12 MP3s into public/music/

npx vite build
npx cap sync android
cd android && ./gradlew assembleRelease  # needs ANDROID_HOME / local.properties
```

Outputs in `android/app/build/outputs/apk/release/`: `app-arm64-v8a-release.apk`, `app-armeabi-v7a-release.apk` and `app-universal-release.apk`.

- Package: `app.zoitify.music`, version 3.1.0 (versionCode 4), minSdk 26, targetSdk 37.
- Native libraries: Media3 1.9.5 (ExoPlayer + session), InnerTubeX (JitPack build of `MetrolistGroup/innertubex` commit `9470423464`, GPL-3.0), Ktor 3.6.2. Gradle adds `https://jitpack.io` for InnerTubeX.
- Signing key: `android/zoitify-release.keystore` with `android/keystore.properties` (alias `zoitify`, store/key password `zoitify123`). It is a self-signed app key bundled so releases can be updated in place; do not reuse it for anything else.
- Signing certificate SHA-1: `147879498d93486d6a0a9e9705bf2eadcf7443a2`
- Signing certificate SHA-256: `3a85a6755b0dd02583d138e5e88919af87524f2cca036673fbcbd21ffce8fe7d`
- Icons: `node scripts/make-icons.mjs` (renders `public/icon.svg` into mipmaps and web icons); splash screens: `node scripts/make-splash.mjs`.
- The release build ships unminified (`minifyEnabled false`): Media3, Ktor and kotlinx.serialization need keep rules that are easy to get wrong, and the app is small.
- Kotlin is compiled with the compiler built into AGP 9.4.1 (Kotlin 2.2) using `-Xskip-metadata-version-check`, because InnerTubeX and Ktor are built with newer Kotlin versions (2.4/2.5) and are JVM-compatible.

## Run it in a browser (development)

```bash
npm install
python3 scripts/synth.py     # once, for the demo audio
npm run dev                  # http://localhost:3001
npm run build && npm run preview
```

Audio files: 12 original instrumental tracks (4 albums, 3 songs each) synthesized by `scripts/synth.py`.

## Project layout

```
android/                     Capacitor Android project (app.zoitify.music)
android/app/src/main/java/app/zoitify/music/playback/   Kotlin: PlaybackService (Media3), ZoitifyNativePlugin, InnerTubeSource (InnerTubeX), PlaybackBridge
bridge/presence-bridge.mjs   Discord Rich Presence bridge for the desktop app (Node, no dependencies)
public/                      logo icons, manifest, service worker, covers, generated music
scripts/synth.py             original demo track generator (numpy + ffmpeg)
scripts/make-icons.mjs       SVG -> PNG app icons / Android mipmaps
scripts/make-splash.mjs      renders the dark splash screens
scripts/fake-discord-ipc.mjs test helper: fakes the Discord IPC socket without Discord
src/App.jsx                  app state, playback core, queue, listening, presence and media session glue
src/styles.css, src/zoitify.css, src/themes.css   base styles and the six themes
src/lib/audio.js             audio engine: native Media3 backend on Android, Web Audio graph (EQ, bass boost, reverb, balance, fades, Automix) on the web
src/lib/nativePlayer.js      Capacitor bridge to the Kotlin playback + InnerTubeX methods
src/lib/sources.js           source manager: ordered providers, retry, matching/dedupe, quality labels
src/lib/discordRpc.js        token-based Discord gateway client (BitChord-style) + activity builder
src/lib/mediaSession.js      lock screen / notification player bridge
src/lib/addons.js            add-on manifests, validation and track mapping
src/lib/spotify.js           Spotify PKCE login, Web API and Web Playback SDK
src/lib/ytmusic.js           YouTube Music token login and InnerTube library calls
src/lib/http.js              fetch helper (native HTTP on Android, fetch on the web)
src/lib/scrobble.js          Last.fm and ListenBrainz senders, offline queue
src/lib/presence.js          client for the presence bridge
src/lib/offline.js           offline downloads via Cache Storage
src/lib/listens.js           listen threshold, Replay stats, Top Picks
src/lib/md5.js               MD5 for Last.fm request signatures
src/components/              views, panels and player components
docs/screenshots/            screenshots (add-ons player, connect, themes, light theme)
docs/ADDONS.md               add-on interface (API v2), compatibility and security model
docs/SOURCES.md              playback architecture, source manager, InnerTubeX, LegacyX status
```

## Known limits

- Discord token mode is unofficial and can stop working if Discord changes its gateway or restricts the account.
- Spotify in-app playback needs Premium and a DRM-capable browser; in the Android app tracks open in Spotify.
- YouTube Music in-app streaming is best-effort; the fallback opens the official app. InnerTubeX resolves the stream on Android, but YouTube can still refuse a stream for some tracks.
- Not done in 3.1.0: a native Kotlin/Jetpack Compose UI rewrite (the UI is still React in Capacitor), Android Auto browsing, home-screen widgets, native crossfade/reverb/balance (those stay web-only; native has EQ, bass boost, speed/pitch, skip silence), and offline local playback through Media3 (local files and offline copies use WebView audio).
- LegacyX could not be identified or verified (see [docs/SOURCES.md](docs/SOURCES.md)); no adapter was written for it.
- Zoitify was built and verified in a Linux cloud environment (web build, browser tests, Kotlin compile, APK build and APK inspection). The 3.1.0 APK was not installed on a physical Android phone or emulator, so native playback, the Media3 notification/lock screen, InnerTubeX stream resolution and the equalizer were not exercised at runtime; real Discord, Spotify and YouTube Music accounts were not used for testing.

## License

MIT. See [LICENSE](LICENSE).
