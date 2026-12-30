# Zoitify

An ad-free **Android** music player with real YouTube Music playback, lossless add-ons and a modern Apple Music x Spotify style UI. No ads, no subscription, no telemetry. Your data stays on your device. The same code also runs in a browser for development.

[**Download Zoitify 3.6.0 APK**](https://github.com/Auragotrukia/zoitify/releases/tag/v3.6.0)

![Zoitify home screen](docs/screenshots/v34-mobile-home.png)

Mobile screens: [Welcome](docs/screenshots/v34-mobile-welcome.png) · [Home](docs/screenshots/v34-mobile-home.png) · [Full player](docs/screenshots/v34-mobile-player.png) · [Player layout](docs/screenshots/v34-mobile-player-classic.png) · [Profile](docs/screenshots/v34-mobile-profile.png) · [RPC customization](docs/screenshots/v34-mobile-rpc-preview.png) · [Playable free add-ons](docs/screenshots/v33-mobile-addons.png)

> Zoitify is an independent project. It is not connected to or endorsed by Spotify, YouTube or any other player. The built-in catalog is original demo music made for this project and is no longer shown on Home. Spotify's public API has no scrobble endpoint, so Send listens to Spotify adds each song to a playlist called Zoitify Listens on your own account; Last.fm and ListenBrainz still receive real scrobbles.

## What is new in 3.6.0 (Android)

- **In-app Discord login (BitChord method)**: on Android, the Discord page now has a **Sign in with Discord** button. It opens the real `discord.com/login` page in a native WebView inside Zoitify (password, passkey, 2FA and captcha work on Discord's own page). A URL watcher notices when sign-in finishes, reads the account token from a same-origin iframe's `localStorage` through `alert()`, checks the token shape and Discord host, then stops the WebView and returns the token. Zoitify validates it with Discord and turns on the RPC connection. Disconnect clears Discord's cookies and web storage. The paste-token flow stays as a fallback. Same public method as BitChord uses; Zoitify's own Kotlin code, not BitChord code. See [docs/KIZZY-RPC.md](docs/KIZZY-RPC.md).
- **Live RPC checks**: `node scripts/live-rpc-check.mjs` runs the real RPC code against the real Discord gateway and REST API with a made-up token. 4/4 passed: v9 HELLO received, IDENTIFY rejected with close code 4004, `/users/@me` rejection handled, external-assets endpoint reachable and refusing auth. A real account token was not used, so live presence, artwork and buttons on a real account are still unverified.

## What is new in 3.5.0 (Android)

- **Kizzy/BitChord-style Discord RPC**: Zoitify now uses the same Discord connection method as Kizzy and BitChord's port of it. It identifies as the Discord web session (Android Chrome user agent, `X-Super-Properties`), not as the Discord Android app. Artwork is mirrored through Discord's external-assets endpoint (`mp:` keys), buttons are sent as labels plus `metadata.button_urls`, and activity type plus "show on small card" are supported. Heartbeat ACK watchdog and backoff reconnect added. See [docs/KIZZY-RPC.md](docs/KIZZY-RPC.md).
- **RPC customization additions**: per-preset Discord Application ID (needed for artwork and buttons; make a free app at discord.com/developers/applications), activity type (Listening/Playing/Watching/Competing), what the small card shows, `{song_name}` / `{artist_name}` / `{album_name}` placeholders, and a preview that draws the buttons.
- **Discord token**: the help text now says clearly that the token must come from the Discord web page, because the connection is now a web session. An in-app Discord login WebView is not included.
- **Spotify login on Android fixed**: the Spotify login page now opens in the system browser Custom Tab (`@capacitor/browser`) and returns through `zoitify://callback`. Official OAuth PKCE with your own Client ID; no password is collected and no Spotify cookies are stored.

## What is new in 3.4.0 (Android)

- **Professional default look**: Midnight is the default again, cleaned up: neutral charcoal, one white accent, 14 px cards, subtle borders, no glow blobs or glass gradients. Liquid Glass and Frost are optional themes in Appearance.
- **Tap feedback fixed**: the blue rectangle that Android WebView drew on button taps is gone (`-webkit-tap-highlight-color: transparent` everywhere). Buttons now use a short press scale, a small brightness change and a keyboard-only focus ring. Accessibility feedback stays.
- **First-launch welcome**: a new screen asks for your display name and an optional profile picture (saved small on this device). You can skip it, and change the name or photo later in Profile. No badges or fake account labels.
- **Kizzy-style RPC customization**: a dedicated screen with live preview, application name, details and state templates, large and small artwork plus text, elapsed and remaining time, show/hide artist and album, and multiple saved presets with one active preset. Works on Zoitify's own Discord connection. Kizzy itself has no public API, so the app cannot connect to Kizzy; the page says so. Discord does not show buttons on account connections, so button fields are marked unsupported and are not sent. See [docs/AUDIT-3.4.md](docs/AUDIT-3.4.md).
- **Spotify ad notice**: when Spotify's official currently-playing API reports `currently_playing_type: "ad"`, a small dismissible notice says "An advertisement is currently playing in Spotify." A normal song is never marked as an ad, and Zoitify never skips or blocks ads.
- **Player upgrade**: dynamic blurred artwork background (or solid), artwork size, three layouts (Studio, Classic, Lyrics), quick controls for speed, crossfade, sleep timer and layout, plus audio output and playback speed rows in the Audio tab.
- **YouTube Music page**: explains the real limit. InnerTubeX has no OAuth login for apps; only cookie sessions, which Zoitify will not store. It lists what works without an account.
- **Settings hub** reorganized: Appearance, Player, Playback & audio, Integrations, Discord RPC, Spotify, YouTube Music, Add-ons, Privacy & storage, About.
- **Add-on SDK v2 fields**: `developer`, `category` and declared permissions are validated and shown; docs/ADDONS.md documents the manifest.
- **Not done / not possible**: Kizzy IPC (no API exists), YouTube Music account sign-in (no supported secure auth), Discord RPC buttons on account connections, fake premium labels, and a native Kotlin rewrite of the UI.

## What is new in 3.3.0 (Android)

- **Liquid Glass by default**: a new glass look with an aurora background, frosted panels, glowing edges and rounded cards. The theme is now the default; all earlier themes are still there.
- **Your name, no hard-coded name**: the greeting on Home shows your display name. Set it in Profile, or leave it empty to use your Discord or Spotify account name. Nothing hard-codes a name.
- **AI Picks on Home with real songs**: Home now loads real songs, not the demo catalog. On Android it asks YouTube Music through InnerTubeX; in the browser it uses the public Deezer catalog with real titles, artists, covers and 30-second previews. AI Picks are re-ranked every hour and move songs you played before closer. True lengths and full streams of YouTube Music songs play in the Android app.
- **Discord sign-in page**: a proper login page under Profile with a Discord logo, token field, profile card, live connection state and switches for presence and audio quality. Discord does not allow email and password sign-in from other apps, so the page explains the token steps instead of faking a password form.
- **Spotify sign-in page**: a matching Spotify login page (Authorization Code + PKCE with your own Client ID), connected profile card, library shortcut and logout.
- **Send listens to Spotify**: when enabled, every song you finish in Zoitify is added to the private playlist **Zoitify Listens** on your Spotify account. Play that playlist in Spotify with Discord's Spotify connection on and Discord shows **Listening to Spotify**. The full player also has a Send to Spotify button when Spotify is connected. Discord Rich Presence from Zoitify itself still works with the Discord token login.
- **Lyrics**: LRCLIB lookup now shows a loading state for streamed songs, then synced, word-by-word lyrics. Tested in the browser with a real song.
- **Text overflow fixed**: long titles, artist names, account names, add-on descriptions and messages now wrap or shorten cleanly, so text stays on screen at 390 px phone width. The dead "Home sections" switch list was removed.
- **Add-ons page redesigned**: a new page with counts (add-ons on, tracks, quality tagged), Play all / Shuffle, the sample add-on, add-on cards with a switch, delete and Lossless / Hi-Res / Dolby Atmos badges, and the real API v2 JSON installer in Settings.
- **APKs**: rebuilt as 3.3.0 (versionCode 6), still per ABI.

## What is new in 3.2.0 (Android)

- **New UI in the style of the reference photos** (Apple Music x Spotify): dark rounded cards, a Home screen with greeting, Featured card, Recently Played and Made for You shelves, a Search screen with category tiles, Trending list and Browse Categories, a Your Library screen with pill filters and rows, a Profile hub with stacked Theme preview cards, and a floating mini player above the bottom tab bar. Desktop keeps a sidebar and a wide layout.
- **Real songs from YouTube Music**: Search and Home now use **InnerTubeX** directly. Search YouTube Music, tap a song and it plays in the player with cover, title, artist, duration and queue. InnerTubeX is built in and always on; there is no switch to enable it.
- **Apple Music style full player**: large rounded artwork with an accent glow, big title, green heart, progress, shuffle / prev / play / next / repeat, a **quality pill** and an **Audio tab with live codec info** (quality badge, codec, bitrate, sample rate, bit depth, channels, source, audio engine, buffer ahead).
- **Lossless, Hi-Res and Dolby Atmos add-ons**: add-on tracks can declare `codec`, `bitDepth`, `sampleRate`, `bitrate`, `channels`, `lossless`, `hires` and `dolbyAtmos`. The player shows a "Lossless", "Hi-Res Lossless" or "Dolby Atmos" badge for those streams and shows the values as declared by the add-on. No label is added without the add-on declaring it.
- **Synced lyrics for streamed songs**: YouTube Music and add-on tracks are looked up in the public LRCLIB database. Word-by-word highlight, line seek, timing offset and share still work.
- **Discord Rich Presence** with the full token flow (connect with account token, live title, artist, album, artwork, timestamps and play/pause, privacy switch) plus the local PC bridge mode.
- **Synced inner player and lyrics**, add-on management restyled like the photos, and all earlier features (themes, accent colours, EQ, Audio Lab, crossfade, sleep timer, scrobbling, local files, offline downloads, backup, Replay).
- **Names removed**: references to other apps were removed from the repo, docs, UI and package metadata.
- **APKs**: see the download section below.

## What was new in 3.1.0 (Android)

- **Native Kotlin playback engine**: Media3 / ExoPlayer with a MediaSessionService foreground service. Android streams play in the native player with background playback, notification and lock-screen controls, headset/Bluetooth buttons, speed/pitch control, skip silence and an Android equalizer + bass boost. (The UI is still React in Capacitor; it was not rewritten in Jetpack Compose.)
- **InnerTubeX** (`MetrolistGroup/innertubex`, GPL-3.0) integrated as a Kotlin library: YouTube Music search and stream resolution (PO tokens, client fallback).
- **Source manager** (`src/lib/sources.js`): ordered providers, retry with the next provider, and a true source + audio-quality display.
- **Add-on API v2**: version information, compatibility checks (`apiVersion`, `minAppVersion`), capabilities and permissions fields, update links with user-confirmed updates, and a documented interface in [docs/ADDONS.md](docs/ADDONS.md). Add-ons stay declarative JSON: no downloaded code runs in the app.
- **More themes**: **Frost**, **Classic Dark**, **Minimal**, **Light** and **Dynamic Artwork** (background follows the album colour), plus an **accent colour** override for any theme.
- See [docs/SOURCES.md](docs/SOURCES.md) for the source layer, InnerTubeX details and the LegacyX status.

## What was new in 3.0.0 (Android)

- **Android app** built with Capacitor 9 (`app.zoitify.music`), with APKs for arm64, arm32 and universal.
- **New app logo** (the green wave play mark) as the launcher icon, adaptive icon, splash screen and in-app brand.
- **Token-based Discord Rich Presence**: paste your Discord account token and Zoitify connects to Discord's user gateway as "Discord Android". The PC bridge mode is still there under **Local bridge (PC)**.
- **Add-ons**: install small JSON add-ons (from JSON, a link, or the built-in sample "Archive Gems") that add extra playable songs from stream URLs. Add-on tracks show up in Search, the Add-ons page and play with crossfade, equalizer and all player features.
- **Spotify login**: Authorization Code + PKCE with your own Spotify app Client ID. Loads your liked songs and playlists. In-app playback uses Spotify's Web Playback SDK; otherwise the track opens in the Spotify app and plays through your account.
- **YouTube Music token login**: connect with your own YouTube Music cookie. Loads your liked songs and playlists; in-app streaming is best-effort and falls back to opening the track in YouTube Music.
- **Themes**: Midnight, **Liquid Glass** (frosted, glossy, glowing panels), AMOLED Black, Aurora, Ocean, Ember. Pick one in **Settings -> Look -> Theme**.
- **Lock screen and notification player**: native Android media session with play/pause, next/previous, 10 s seek, scrub, cover art, title, artist and live progress. Headphone and Bluetooth buttons work through the media session.

## Download and install

Get the APKs from the [v3.6.0 release](https://github.com/Auragotrukia/zoitify/releases/tag/v3.6.0) (earlier versions stay available too):

| File | Use |
| --- | --- |
| `Zoitify-3.6.0-arm64-v8a.apk` | Most phones (64-bit ARM) |
| `Zoitify-3.6.0-armeabi-v7a.apk` | Older 32-bit ARM phones |
| `Zoitify-3.6.0-universal.apk` | Any ARM phone, if you are not sure |

| File | Size (bytes) | SHA-256 |
| --- | --- | --- |
| `Zoitify-3.6.0-arm64-v8a.apk` | 17,105,370 | `58597a1aeee00955757bf86dbde6e6394d00bdb0513c234dead34f01c6177545` |
| `Zoitify-3.6.0-armeabi-v7a.apk` | 17,104,148 | `ff667d9d484e6611fbaaf11524e7b2342ae830c3880c0f4d09e4538e2879d947` |
| `Zoitify-3.6.0-universal.apk` | 17,120,609 | `29f1f656565e0ee5fb53ca2e5a6e2ca4fd077c7f3d0e6cad51efde170a205a94` |

The app needs **Android 8.0 (API 26) or newer**. It is signed with a self-signed release key (bundled in `android/` so the same key can sign updates); Android will ask you to allow installs from your browser or file manager the first time.

Each APK now has a real ABI split. A small native library (`libzoitify_abi.so`, built with the NDK for each ABI) reports the build ABI in the app and makes the files different: the arm64 APK contains only `lib/arm64-v8a/`, the armeabi-v7a APK contains only `lib/armeabi-v7a/`, and the universal APK contains both. That is why the three APK sizes now differ.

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
- **Discord Rich Presence**, two modes: account token (Android) or local PC bridge
- **Spotify login** (own app Client ID, PKCE): liked songs, playlists, in-app playback or open in Spotify
- **YouTube Music token login**: liked songs, playlists, best-effort in-app stream or open in YouTube Music
- **Scrobbling to Last.fm** and **ListenBrainz** with an offline queue; Spotify cannot receive listens from other apps, so Zoitify also exports your listens as JSON

**Android**
- **Lock screen and notification player** (media session service, foreground playback, artwork from the current cover)
- Back button closes sheets and walks back through views
- Logo launcher icon (adaptive), dark splash screen

## Connect accounts

### Discord token

1. Open **Settings -> Connect -> Discord Rich Presence**.
2. Pick **Token (Android)** and turn on "Show what I play on Discord".
3. Get your account token: on a computer, open discord.com in a browser, log in, open Developer Tools -> Network, click a request to `/api/`, copy the `Authorization` request header value.
4. Paste it and press **Connect Discord**. Zoitify validates the token with Discord and connects to the user gateway.

**Use at your own risk.** Discord has no official API for this. Zoitify connects with your user token and identifies as "Discord Android". This is unofficial and Discord may treat it as a Terms of Service violation (account limits are possible). The token stays on your device and is sent only to Discord. Never share it.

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

- Package: `app.zoitify.music`, version 3.6.0 (versionCode 9), minSdk 26, targetSdk 37. Native build: NDK 28.2.13676358, CMake 3.22.1 (one small ABI tag library).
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
src/lib/discordRpc.js        token-based Discord gateway client + activity builder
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
docs/screenshots/            screenshots (3.2 home, search, library, profile, player, themes, add-ons, light theme)
docs/ADDONS.md               add-on interface (API v2), compatibility and security model
docs/SOURCES.md              playback architecture, source manager, InnerTubeX, LegacyX status
```

## Known limits

- Discord token mode is unofficial and can stop working if Discord changes its gateway or restricts the account.
- Spotify in-app playback needs Premium and a DRM-capable browser; in the Android app tracks open in Spotify.
- YouTube Music in-app streaming is best-effort; the fallback opens the official app. InnerTubeX resolves the stream on Android, but YouTube can still refuse a stream for some tracks.
- Not done in 3.2.0: a native Kotlin/Jetpack Compose UI rewrite (the UI is still React in Capacitor), Android Auto browsing, home-screen widgets, native crossfade/reverb/balance (those stay web-only; native has EQ, bass boost, speed/pitch, skip silence), offline local playback through Media3 (local files and offline copies use WebView audio), and automatic verification of add-on lossless / Dolby Atmos claims (the app shows what the add-on declares and relies on the device decoder for playback).
- LegacyX could not be identified or verified (see [docs/SOURCES.md](docs/SOURCES.md)); no adapter was written for it.
- Zoitify was built and verified in a Linux cloud environment (web build, browser tests at phone and desktop sizes, add-on and lyrics logic tests, Kotlin compile, NDK/CMake build, APK build, signature and manifest inspection). The 3.3.0 APKs were not installed on a physical Android phone or emulator, so native playback, the Media3 notification/lock screen, InnerTubeX search/stream resolution, the native ABI library call, LRCLIB lyrics on Android and the equalizer were not exercised at runtime; real Discord, Spotify and YouTube Music accounts were not used for testing. The browser build was checked with real songs and the Spotify playlist flow was checked against a mock Spotify API.

## License

MIT. See [LICENSE](LICENSE).
