# Zoitify add-on interface (API v2)

Add-ons let users add playable music without changing the app. This document is
the interface contract between Zoitify and an add-on manifest.

## What an add-on is

An add-on is a **declarative JSON manifest**. It lists tracks and stream links.
It is data, not code.

- Zoitify never executes downloaded code. There is no script engine, no WebView
  add-on host and no `eval` of add-on content.
- Zoitify never runs add-on code inside the main application.
- An add-on cannot read app data, files, accounts, tokens or the network by
  itself. The app only fetches the manifest URL the user enters (and, when the
  user confirms an update, the `updateUrl` from the installed manifest).
- Installed add-ons are stored in `localStorage` under `zoitify:addons:v1`.

## Manifest fields

```json
{
  "id": "my-addon",
  "name": "My Add-on",
  "version": "1.2.0",
  "apiVersion": 2,
  "minAppVersion": "3.1.0",
  "description": "My stream list",
  "homepage": "https://example.com/addon",
  "updateUrl": "https://example.com/addon.json",
  "capabilities": ["tracks"],
  "permissions": ["network"],
  "tracks": [
    {
      "title": "Song name",
      "artist": "Artist",
      "album": "Album",
      "duration": 180,
      "src": "https://example.com/song.mp3",
      "cover": "https://example.com/cover.jpg"
    }
  ]
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `id` | no | Slug. Defaults to a slug of `name`. Used as the identity for updates. |
| `name` | yes | Shown in the UI. Max 60 characters. |
| `version` | no | Defaults to `1.0.0`. Used for update checks. |
| `apiVersion` | no | Defaults to `1`. `2` is the current interface. A higher value is rejected with a clear message. |
| `minAppVersion` | no | Rejected when the app is older than this value. |
| `description` | no | Max 300 characters. |
| `homepage` | no | `http(s)` link, informational only. Not opened automatically. |
| `updateUrl` | no | `http(s)` link to a newer manifest with the **same `id`**. Checked only when the user presses "Check for update"; installed only after the user confirms. |
| `capabilities` | no | What the add-on provides. Only `tracks` is implemented today. |
| `permissions` | no | Informational today (declarative add-ons cannot access anything). Reserved for future reviewed capabilities. |
| `tracks` | yes | 1 to 500 entries. Each needs `title`, `artist` and an `http(s)` `src`. `duration` is seconds, `cover` an `http(s)` image. |

Limits and validation: strings are trimmed and length-limited, non-http(s)
stream URLs are dropped, and a manifest with no valid track is rejected.

## Interface methods and current status

The design goal is a stable interface with clearly defined operations. The
table shows what API v2 actually implements. Nothing is marked as supported
unless it works in the app.

| Operation | Purpose | API v2 status |
| --- | --- | --- |
| Search | Find tracks by text | **Not implemented** for third-party add-ons. Add-on tracks are searched locally with the catalog. |
| Track information | Title, artist, album, duration, cover | **Supported** (from the manifest). |
| Album information | Album name | **Supported** as a text field on the track; no separate album objects. |
| Artist information | Artist name | **Supported** as a text field; no bios or artist pages. |
| Playlist information | Named track groups | **Not implemented**. One add-on is one track list. |
| Stream resolution | Turn a track into a playable URL | **Supported**: `src` is used as given. On Android it plays in Media3; in the browser it must allow CORS. |
| Lyrics | Timed or plain lyrics | **Not implemented** for add-ons. |
| Authentication | Tokens or login | **Not implemented**. Add-ons must use stream URLs that are publicly reachable; do not put secrets in a manifest. |
| Playback capabilities | Declare what the add-on can do | Declared through `capabilities`; only `tracks` is recognised. |

If a future version adds remote catalog/search/auth methods, they will be
specified as a reviewed HTTP contract with explicit user consent before this
document and `ADDON_API_VERSION` change.

## Compatibility with existing add-on formats

Zoitify's manifest format is its own. No compatibility with an external add-on
format (for example a provider plug-in format from another music app) is
claimed. Any such format would need to be inspected and tested first.

## Update flow

1. The user presses **Check for update** on an installed add-on that has `updateUrl`.
2. Zoitify fetches and validates the manifest. It must have the same `id`.
3. If `version` is higher (dotted numeric compare), Zoitify shows the old and new
   versions and asks for confirmation.
4. Only after **Install update** is the add-on replaced. **Not now** changes nothing.
5. Automatic updates never happen.

## Error reporting

- Invalid JSON, missing fields, unsupported `apiVersion`, too-new `minAppVersion`,
  network failures, wrong-id updates and non-http(s) links produce a readable
  message in the Add-ons settings panel.
- A stream that fails to play triggers the normal player error path and the
  source manager can retry another provider.

## Install, enable, disable, remove

Settings -> Add-ons: install from a link, paste JSON, or install the sample
"Archive Gems". Each installed add-on shows its version, API version and track
count, and has an enable/disable switch and a remove button. Disabled add-ons
contribute no tracks.


## Lossless, Hi-Res and Dolby Atmos (API v2)

An add-on can declare the audio quality of each track. The app shows the
declared values in the player's quality pill and Audio tab. It does not measure
or verify them, so only declare what your source really serves.

```json
{
  "title": "Song name",
  "artist": "Artist",
  "album": "Album",
  "duration": 240,
  "src": "https://example.com/song.flac",
  "codec": "FLAC",
  "bitDepth": 24,
  "sampleRate": 96000,
  "bitrate": 4608000,
  "channels": 2,
  "lossless": true,
  "hires": true
}
```

- `lossless: true` (or a codec such as FLAC, ALAC, WAV, PCM, APE, DSD) shows **Lossless**.
- `hires: true`, or a lossless stream above 16-bit / 48 kHz, shows **Hi-Res Lossless**.
- `dolbyAtmos: true` shows **Dolby Atmos**. Playback still depends on the
  device decoder: if the phone cannot decode the stream, Media3/WebView reports
  a playback error and the app does not pretend it played.
- `bitDepth`, `sampleRate`, `bitrate`, `channels` and `codec` are shown in the
  Audio tab with the label "declared by the add-on".


## Add-on SDK v2 (Zoitify 3.4)

An add-on is a declarative JSON manifest. Zoitify never downloads or runs add-on code.

Fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Stable id (slug). Reinstalling replaces the same id. |
| `name` | string | Shown name. |
| `version` | semver string | Add-on version. |
| `developer` | string | Developer or author name. |
| `category` | string | One of `streaming`, `metadata`, `lyrics`, `artwork`, `discovery`, `scrobbling`, `playback`, `other`. |
| `apiVersion` | number | Add-on API version. Current: 2. Newer manifests are rejected. |
| `minAppVersion` | semver string | Minimum Zoitify version. |
| `description` | string | Short description (max 300 chars). |
| `capabilities` | string[] | What the add-on provides. `tracks` is the only capability the engine uses today. |
| `permissions` | string[] | Declared needs, e.g. `network:archive.org`. Informational: no code runs, so the app cannot enforce more than network access by track URLs. |
| `homepage` | https URL | Optional info page. |
| `updateUrl` | https URL | Manifest of a newer version. Installed only after the user confirms. |
| `tracks` | object[] | 1-500 tracks: `title`, `artist`, `album`, `duration`, `src` (https), `cover`, `codec`, `container`, `bitrate`, `sampleRate`, `bitDepth`, `channels`, `lossless`, `hires`, `dolbyAtmos`. |

Quality labels (`Lossless`, `Hi-Res Lossless`, `Dolby Atmos`) are shown only when the
manifest declares the matching fields, and the app marks them as declared by the add-on.

Modules reserved for future SDK versions (names only, not executed): metadata, lyrics,
artwork, discovery, scrobbling, playback. An add-on that declares them is shown as
"declared only" and does not change core playback.
