# Zoitify 3.4 audit and limits

Date: 2026-12-30. This file records what was checked before the 3.4 work and what the
external services really allow. It is a record, not marketing.

## Existing code (before 3.4)

- React 19 + Vite web UI in `src/`, wrapped by Capacitor 9 (`app.zoitify.music`).
- Native Kotlin layer in `android/app/src/main/java/app/zoitify/music/playback/`:
  `PlaybackService.kt` (Media3/ExoPlayer, MediaSessionService), `InnerTubeSource.kt`
  (InnerTubeX search and stream resolve), `ZoitifyNativePlugin.kt`, `NativeInfo.kt`.
- Player and library: `src/lib/audio.js` (Web Audio graph on web, native bridge on Android),
  `src/lib/sources.js` (provider chain, quality badges), `src/lib/lyrics.js` (LRCLIB),
  `src/lib/scrobble.js` (Last.fm, ListenBrainz), `src/lib/offline.js`.
- Accounts: `src/lib/discordRpc.js` (Discord user gateway, token), `src/lib/spotify.js`
  (OAuth PKCE, playlists, send listens), `src/lib/ytmusic.js` (InnerTubeX bridge).
- Add-ons: declarative JSON manifests, `src/lib/addons.js`, `AddonsPanel.jsx`,
  `AddonsView` in `ServicesView.jsx`. No downloaded code runs.
- UI bug found: Android WebView draws its default tap highlight (a blue box) on buttons
  because `-webkit-tap-highlight-color` was never set, and focus outlines existed only in
  a few places. The default theme was Liquid Glass, which the user asked to make optional.

## Kizzy RPC (github.com/dead8309/Kizzy, checked 2026-12-30)

- Kizzy is a standalone Kotlin app ("Discord Rich Presence manager for Android"). Minimum
  Android 8.1 (SDK 27). It connects to the Discord gateway itself.
- Its manifest exports only the launcher activity and a Quick Settings tile preference
  activity. There is no exported service, broadcast receiver, content provider or AIDL
  interface. Its docs (kizzydocs.vercel.app) describe its own UI features only.
- Its "App Detection" and "Media RPC" features read Android usage stats and media
  notifications inside Kizzy. Other apps do not call Kizzy.
- Result: Zoitify cannot "connect to Kizzy". 3.4 adds Kizzy-style custom RPC (app name,
  details, state, large/small artwork and text, timestamps, presets, live preview) on
  Zoitify's own Discord connection. The Discord page says this clearly.
- Discord does not show RPC buttons on account (user token) connections. Button fields
  are kept in presets for compatibility but are not sent and are marked as unsupported.

## InnerTubeX authentication (github.com/MetrolistGroup/innertubex, checked 2026-12-30)

- InnerTubeX keeps standard browse, search, account, playlist and player operations and
  offers "isolated authenticated sessions". Its README states such sessions contain
  sensitive cookies and SAPISID values.
- It does not document an OAuth device-code or browser login flow for third-party apps.
  Google does not give OAuth to the InnerTube API for this use.
- Result: Zoitify has no secure YouTube Music account sign-in to offer. The YouTube Music
  page explains this and lists what works without an account. Zoitify does not ask for a
  Google password and does not store Google cookies.

## Spotify and Discord "Listening to Spotify"

- Spotify's Web API has no endpoint that sets Discord presence. Discord shows
  "Listening to Spotify" only for playback on the user's connected Spotify account
  (Discord → Settings → Connections → Spotify).
- Zoitify supports the legitimate path: OAuth PKCE login, playlist write scope, and
  "Send listens to Spotify" adds finished songs to a private playlist "Zoitify Listens".
  Playing that playlist in Spotify lets Discord show real Spotify activity.
- Ads: the official `GET /me/player/currently-playing` response has
  `currently_playing_type`, which can be `"ad"`. Zoitify shows the notice only when the
  API returns `"ad"` with no item. It never skips or blocks ads.
  Source: developer.spotify.com/documentation/web-api/reference/get-the-users-currently-playing-track

## What 3.4 does not do

- No Kizzy IPC (none exists), no YouTube account sync (no supported secure auth),
  no fake premium or subscription labels, no fabricated audio quality.
