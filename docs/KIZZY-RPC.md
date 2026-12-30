# Kizzy-style Discord RPC in Zoitify (3.5.0)

Checked 2026-12-30.

## Where this comes from

- `dead8309/Kizzy` is a standalone Android app. Its own manifest has no API for other apps.
- `TeamBitChord/BitChord` (formerly kushagrasinghx/BitChord) ports Kizzy's RPC code into its app under
  `com.my.kizzy.*`: `KizzyRPC.kt`, `DiscordWebSocket.kt`, `ExternalAssets.kt`, and uses it in
  `com.music.bitchord.data.discord.DiscordRPC`. That is why BitChord "has Kizzy RPC": it carries the Kizzy code.
- Zoitify does not copy that code (BitChord and Kizzy are GPL/other licensed). Zoitify reimplements the same
  Discord protocol behaviour in JavaScript in `src/lib/discordRpc.js` and `src/lib/rpcCustom.js`.

## What BitChord/KizzyRPC sends, and what Zoitify now sends

| Part | Kizzy/BitChord behaviour | Zoitify 3.5.0 |
| --- | --- | --- |
| Login identity | Web session in Android Chrome, not the Discord Android app. A web token presented as the Android app can be revoked. | Same. Gateway IDENTIFY uses `os: Android`, `browser: Android Chrome`, `device: ""`. REST calls send the WebView Chrome UA (WebView `wv` marker removed) and `X-Super-Properties` (base64 JSON with `client_build_number` 352675). |
| Gateway version | `v=9` | `v=9`. Heartbeat ACK watchdog: a missed ACK drops the socket and reconnects. Reconnect backoff 4 s, doubling to 30 s. |
| Artwork | `POST /api/v9/applications/{appId}/external-assets` with `{"urls":[url]}` and the token. Result `external_asset_path` is used as `mp:<path>`. Needs an Application ID. | Same endpoint and `mp:` form. Resolved just before sending, cached per URL. Needs a Discord Application ID in the preset. If mirroring fails, the image is omitted. |
| Buttons | Up to 2 labels in `activity.buttons`, links in `activity.metadata.button_urls`, plus `application_id`. Labels are cut to 32 code points with an ellipsis. Invalid labels drop the whole card. | Same shape. Labels are cut to 32 code points with an ellipsis; non-http(s) links are skipped so one bad button never drops the card. Requires the Application ID. |
| Activity | `name`, `type` (listening 2, playing 0, watching 3, competing 5), `status_display_type` (name 0, state 1, details 2), details, state, timestamps start/end. | Same. Presets add Application ID, activity type and "Show on the small card". |
| Text variables | `{song_name}`, `{artist_name}`, `{album_name}` | Same names plus Zoitify's `{title}`, `{artist}`, `{album}`, `{quality}`, `{app}`. |
| Clear on stop | Sends an empty activity list and replays it after reconnect. | Same: `clearDiscordActivity()` stores an empty activity, sends `activities: []`, and READY replays the latest state. |
| Application ID | BitChord uses its own app id (`1543679166967193620`), which names the presence "BitChord". Kizzy's source uses its own id. | Zoitify has no Discord application of its own, so the Application ID is a per-preset field. Make a free app at discord.com/developers/applications, set its name (for example "Zoitify"), and paste its Application ID. Without it, Discord shows the text and time but no mirrored artwork or buttons. |

## Discord login token

The token must come from the Discord web client (discord.com in a browser: Developer Tools → Network → any
`/api/` request → `Authorization` header). A token copied from the Discord Android app is rejected when a web
token session is used. Zoitify does not run an in-app Discord login WebView, and does not ask for an email or
password. BitChord's in-app login is an Android WebView that loads the real discord.com login page and reads
`localStorage.token`; Zoitify's UI is a Capacitor WebView app, so this version keeps the copy-token flow.

## Spotify login

- Zoitify uses the official Spotify Authorization Code + PKCE flow with the user's own free Spotify app Client ID
  and redirect URI (`zoitify://callback` on Android, the page URL on the web). Spotify's password page is never
  shown inside Zoitify and no password is collected.
- 3.5.0 fixes Android login: the Spotify page now opens in a Custom Tab (`@capacitor/browser`, the system browser)
  instead of inside the app WebView. The `zoitify://callback` link returns to the app and the tab closes.
- BitChord's Spotify login is an in-app WebView that reads the `sp_dc` cookie and uses Spotify's private partner
  API. Zoitify does not use that private API or store Spotify cookies; it uses the official OAuth tokens.
