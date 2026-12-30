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

## Discord login: in-app WebView (3.6.0)

Since 3.6.0, Android has an in-app Discord login that uses the same method as BitChord. The native activity is
`android/app/src/main/java/app/zoitify/music/auth/DiscordLoginActivity.kt`, opened from the Discord page
("Sign in with Discord") through `ZoitifyNative.discordLogin`.

- **Real page**: it loads `https://discord.com/login` in an Android WebView with JavaScript and DOM storage on.
  The user agent has the WebView markers (`; wv`, `Version/x`) removed, so Discord serves the full login page
  instead of the old "Android Browser 4.0" shell that renders blank. Password, passkey, 2FA and captcha all work
  on Discord's own page. Zoitify never sees the password.
- **Host guard**: the WebView only navigates on `discord.com`, `*.discord.com`, `discordapp.com` and
  `*.discordapp.com`. Any other link is blocked.
- **URL watcher**: `shouldOverrideUrlLoading`, `doUpdateVisitedHistory` (also fires for `pushState`) and
  `onPageFinished` watch the page. When the URL leaves `/login` and `/register` (Discord lands on `/app` or
  `/channels/@me`), the watcher starts to harvest.
- **Token read**: a small script drops a same-origin `iframe` into the page, reads
  `frame.contentWindow.localStorage.token`, removes the iframe and sends the value back with `alert()`. Discord
  hides `localStorage` from the top-level window once the app boots, but a fresh same-origin iframe still sees
  the key. The value arrives in `WebChromeClient.onJsAlert`; no JavaScript bridge is exposed to the page.
- **Guard on the value**: only a Discord page and a token-shaped value (50–300 characters, no whitespace,
  exactly two dots) are accepted. Empty or wrong values are retried every 500 ms, at most 12 times, then the
  window closes and the page shows a message. Any other `alert()` from the page is ignored.
- **After capture**: the WebView stops loading and goes to `about:blank` before the activity finishes, so the
  web client does not open a second gateway session on the same token. Zoitify then checks the token with
  `GET /api/v9/users/@me`, saves the account and turns on the RPC connection.
- **Disconnect**: clears Discord's cookies and web storage (`ZoitifyNative.discordClearWebSession`), Discord
  origins only. Nothing else in the shared cookie jar is touched.
- **Back and Cancel**: Back goes back in the page history, or closes the window on the first page. Cancel
  closes the window at any time.

The manual paste field ("Or paste a token") stays as a fallback and for the browser preview. A token copied
from the Discord Android app is still rejected when a web-session connection is used; the in-app login produces
a web token because it is the web client's own session.

## Live checks against Discord

`node scripts/live-rpc-check.mjs` runs the real `src/lib/discordRpc.js` module against the real Discord service
with a made-up token (no account token is stored in the repo). Result on 2026-12-30: **4/4 passed**.

| Check | Result |
| --- | --- |
| Gateway `wss://gateway.discord.gg/?v=9&encoding=json`: HELLO received (`heartbeat_interval` 41250), IDENTIFY with the made-up token | Discord closed the session with code 4004 (authentication failed), as expected |
| REST `GET /api/v9/users/@me` through `validateDiscordToken` with the web user agent and `X-Super-Properties` | HTTP 401 handled as "Discord rejected this token. Copy a fresh token from discord.com and try again." |
| `connectDiscordRpc` through the module | state changed to `error` with the rejection message |
| `POST /api/v9/applications/{id}/external-assets` (artwork mirroring endpoint) | HTTP 401: endpoint reachable, auth refused |

Not covered by these checks, because they need a real account token or a real Android device: how the presence
card looks on a real Discord account, artwork mirroring and buttons with a real token and Application ID, and
the in-app WebView login on a phone. Those parts were checked with logic tests (mocked data) and a signed APK
build only.

## Spotify login

- Zoitify uses the official Spotify Authorization Code + PKCE flow with the user's own free Spotify app Client ID
  and redirect URI (`zoitify://callback` on Android, the page URL on the web). Spotify's password page is never
  shown inside Zoitify and no password is collected.
- 3.5.0 fixes Android login: the Spotify page now opens in a Custom Tab (`@capacitor/browser`, the system browser)
  instead of inside the app WebView. The `zoitify://callback` link returns to the app and the tab closes.
- BitChord's Spotify login is an in-app WebView that reads the `sp_dc` cookie and uses Spotify's private partner
  API. Zoitify does not use that private API or store Spotify cookies; it uses the official OAuth tokens.
