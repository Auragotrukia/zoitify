# Playback and music sources

This document describes how playback works after 3.1.0, what each source is,
and what was verified.

## Architecture

```
React UI (src/)  ──audio.js──►  Media3 backend on Android  ──► ZoitifyNativePlugin (Kotlin)
   │                                  │                              │
   │                                  └─(fallback) WebView audio     ├─ PlaybackService (Media3 MediaSessionService + ExoPlayer)
   │                                                                 └─ InnerTubeSource (InnerTubeX, Kotlin)
   └─ sources.js (source manager) ── resolvePlayable(track)
```

- **UI**: the existing React 19 + Vite app inside Capacitor 9 (`android/` is the
  shell). It was not rewritten in Kotlin/Jetpack Compose.
- **Playback engine (Android)**: `PlaybackService.kt`, a Media3
  `MediaSessionService` with an `ExoPlayer`. It plays one resolved stream at a
  time; queue, shuffle and repeat stay in `src/App.jsx` and receive `ended`,
  `next` and `prev` events from the service. The `MediaSession` provides the
  notification, lock screen, headset and Bluetooth controls.
- **Audio engine adapter**: `src/lib/audio.js` keeps the same API for the UI.
  On Android it sends http(s) streams and bundled `asset:///public/...` tracks
  to Media3; `blob:` streams (local imports, offline copies) and the browser use
  the Web Audio graph. If native playback fails, the track is retried once in
  the WebView audio element.
- **Native effects**: Android `Equalizer` (the 6 app bands are mapped onto the
  device bands by centre frequency) and `BassBoost` (app 0-15 dB mapped to
  0-1000 strength). Speed and pitch use ExoPlayer `PlaybackParameters`; skip
  silence uses ExoPlayer's `skipSilenceEnabled`.
- **Quality display**: `PlaybackService.readState()` reports the actual
  `Format` (MIME type, codec, bitrate, sample rate, channel count) plus
  position/duration/buffered state. The full player and Stats for nerds show
  engine, source name and stream details.

## Source manager (`src/lib/sources.js`)

`resolvePlayable(track, { exclude })` tries providers in priority order and
returns `{ url, headers, source, quality, provider }`, or throws with per-provider
errors. A failed stream can be retried with that provider in `exclude`.

Built-in providers, highest priority first:

| Priority | id | Matches | Returns |
| --- | --- | --- | --- |
| 1 | `local` | `track.isLocal` | the local file URL |
| 2 | `innertubex` | track has `videoId` and the app runs on Android | resolved audio URL + request headers + codec/bitrate/sample rate/client |
| 3 | `addon` | `track.isAddon` with an http(s) src | the add-on stream URL |
| 4 | `catalog` | every track | the offline `blob:` copy if downloaded, else the bundled file |

Helpers: `matchKey(track)` (normalised title + first artists + 10-second
duration bucket) and `dedupeTracks(list)` remove duplicates by id/videoId/match
key. `formatQuality()` and `bitrateLabel()` build the labels shown in the UI.

Adding a provider means adding one entry to `PROVIDERS`. A provider that needs
native code gets a `@PluginMethod` in `ZoitifyNativePlugin.kt` and a small
wrapper in `src/lib/nativePlayer.js`.

## InnerTubeX

- Project: **https://github.com/MetrolistGroup/innertubex** by MetrolistGroup
  (Kotlin Multiplatform library for YouTube's InnerTube APIs; licence
  **GPL-3.0**; README lists Metrolist, Vivi Music and other open-source players as users).
- Verified facts used here: search, player/browse, stream extraction
  (`YouTubeStreams.resolve` returning `PlayableStream.Direct` / `Hls` / `Sabr`),
  PO token minting on Android through `WebViewTokenProvider` (runs BotGuard in
  the `:potoken` process, declared in our manifest), Ktor 3.6.2 and
  kotlinx-serialization runtime dependencies, JitPack coordinates.
- Version used: JitPack build of `main` commit `9470423464` (2026-12-26). The
  released `v0.14.0` artifact on JitPack does not contain `YouTubeStreams`,
  `PlayableStream` or `WebViewTokenProvider`, so the commit build is pinned in
  `android/variables.gradle`. Replacing it with a release is a one-line change
  once a release contains the stream API.
- Integration in this app (`InnerTubeSource.kt`):
  - `search(query, limit)` calls `InnerTube.search(YouTubeClient.WEB_REMIX, query)`
    and parses `musicResponsiveListItemRenderer` items (title, artists, album,
    duration, thumbnail, videoId).
  - `resolve(videoId)` calls `YouTubeStreams.resolve(videoId, ContentHints(wantVideo = false))`
    and returns the direct/HLS URL, headers, codec, bitrate, sample rate and the
    client name InnerTubeX chose. `PlayableStream.Sabr` (segmented stream) is not
    playable by this player yet and returns a clear error.
  - Exposed to JS as `ZoitifyNative.innertubeSearch` and
    `ZoitifyNative.innertubeResolve` (`src/lib/nativePlayer.js`).
  - The YouTube Music view uses `innertubeSearch` for its search box, and
    `resolveYtStream` tries InnerTubeX before the older JS InnerTube player call.
- Authentication/token management: the app does not store YouTube credentials
  for InnerTubeX. Library access (liked songs, playlists) still uses the user's
  own YouTube Music cookie entered in Settings -> Connect, stored on the device
  and sent only to YouTube. InnerTubeX PO tokens are minted locally in the
  `:potoken` process and cached by the library; nothing is written to the repo.
- Compiler note: InnerTubeX and Ktor are compiled with newer Kotlin (2.4/2.5)
  than the Kotlin 2.2 bundled with AGP 9.4.1. The app compiles with
  `-Xskip-metadata-version-check`; the JVM bytecode is compatible.

Not verified at runtime: InnerTubeX search/resolve and stream playback were
compiled and packaged, but not run on a device or emulator in this environment.

## LegacyX

Status: **not verified; no adapter written.**

- The request named "LegacyX" as a music playback source and asked to inspect
  its exact implementation, API, licence and compatibility.
- A GitHub search for repositories named LegacyX found no music playback
  library or music source with that name (only unrelated projects such as the
  LegacyXperia ROM website and several TypeScript/Lua projects without music
  playback descriptions). No documentation, API or licence for a music-source
  "LegacyX" could be found.
- Because the identity cannot be verified, no API was invented and no
  unrelated project was substituted.
- Integration point, ready for a verified reference: add a `legacyx` entry to
  `PROVIDERS` in `src/lib/sources.js` (match rule, priority, `resolve(track)`)
  and, if it needs native code or credentials, a Kotlin adapter class under
  `android/app/src/main/java/app/zoitify/music/playback/` exposed through
  `ZoitifyNativePlugin`.

Please provide the exact LegacyX repository URL or documentation (API, licence,
language) to continue with this adapter.
