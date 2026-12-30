import { useState, useSyncExternalStore } from 'react'
import Icon from './Icons'
import {
  connectDiscordRpc,
  disconnectDiscordRpc,
  getDiscordState,
  subscribeDiscord,
  validateDiscordToken,
} from '../lib/discordRpc'
import {
  beginSpotifyAuth,
  defaultSpotifyRedirectUri,
  getSpotify,
  isSpotifyConnected,
  logoutSpotify,
  saveSpotifyConfig,
  setSendListens,
  subscribeSpotify,
} from '../lib/spotify'
import { Browser } from '@capacitor/browser'
import { isNative } from '../lib/http'
import { discordAvatarUrl } from '../lib/identity'
import { clearDiscordWebSession, discordInAppLogin } from '../lib/nativePlayer'

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-dot" />
    </button>
  )
}

function StatusPill({ tone, children }) {
  return <span className={`int-status ${tone}`}>{children}</span>
}

/* ------------------------------------------------------------ Discord login page */

export function DiscordAuthPage({ integrations, setIntegrations, notify, onOpenRpc }) {
  const discord = useSyncExternalStore(subscribeDiscord, getDiscordState)
  const dc = (integrations && integrations.discord) || {}
  const pr = (integrations && integrations.presence) || {}
  const [token, setToken] = useState(dc.token || '')
  const [busy, setBusy] = useState(false)
  const [loginBusy, setLoginBusy] = useState(false)
  const [error, setError] = useState('')
  const [loginError, setLoginError] = useState('')
  const nativeApp = isNative()

  const patch = (section, values) =>
    setIntegrations((prev) => ({ ...prev, [section]: { ...prev[section], ...values } }))

  const connected = !!(dc.userId && dc.token)
  const avatar = discordAvatarUrl(dc)
  const name = dc.globalName || dc.username || 'Discord user'

  const statusTone =
    discord.status === 'connected' ? 'ok' : discord.status === 'error' || discord.status === 'reconnecting' ? 'warn' : 'off'
  const statusText =
    discord.status === 'connected'
      ? 'Connected to Discord'
      : discord.status === 'connecting'
        ? 'Connecting…'
        : discord.status === 'reconnecting'
          ? 'Reconnecting…'
          : discord.status === 'error'
            ? 'Connection failed'
            : pr.enabled
              ? 'Turned on, not connected'
              : 'Turned off'

  // Validate a token and save the account. Used by both the in-app WebView
  // login and the manual paste field.
  const finishSignIn = async (tok) => {
    const info = await validateDiscordToken(tok)
    patch('discord', {
      token: tok,
      username: info.username || '',
      globalName: info.globalName || '',
      userId: info.id,
      avatar: info.avatar || '',
    })
    patch('presence', { mode: 'token', enabled: true })
    connectDiscordRpc(tok)
    notify(`Discord connected as ${info.globalName || info.username || 'Discord user'}`)
  }

  const connect = async () => {
    setError('')
    const tok = token.trim()
    if (!tok) {
      setError('Paste your Discord token first.')
      return
    }
    setBusy(true)
    try {
      await finishSignIn(tok)
    } catch (e) {
      setError((e && e.message) || 'Could not connect to Discord')
    } finally {
      setBusy(false)
    }
  }

  // Android: open the real discord.com/login page in a WebView. Zoitify waits
  // until the page leaves the sign-in flow, reads the account token, checks it
  // with Discord and turns on the RPC connection.
  const signInInApp = async () => {
    setLoginError('')
    setLoginBusy(true)
    try {
      const tok = await discordInAppLogin()
      await finishSignIn(tok)
    } catch (e) {
      if (!(e && e.cancelled)) setLoginError((e && e.message) || 'Discord sign-in failed')
    } finally {
      setLoginBusy(false)
    }
  }

  const disconnect = () => {
    disconnectDiscordRpc()
    clearDiscordWebSession()
    patch('discord', { token: '', username: '', globalName: '', userId: '', avatar: '' })
    patch('presence', { enabled: false })
    setToken('')
    setError('')
    setLoginError('')
    notify('Discord disconnected')
  }

  return (
    <div className="z-auth z-auth-discord">
      <div className="z-auth-hero">
        <span className="z-auth-logo discord">
          <Icon name="discord" size={38} />
        </span>
        <h2>{connected ? `Hi, ${name}` : 'Sign in to Discord'}</h2>
        <p>
          {connected
            ? 'Your Discord account is linked. Zoitify shows the song you play as your Discord status.'
            : 'Link your Discord account so friends can see what you are listening to.'}
        </p>
      </div>

      {connected ? (
        <>
          <div className="z-account-card">
            <span className="z-account-avatar">
              {avatar ? <img src={avatar} alt="" /> : <Icon name="discord" size={26} />}
            </span>
            <span className="z-account-text">
              <strong>{name}</strong>
              <span>@{dc.username || 'discord'}</span>
            </span>
            <StatusPill tone={statusTone}>{statusText}</StatusPill>
          </div>
          {discord.status === 'error' && discord.error ? <p className="z-auth-error">{discord.error}</p> : null}

          <div className="z-auth-actions">
            <button type="button" className="z-auth-btn ghost" onClick={() => connectDiscordRpc(dc.token)}>
              <Icon name="link" size={17} /> Reconnect
            </button>
            <button type="button" className="z-auth-btn ghost danger" onClick={disconnect}>
              <Icon name="close" size={17} /> Disconnect
            </button>
          </div>

          <div className="z-auth-row">
            <span className="z-auth-row-text">
              <strong>Show what I play on Discord</strong>
              <span>Track, artist, album, cover and the progress bar update with each song.</span>
            </span>
            <Switch
              checked={!!pr.enabled}
              onChange={(v) => patch('presence', { enabled: v, mode: 'token' })}
              label="Show what I play on Discord"
            />
          </div>
          <div className="z-auth-row">
            <span className="z-auth-row-text">
              <strong>Show audio quality</strong>
              <span>Adds the audio format to the second line of the status.</span>
            </span>
            <Switch
              checked={!!pr.showQuality}
              onChange={(v) => patch('presence', { showQuality: v })}
              label="Show audio quality in Discord presence"
            />
          </div>

          <div className="z-auth-actions">
            <button type="button" className="z-auth-btn primary discord" onClick={() => onOpenRpc && onOpenRpc()}>
              <Icon name="sliders" size={17} /> Customize RPC
            </button>
          </div>
        </>
      ) : (
        <>
          {nativeApp ? (
            <div className="z-auth-card">
              <h3>Sign in inside Zoitify</h3>
              <p className="z-auth-note" style={{ margin: 0 }}>
                Opens the real discord.com login page in a secure window inside Zoitify. Log in with your password,
                passkey or 2FA on Discord's own page. When sign-in finishes, Zoitify reads the account token, checks
                it with Discord and turns on your status. Zoitify never sees your password.
              </p>
              <button
                type="button"
                className="z-auth-btn primary discord"
                onClick={signInInApp}
                disabled={loginBusy}
              >
                <Icon name="discord" size={18} /> {loginBusy ? 'Waiting for Discord login…' : 'Sign in with Discord'}
              </button>
              {loginError ? <p className="z-auth-error">{loginError}</p> : null}
              {loginBusy ? (
                <p className="z-auth-note" style={{ margin: 0 }}>
                  Finish signing in on the Discord page. Zoitify continues by itself when the login page moves to your
                  Discord home. You can press Cancel in the sign-in window to stop.
                </p>
              ) : null}
              <p className="z-auth-note" style={{ margin: 0 }}>
                This is the same method BitChord uses. The token stays on this device and is sent only to Discord.
                Signing in this way is unofficial and Discord may treat it as a terms violation, so use it at your own
                risk.
              </p>
            </div>
          ) : (
            <p className="z-auth-note">
              In-app Discord sign-in is available in the Android app. In this browser preview, paste a token below.
            </p>
          )}

          <div className="z-auth-card">
            <h3>Or paste a token</h3>
            <label className="z-auth-field">
              <span>Discord token</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck="false"
                placeholder="Paste your Discord account token"
                value={token}
                onChange={(e) => setToken(e.target.value.trim())}
                aria-label="Discord token"
              />
            </label>
            <button
              type="button"
              className="z-auth-btn primary discord"
              onClick={connect}
              disabled={busy || !token.trim()}
            >
              <Icon name="discord" size={18} /> {busy ? 'Checking token…' : 'Sign in with token'}
            </button>
            {error ? <p className="z-auth-error">{error}</p> : null}
          </div>

          <div className="z-auth-card subtle">
            <h3>How to get your token manually</h3>
            <ol className="z-auth-steps">
              <li>Open discord.com in a browser and log in. Use the web page, not the Discord app.</li>
              <li>Press F12 to open Developer Tools, then open the Network tab.</li>
              <li>Click any request that starts with <code>/api/</code>.</li>
              <li>Copy the value of the <code>Authorization</code> request header.</li>
              <li>Paste it above and press “Sign in with token”.</li>
            </ol>
            <p className="z-auth-note" style={{ margin: 0 }}>
              A web token is required. A token copied from the Discord Android app is rejected by Discord when a web
              token session is used. Zoitify connects as the web session, like Kizzy and BitChord do.
            </p>
          </div>

          <p className="z-auth-note">
            <strong>Email and password sign-in is not possible.</strong> Discord does not give other apps a login API for
            accounts. Automating its login page breaks Discord's rules and can lock your account. The in-app sign-in
            above is a real WebView that shows Discord's own page, and the token is the only way for a third-party app
            to act as your Discord account. The token stays on this device and is sent only to Discord. This
            connection is unofficial and Discord may treat it as a terms violation, so use it at your own risk and
            never share your token with anyone.
          </p>
        </>
      )}

      <div className="z-auth-card subtle">
        <h3>Kizzy-style RPC (like BitChord)</h3>
        <p>
          Zoitify now uses the same Discord connection method as Kizzy and BitChord: it identifies as the Discord web
          session, mirrors song artwork through Discord external assets and sends up to two buttons. Kizzy is a separate
          app with no API, so this is Zoitify's own connection, not a link to the Kizzy app. Open Customize RPC to set
          the application ID, text, artwork, buttons and presets.
        </p>
        <div className="z-auth-actions">
          <button type="button" className="z-auth-btn ghost" onClick={() => onOpenRpc && onOpenRpc()}>
            <Icon name="sliders" size={16} /> Open RPC customization
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ YouTube Music page */

export function YouTubeMusicAuthPage({ hasNative, onOpenView }) {
  return (
    <div className="z-auth z-auth-ytm">
      <div className="z-auth-hero">
        <span className="z-auth-logo ytm">
          <Icon name="note" size={36} />
        </span>
        <h2>YouTube Music</h2>
        <p>
          Search and stream playback use the built-in InnerTubeX library. You do not need an account to search or play
          songs.
        </p>
      </div>

      <div className="z-account-card">
        <span className="z-account-avatar">
          <Icon name="note" size={24} />
        </span>
        <span className="z-account-text">
          <strong>No account connected</strong>
          <span>{hasNative ? 'InnerTubeX is active on this device' : 'Browser preview · search uses the public Deezer catalog'}</span>
        </span>
        <StatusPill tone="off">Sign-in not available</StatusPill>
      </div>

      <div className="z-auth-card subtle">
        <h3>Why account sign-in is not here</h3>
        <p>
          Google does not offer an OAuth login flow for the InnerTube API that YouTube Music clients use. InnerTubeX
          supports authenticated sessions only with Google account cookies (including SAPISID values) that you would
          have to export from a browser. Zoitify will not ask for your Google password and will not store those
          credentials. So there is no secure connect button to offer.
        </p>
        <p>
          What works without an account: search, Home real-song picks, stream playback, queue, lyrics, playlists and
          liked songs stored on this device, plus scrobbling to Last.fm and ListenBrainz.
        </p>
        <p className="z-auth-note" style={{ margin: 0 }}>
          Not available here: your YouTube Music playlists, your liked music from YouTube, and YouTube-based personal
          recommendations. You can import a playlist as local files or add-on tracks instead.
        </p>
      </div>

      <div className="z-auth-actions">
        <button type="button" className="z-auth-btn ghost" onClick={() => onOpenView && onOpenView('search')}>
          <Icon name="search" size={16} /> Search YouTube Music songs
        </button>
        <button type="button" className="z-auth-btn ghost" onClick={() => onOpenView && onOpenView('library')}>
          <Icon name="library" size={16} /> Open my library
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ Spotify login page */

export function SpotifyAuthPage({ notify, onOpenView }) {
  const sp = useSyncExternalStore(subscribeSpotify, getSpotify)
  const connected = isSpotifyConnected()
  const [clientId, setClientId] = useState(sp.clientId || '')
  const [redirectUri, setRedirectUri] = useState(sp.redirectUri || defaultSpotifyRedirectUri())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const login = async () => {
    setError('')
    setBusy(true)
    try {
      saveSpotifyConfig(clientId, redirectUri)
      const url = await beginSpotifyAuth(clientId, redirectUri)
      if (isNative()) {
        // Android: open the official Spotify page in a Custom Tab (system browser),
        // then return through the zoitify://callback link.
        await Browser.open({ url })
        setBusy(false)
      } else {
        // Web returns to this tab with ?code=...
        window.location.href = url
      }
    } catch (e) {
      setError((e && e.message) || 'Could not start Spotify login')
      setBusy(false)
    }
  }

  const logout = () => {
    logoutSpotify()
    setError('')
    notify('Logged out of Spotify')
  }

  const sendListens = !!sp.sendListens
  const toggleSend = (v) => {
    setSendListens(v)
    notify(
      v
        ? 'New listens go to your Spotify playlist “Zoitify Listens”'
        : 'Sending listens to Spotify is off',
    )
  }

  return (
    <div className="z-auth z-auth-spotify">
      <div className="z-auth-hero">
        <span className="z-auth-logo spotify">
          <Icon name="spotify" size={38} />
        </span>
        <h2>{connected ? `Hi, ${(sp.profile && sp.profile.name) || 'Spotify user'}` : 'Log in with Spotify'}</h2>
        <p>
          {connected
            ? 'Your Spotify account is linked. Open your library here, or send the songs you play in Zoitify to a Spotify playlist.'
            : 'Link your Spotify account to see your liked songs and playlists, and to send your Zoitify listens to Spotify.'}
        </p>
      </div>

      {connected ? (
        <>
          <div className="z-account-card">
            <span className="z-account-avatar spotify">
              {sp.profile && sp.profile.image ? <img src={sp.profile.image} alt="" /> : <Icon name="spotify" size={26} />}
            </span>
            <span className="z-account-text">
              <strong>{(sp.profile && sp.profile.name) || 'Spotify user'}</strong>
              <span>
                {(sp.profile && sp.profile.email) || 'Spotify account'}
                {sp.profile && sp.profile.product ? ` · ${sp.profile.product}` : ''}
              </span>
            </span>
            <StatusPill tone="ok">Connected</StatusPill>
          </div>

          <div className="z-auth-actions">
            <button type="button" className="z-auth-btn primary spotify" onClick={() => onOpenView && onOpenView('spotify')}>
              <Icon name="note" size={17} /> Open my Spotify library
            </button>
            <button type="button" className="z-auth-btn ghost" onClick={logout}>
              <Icon name="logout" size={17} /> Log out
            </button>
          </div>

          <div className="z-auth-row">
            <span className="z-auth-row-text">
              <strong>Send listens to Spotify</strong>
              <span>
                Adds each song you finish in Zoitify to a private playlist “Zoitify Listens” on your Spotify account.
              </span>
            </span>
            <Switch checked={sendListens} onChange={toggleSend} label="Send listens to Spotify" />
          </div>

          <div className="z-auth-card subtle">
            <h3>Show “Listening to Spotify” on Discord</h3>
            <p>
              Discord shows Spotify as your activity only when Spotify itself plays the music and your Discord account is
              connected to Spotify (Discord → Settings → Connections → Spotify). Turn on “Send listens to Spotify”
              above, open the playlist <strong>Zoitify Listens</strong> in Spotify, and play it there. Your Discord
              profile then shows the song as “Listening to Spotify”.
            </p>
            <p>
              What you play inside Zoitify can also appear in Discord with a status from Zoitify itself: connect Discord
              in the Discord page (token login) and Zoitify updates your status live.
            </p>
            <div className="z-auth-actions">
              <button
                type="button"
                className="z-auth-btn ghost"
                onClick={() => onOpenView && onOpenView('spotify')}
              >
                <Icon name="note" size={16} /> Open my Spotify library
              </button>
            </div>
          </div>

          <div className="z-auth-card subtle">
            <h3>Spotify ads</h3>
            <p>
              When Spotify reports an advertisement on your account through the official currently-playing API, Zoitify
              shows a small notice that you can dismiss. Zoitify never skips, blocks or hides ads, and it never marks a
              normal song as an ad.
            </p>
          </div>

          <p className="z-auth-note">
            If “Send listens to Spotify” asks for more permissions, log out and log in again so Spotify grants playlist
            access. You can also send the current song from the full player at any time.
          </p>
        </>
      ) : (
        <>
          <div className="z-auth-card">
            <label className="z-auth-field">
              <span>Spotify app Client ID</span>
              <input
                type="text"
                autoComplete="off"
                spellCheck="false"
                placeholder="From developer.spotify.com/dashboard"
                value={clientId}
                onChange={(e) => setClientId(e.target.value.trim())}
                aria-label="Spotify Client ID"
              />
            </label>
            <label className="z-auth-field">
              <span>Redirect URI</span>
              <input
                type="text"
                autoComplete="off"
                spellCheck="false"
                placeholder="zoitify://callback"
                value={redirectUri}
                onChange={(e) => setRedirectUri(e.target.value.trim())}
                aria-label="Spotify redirect URI"
              />
            </label>
            <button
              type="button"
              className="z-auth-btn primary spotify"
              onClick={login}
              disabled={busy || !clientId.trim() || !redirectUri.trim()}
            >
              <Icon name="spotify" size={18} /> {busy ? 'Opening Spotify…' : 'Continue to Spotify login'}
            </button>
            {error ? <p className="z-auth-error">{error}</p> : null}
          </div>

          <div className="z-auth-card subtle">
            <h3>One-time setup</h3>
            <ol className="z-auth-steps">
              <li>Open developer.spotify.com/dashboard and create a free app.</li>
              <li>Add the Redirect URI shown above (on Android: <code>zoitify://callback</code>).</li>
              <li>Copy the app's Client ID into the field above.</li>
              <li>Press “Continue to Spotify login” and approve access on Spotify.</li>
            </ol>
            <p className="z-auth-note" style={{ margin: 0 }}>
              Zoitify has no server of its own, so it uses your own free Spotify app and stores the login only on this
              device. There is no shared client secret in the app.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
