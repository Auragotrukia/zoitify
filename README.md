# Zoitify

An ad-free web music player with BitChord and Mochy-style features. No account, no ads, no subscription, no telemetry. It runs fully in the browser and keeps your data on your device.

> Zoitify is an independent project. It does not stream Spotify or YouTube Music, and it is not connected to or endorsed by Spotify, YouTube, BitChord or Mochy. The catalog is original demo music made for this project. Spotify's public API does not let other apps send listens into an account, so scrobbling goes to Last.fm and ListenBrainz instead.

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
- Three full player styles: Studio, Classic (single centered column), Lyrics (lyrics take the stage)
- Glass blur levels: Full, Lite, Off
- Home section switches (hide Top Picks, Gacha, Mixes, Recently played, New releases, Artists)

**Library and discovery**
- Search across songs, albums, artists and genres
- Liked Songs, playlists (create, add, remove, delete), local files (MP3, WAV, OGG, M4A, FLAC, with `Artist - Title` parsing)
- **Top Picks**: picks from artists you play and like, rotates each day
- **Gacha pick**: roll for a random song from the catalog
- **Offline downloads**: save a track into the browser cache and play it without a network
- **Service worker** (production builds) for the offline app shell

**Listening history and Replay**
- History view with timestamps, play again and remove
- **Replay**: minutes, plays, top songs, top artists, top albums, a 14-day chart, and a downloadable PNG share card
- Plays count at half the song (or 4 minutes), the same rule Last.fm and ListenBrainz use

**Integrations**
- **Discord Rich Presence** through a small local bridge: track, artist, album, cover, live progress and an optional audio-quality line
- **Scrobbling to Last.fm** (browser sign-in with your own API key and shared secret)
- **Scrobbling to ListenBrainz** (user token)
- Plays wait in an **offline queue** and go out when the network or the service is back
- Spotify has no endpoint that accepts listens from other apps; Zoitify explains this in the app and can export your listens as JSON

**Your data**
- Likes, playlists, history, downloads list and settings live in `localStorage` and Cache Storage
- Export and import a JSON backup (sign-in keys and tokens are never put in a backup)
- Sign-in keys and tokens stay in this browser only

## Run it

You need Node.js 18+ and npm.

```bash
npm install

# The demo audio is generated, not committed. Needs Python 3, numpy and ffmpeg:
python3 -m pip install numpy
python3 scripts/synth.py        # writes 12 MP3s into public/music/

npm run dev                     # http://localhost:3001
npm run build && npm run preview
```

Audio files: 12 original instrumental tracks (4 albums, 3 songs each) synthesized by `scripts/synth.py`.

## Discord Rich Presence

Rich Presence needs the Discord desktop app, because only local apps can reach Discord's IPC socket. Zoitify talks to it through a small bridge with no dependencies.

1. Create a Discord application at <https://discord.com/developers/applications> (New Application) and copy its **Application ID**.
2. Start the bridge in the project folder:

   ```bash
   npm run presence          # listens on http://127.0.0.1:8765
   # or: PORT=8765 DISCORD_CLIENT_ID=... node bridge/presence-bridge.mjs
   ```

3. Keep the Discord desktop app open. In Zoitify, open **Settings -> Connect -> Discord Rich Presence**, paste the Application ID, turn on "Show what I play on Discord", and press **Check bridge**.

The bridge only binds to `127.0.0.1`. It shows track, artist and album, a cover image, live progress (while playing) and, if you turn it on, an audio-quality line. The Application ID is not a secret; no bot token is used.

## Scrobbling

- **Last.fm**: create a free API account at <https://www.last.fm/api/account/create>, paste the API key and shared secret in **Settings -> Connect**, press "Connect with Last.fm", approve in the Last.fm tab, then press "Finish connection".
- **ListenBrainz**: copy your user token from <https://listenbrainz.org/settings/> and save it in **Settings -> Connect**.
- A play counts at half the song or 4 minutes (tracks must be longer than 30 seconds). Scrobbles are queued when offline and sent later.
- Last.fm write calls are sent as form POSTs. If the browser hides the reply (CORS), Zoitify resends the request as an opaque POST, so the scrobble still goes through.

## Project layout

```
bridge/presence-bridge.mjs   Discord Rich Presence bridge (Node, no dependencies)
public/                      icons, manifest, service worker, covers, generated music
scripts/synth.py             original demo track generator (numpy + ffmpeg)
scripts/fake-discord-ipc.mjs test helper: fakes the Discord IPC socket without Discord
src/App.jsx                  app state, playback core, queue, listening and integrations glue
src/styles.css, src/zoitify.css theme and component styles
src/lib/audio.js             Web Audio graph: EQ, bass boost, reverb, balance, fades, Automix
src/lib/scrobble.js          Last.fm and ListenBrainz senders, offline queue
src/lib/presence.js          client for the presence bridge
src/lib/offline.js           offline downloads via Cache Storage
src/lib/listens.js           listen threshold, Replay stats, Top Picks
src/lib/md5.js               MD5 for Last.fm request signatures
src/components/              views: Home, Search, Library, Replay, History, FullPlayer, Settings
```

## License

MIT. See [LICENSE](LICENSE).
