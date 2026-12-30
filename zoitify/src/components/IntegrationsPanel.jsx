import { useEffect, useState, useSyncExternalStore } from 'react'
import Icon from './Icons'
import * as scrobble from '../lib/scrobble'
import { bridgeStatus } from '../lib/presence'
import { openExternal } from '../lib/http'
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
  subscribeSpotify,
} from '../lib/spotify'
import {
  connectYtMusic,
  getYtMusic,
  isYtMusicConnected,
  logoutYtMusic,
  subscribeYtMusic,
} from '../lib/ytmusic'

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

const timeLabel = (ts) => {
  if (!ts) return 'never'
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return 'recently'
  }
}

export default function IntegrationsPanel({
  integrations,
  setIntegrations,
  presenceState,
  notify,
  onExportListens,
  onOpenView,
  onOpenAuth,
}) {
  const snap = useSyncExternalStore(scrobble.subscribe, scrobble.getSnapshot)
  const discord = useSyncExternalStore(subscribeDiscord, getDiscordState)
  const sp = useSyncExternalStore(subscribeSpotify, getSpotify)
  const yt = useSyncExternalStore(subscribeYtMusic, getYtMusic)

  const lf = integrations.lastfm
  const lb = integrations.listenbrainz
  const pr = integrations.presence
  const mode = pr.mode === 'token' ? 'token' : 'bridge'

  const [lfBusy, setLfBusy] = useState(false)
  const [lfError, setLfError] = useState('')
  const [lfInfo, setLfInfo] = useState('')
  const [lbError, setLbError] = useState('')
  const [checking, setChecking] = useState(false)
  const [bridge, setBridge] = useState(null)

  const [dcBusy, setDcBusy] = useState(false)
  const [dcError, setDcError] = useState('')

  const [spClient, setSpClient] = useState(sp.clientId || '')
  const [spRedirect, setSpRedirect] = useState(sp.redirectUri || defaultSpotifyRedirectUri())
  const [spBusy, setSpBusy] = useState(false)
  const [spError, setSpError] = useState('')

  const [ytCookie, setYtCookie] = useState('')
  const [ytBusy, setYtBusy] = useState(false)
  const [ytError, setYtError] = useState('')

  const patch = (section, values) =>
    setIntegrations((prev) => ({ ...prev, [section]: { ...prev[section], ...values } }))

  useEffect(() => {
    if (presenceState) {
      setBridge((b) => ({
        online: presenceState.online,
        discord: presenceState.discord,
        error: presenceState.error,
        checked: true,
        t: b && b.t,
      }))
    }
  }, [presenceState])

  useEffect(() => {
    if (sp.clientId) setSpClient(sp.clientId)
    if (sp.redirectUri) setSpRedirect(sp.redirectUri)
  }, [sp.clientId, sp.redirectUri])

  const checkBridge = async () => {
    setChecking(true)
    try {
      const r = await bridgeStatus(pr.bridgeUrl)
      setBridge({ online: !r.offline, discord: !!r.discord, error: r.error, checked: true, t: Date.now() })
      if (r.offline) notify('Presence bridge is not running. Start it with: npm run presence')
      else if (!r.discord) notify('Bridge is running, but Discord is not open')
      else notify('Discord is connected')
    } finally {
      setChecking(false)
    }
  }

  /* ------------------------------------------------ Discord token */
  const connectDiscordToken = async () => {
    setDcError('')
    const tok = (integrations.discord && integrations.discord.token) || ''
    if (!tok.trim()) {
      setDcError('Paste your Discord token first')
      return
    }
    setDcBusy(true)
    try {
      const info = await validateDiscordToken(tok)
      patch('discord', { username: info.globalName || info.username || 'Discord user', userId: info.id })
      if (!pr.enabled) patch('presence', { enabled: true })
      connectDiscordRpc(tok)
      notify(`Discord connected as ${info.username || info.globalName}`)
    } catch (e) {
      setDcError(e.message || 'Could not connect to Discord')
    } finally {
      setDcBusy(false)
    }
  }

  const disconnectDiscordToken = () => {
    disconnectDiscordRpc()
    patch('discord', { token: '', username: '', userId: '' })
    patch('presence', { enabled: false })
    setDcError('')
    notify('Discord disconnected')
  }

  /* ------------------------------------------------ Last.fm */
  const connectLastFm = async () => {
    setLfError('')
    setLfInfo('')
    setLfBusy(true)
    try {
      const { token, url } = await scrobble.lastfmBeginAuth(lf.apiKey, lf.secret)
      patch('lastfm', { pendingToken: token })
      window.open(url, '_blank', 'noopener,noreferrer')
      setLfInfo('Approve Zoitify in the Last.fm tab, then press “Finish connection”.')
    } catch (e) {
      setLfError(e.message || 'Could not reach Last.fm')
    } finally {
      setLfBusy(false)
    }
  }

  const finishLastFm = async () => {
    setLfError('')
    setLfBusy(true)
    try {
      const { sessionKey, username } = await scrobble.lastfmFinishAuth(lf.apiKey, lf.secret, lf.pendingToken)
      patch('lastfm', { sessionKey, username, pendingToken: '' })
      setLfInfo('')
      notify(`Connected to Last.fm${username ? ` as ${username}` : ''}`)
      scrobble.flush()
    } catch (e) {
      setLfError(e.message || 'Last.fm has not approved this token yet')
    } finally {
      setLfBusy(false)
    }
  }

  const disconnectLastFm = () => {
    patch('lastfm', { sessionKey: '', username: '', pendingToken: '' })
    setLfInfo('')
    setLfError('')
    notify('Last.fm disconnected')
  }

  /* ------------------------------------------------ ListenBrainz */
  const saveListenBrainz = () => {
    setLbError('')
    if (!lb.token.trim()) {
      setLbError('Paste your ListenBrainz user token first')
      return
    }
    patch('listenbrainz', { token: lb.token.trim() })
    notify('ListenBrainz connected')
    scrobble.flush()
  }

  const disconnectListenBrainz = () => {
    patch('listenbrainz', { token: '', username: '' })
    setLbError('')
    notify('ListenBrainz disconnected')
  }

  /* ------------------------------------------------ Spotify */
  const loginSpotify = async () => {
    setSpError('')
    setSpBusy(true)
    try {
      saveSpotifyConfig(spClient, spRedirect)
      const url = await beginSpotifyAuth(spClient, spRedirect)
      // On the web, come back to this tab so the SPA can read ?code=... .
      // On Android, the system browser returns through zoitify://callback.
      window.location.href = url
    } catch (e) {
      setSpError(e.message || 'Could not start Spotify login')
      setSpBusy(false)
    }
  }

  const logoutSpotifyNow = () => {
    logoutSpotify()
    setSpError('')
    notify('Logged out of Spotify')
  }

  /* ------------------------------------------------ YouTube Music */
  const connectYt = async () => {
    setYtError('')
    setYtBusy(true)
    try {
      const info = await connectYtMusic(ytCookie)
      setYtCookie('')
      notify(`YouTube Music connected${info && info.name ? ` as ${info.name}` : ''}`)
    } catch (e) {
      setYtError(e.message || 'Could not connect to YouTube Music')
    } finally {
      setYtBusy(false)
    }
  }

  const disconnectYt = () => {
    logoutYtMusic()
    setYtError('')
    notify('YouTube Music disconnected')
  }

  /* ------------------------------------------------ status labels */
  const bridgeTone = bridge && bridge.online ? (bridge.discord ? 'ok' : 'warn') : 'off'
  const bridgeText =
    bridge == null
      ? 'Not checked yet'
      : !bridge.online
        ? 'Bridge offline'
        : bridge.discord
          ? 'Discord connected'
          : 'Discord not open'

  const dcTone =
    discord.status === 'connected'
      ? 'ok'
      : discord.status === 'connecting' || discord.status === 'reconnecting'
        ? 'warn'
        : discord.status === 'error'
          ? 'warn'
          : 'off'
  const dcText =
    discord.status === 'connected'
      ? `Connected${discord.user && discord.user.username ? ` as ${discord.user.username}` : ''}`
      : discord.status === 'connecting'
        ? 'Connecting…'
        : discord.status === 'reconnecting'
          ? 'Reconnecting…'
          : discord.status === 'error'
            ? 'Connection failed'
            : 'Not connected'

  const spTone = isSpotifyConnected() && sp.profile ? 'ok' : isSpotifyConnected() ? 'warn' : 'off'
  const spText = isSpotifyConnected()
    ? sp.profile
      ? `Connected as ${sp.profile.name}`
      : 'Connected'
    : 'Not connected'

  const ytTone = isYtMusicConnected() ? 'ok' : 'off'
  const ytText = isYtMusicConnected() ? `Connected${yt.name ? ` as ${yt.name}` : ''}` : 'Not connected'

  return (
    <div className="int-panel">
      {/* ------------------------------------------------ Discord */}
      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Discord Rich Presence</h3>
            <p className="muted small">Show the track, artist, album and progress on your Discord profile.</p>
          </div>
          <StatusPill tone={mode === 'token' ? dcTone : bridgeTone}>{mode === 'token' ? dcText : bridgeText}</StatusPill>
        </div>

        {onOpenAuth && (
          <div className="int-actions" style={{ marginBottom: 10 }}>
            <button type="button" className="btn primary small" onClick={() => onOpenAuth('discord')}>
              <Icon name="discord" size={15} /> Open Discord login page
            </button>
          </div>
        )}
        <div className="chip-row" role="tablist" aria-label="Discord connection type">
          <button
            type="button"
            className={`chip ${mode === 'bridge' ? 'active' : ''}`}
            onClick={() => patch('presence', { mode: 'bridge' })}
            aria-pressed={mode === 'bridge'}
          >
            Local bridge (PC)
          </button>
          <button
            type="button"
            className={`chip ${mode === 'token' ? 'active' : ''}`}
            onClick={() => patch('presence', { mode: 'token' })}
            aria-pressed={mode === 'token'}
          >
            Token (Android)
          </button>
        </div>

        <div className="int-toggle-row">
          <div className="setting-label">
            <strong>Show what I play on Discord</strong>
            <span>
              {mode === 'token'
                ? 'Uses your Discord account token to set your own status.'
                : 'Off until you turn it on and add an application ID.'}
            </span>
          </div>
          <Switch
            checked={!!pr.enabled}
            onChange={(v) => patch('presence', { enabled: v })}
            label="Discord Rich Presence"
          />
        </div>

        {mode === 'bridge' && (
          <>
            <div className="int-grid">
              <label className="int-field">
                <span>Discord application ID</span>
                <input
                  className="text-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 123456789012345678"
                  value={pr.clientId}
                  onChange={(e) => patch('presence', { clientId: e.target.value.replace(/[^\d]/g, '').slice(0, 22) })}
                />
              </label>
              <label className="int-field">
                <span>Bridge URL</span>
                <input
                  className="text-input"
                  type="text"
                  placeholder="http://127.0.0.1:8765"
                  value={pr.bridgeUrl}
                  onChange={(e) => patch('presence', { bridgeUrl: e.target.value })}
                />
              </label>
            </div>
            <div className="int-actions">
              <button className="btn ghost small" onClick={checkBridge} disabled={checking}>
                <Icon name="link" size={16} /> {checking ? 'Checking…' : 'Check bridge'}
              </button>
              <a
                className="text-btn"
                href="https://discord.com/developers/applications"
                target="_blank"
                rel="noreferrer noopener"
              >
                Create a Discord application
              </a>
            </div>
            <p className="muted small int-note">
              Rich Presence with a bridge needs the Discord desktop app and <code>npm run presence</code> running on a
              computer. On Android, use the Token mode instead.
            </p>
            {bridge && bridge.online && bridge.discord && (
              <p className="int-ok small">
                <Icon name="check" size={14} /> Bridge online on port 8765. Presence updates go out with each track
                change.
              </p>
            )}
            {bridge && bridge.checked && !bridge.online && (
              <p className="int-warn small">{bridge.error || 'Bridge offline'} — start it with “npm run presence”.</p>
            )}
          </>
        )}

        {mode === 'token' && (
          <>
            {integrations.discord && integrations.discord.userId ? (
              <>
                <p className="int-ok small">
                  <Icon name="check" size={14} /> Connected as{' '}
                  <strong>{integrations.discord.username || discord.user?.globalName || 'Discord user'}</strong>
                  {discord.status !== 'connected' && pr.enabled ? ' · connecting to the Discord gateway…' : ''}
                </p>
                {discord.status === 'error' && discord.error && <p className="int-warn small">{discord.error}</p>}
                <div className="int-actions">
                  <button className="btn ghost small" onClick={connectDiscordToken} disabled={dcBusy || !pr.enabled}>
                    <Icon name="link" size={15} /> {dcBusy ? 'Connecting…' : 'Reconnect'}
                  </button>
                  <button className="text-btn danger" onClick={disconnectDiscordToken}>
                    Disconnect
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="int-field">
                  <span>Discord account token</span>
                  <input
                    className="text-input"
                    type="password"
                    autoComplete="off"
                    placeholder="Paste your Discord token"
                    value={(integrations.discord && integrations.discord.token) || ''}
                    onChange={(e) => patch('discord', { token: e.target.value.trim() })}
                  />
                </label>
                <div className="int-actions">
                  <button
                    className="btn primary small"
                    onClick={connectDiscordToken}
                    disabled={dcBusy || !((integrations.discord && integrations.discord.token) || '').trim()}
                  >
                    <Icon name="link" size={15} /> {dcBusy ? 'Checking token…' : 'Connect Discord'}
                  </button>
                </div>
                {dcError && <p className="int-warn small">{dcError}</p>}
              </>
            )}
            <div className="warn-box">
              <strong>Use at your own risk.</strong> Discord has no official API for this. Zoitify connects to Discord's
              user gateway with your account token and identifies as “Discord Android”.
              This is unofficial and Discord may treat it as a Terms of Service violation (account limits are
              possible). The token stays on this device and is sent only to Discord. Never share it. To get it: open
              discord.com in a desktop browser, log in, open Developer Tools → Network, click a request to
              <code> /api/</code> and copy the <code>Authorization</code> request header value.
            </div>
          </>
        )}

        <div className="int-toggle-row">
          <div className="setting-label">
            <strong>Show audio quality</strong>
            <span>Adds “MP3 128 kbps” (or “Add-on stream” / “Local file”) to the presence line.</span>
          </div>
          <Switch
            checked={!!pr.showQuality}
            onChange={(v) => patch('presence', { showQuality: v })}
            label="Show audio quality in Discord presence"
          />
        </div>
      </section>

      {/* ------------------------------------------------ Streaming accounts */}
      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Your streaming accounts</h3>
            <p className="muted small">
              Log in with your own account to open your library and play songs through that account.
            </p>
          </div>
        </div>

        {/* Spotify */}
        <div className="int-sub">
          <div className="int-sub-head">
            <strong>Spotify</strong>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusPill tone={spTone}>{spText}</StatusPill>
              {onOpenAuth && (
                <button type="button" className="btn ghost small" onClick={() => onOpenAuth('spotify')}>
                  <Icon name="spotify" size={14} /> Login page
                </button>
              )}
            </span>
          </div>
          {isSpotifyConnected() ? (
            <>
              <div className="int-actions">
                <button className="btn primary small" onClick={() => onOpenView && onOpenView('spotify')}>
                  <Icon name="note" size={15} /> Open my Spotify library
                </button>
                <button className="text-btn danger" onClick={logoutSpotifyNow}>
                  Log out
                </button>
              </div>
              {sp.profile && sp.profile.product && sp.profile.product !== 'premium' && (
                <p className="int-warn small">
                  This Spotify account is on the Free plan. Tracks open in the Spotify app; in-app playback needs
                  Spotify Premium.
                </p>
              )}
            </>
          ) : (
            <>
              <div className="int-grid">
                <label className="int-field">
                  <span>Spotify app Client ID</span>
                  <input
                    className="text-input"
                    type="text"
                    autoComplete="off"
                    placeholder="From developer.spotify.com/dashboard"
                    value={spClient}
                    onChange={(e) => setSpClient(e.target.value.trim())}
                  />
                </label>
                <label className="int-field">
                  <span>Redirect URI</span>
                  <input
                    className="text-input"
                    type="text"
                    autoComplete="off"
                    placeholder="zoitify://callback"
                    value={spRedirect}
                    onChange={(e) => setSpRedirect(e.target.value.trim())}
                  />
                </label>
              </div>
              <div className="int-actions">
                <button className="btn primary small" onClick={loginSpotify} disabled={spBusy || !spClient}>
                  <Icon name="external" size={15} /> {spBusy ? 'Opening Spotify…' : 'Log in with Spotify'}
                </button>
                <a
                  className="text-btn"
                  href="https://developer.spotify.com/dashboard"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Create a Spotify app
                </a>
              </div>
              {spError && <p className="int-warn small">{spError}</p>}
              <p className="muted small int-note">
                Create a free app in the Spotify Developer Dashboard. Add <code>zoitify://callback</code> to its
                Redirect URIs (on Android) and paste the Client ID here. After login, Zoitify reads your liked songs and
                playlists. In-app playback uses Spotify's Web Playback SDK and needs Spotify Premium and a browser with
                DRM; in the Android app, tracks open in the Spotify app and play through your account.
              </p>
            </>
          )}
        </div>

        {/* YouTube Music */}
        <div className="int-sub">
          <div className="int-sub-head">
            <strong>YouTube Music (token login)</strong>
            <StatusPill tone={ytTone}>{ytText}</StatusPill>
          </div>
          {isYtMusicConnected() ? (
            <div className="int-actions">
              <button className="btn primary small" onClick={() => onOpenView && onOpenView('ytmusic')}>
                <Icon name="youtube" size={16} /> Open my YouTube Music library
              </button>
              <button className="text-btn danger" onClick={disconnectYt}>
                Disconnect
              </button>
            </div>
          ) : (
            <>
              <label className="int-field">
                <span>YouTube Music cookie</span>
                <textarea
                  className="addon-textarea"
                  style={{ minHeight: 76 }}
                  autoComplete="off"
                  spellCheck="false"
                  placeholder="Paste the full Cookie header from music.youtube.com (must contain SAPISID or __Secure-3PAPISID)"
                  value={ytCookie}
                  onChange={(e) => setYtCookie(e.target.value)}
                />
              </label>
              <div className="int-actions">
                <button className="btn primary small" onClick={connectYt} disabled={ytBusy || !ytCookie.trim()}>
                  <Icon name="youtube" size={16} /> {ytBusy ? 'Checking cookie…' : 'Connect YouTube Music'}
                </button>
              </div>
              {ytError && <p className="int-warn small">{ytError}</p>}
              <p className="muted small int-note">
                There is no official YouTube Music login for this kind of app. Zoitify uses the same internal endpoints
                as the web player, with your own cookie (kept on this device, sent only to YouTube). Log in at
                music.youtube.com in a browser, open Developer Tools → Network, click a request and copy the whole{' '}
                <code>Cookie</code> request header. Liked songs and playlists load reliably; direct in-app streaming is
                best-effort and falls back to opening the track in YouTube Music.
              </p>
            </>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ Scrobbling */}
      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Scrobbling</h3>
            <p className="muted small">
              Send each listen to Last.fm and ListenBrainz. A play counts at half the song (or 4 minutes). Plays wait in
              a queue when you are offline.
            </p>
          </div>
          <StatusPill tone={snap.queue.length ? 'warn' : 'ok'}>
            {snap.queue.length ? `${snap.queue.length} waiting` : 'Queue empty'}
          </StatusPill>
        </div>

        <div className="scrobble-status">
          <span>Last sent: {timeLabel(snap.lastSentAt)}</span>
          {snap.busy && <span>Sending…</span>}
          {snap.queue.length > 0 && (
            <button className="btn ghost small" onClick={() => scrobble.flush()} disabled={snap.busy}>
              Send now
            </button>
          )}
          {snap.queue.length > 0 && (
            <button
              className="text-btn danger"
              onClick={() => {
                scrobble.clearQueue()
                notify('Scrobble queue cleared')
              }}
            >
              Clear queue
            </button>
          )}
        </div>
        {snap.lastError && <p className="int-warn small">{snap.lastError}</p>}

        {/* Last.fm */}
        <div className="int-sub">
          <div className="int-sub-head">
            <strong>Last.fm</strong>
            {lf.sessionKey ? (
              <StatusPill tone="ok">Connected{lf.username ? ` as ${lf.username}` : ''}</StatusPill>
            ) : (
              <StatusPill tone="off">Not connected</StatusPill>
            )}
          </div>
          {lf.sessionKey ? (
            <div className="int-actions">
              <button className="btn ghost small" onClick={() => scrobble.flush()} disabled={snap.busy}>
                <Icon name="upload" size={15} /> Send queued plays
              </button>
              <button className="text-btn danger" onClick={disconnectLastFm}>
                Disconnect
              </button>
            </div>
          ) : (
            <>
              <div className="int-grid">
                <label className="int-field">
                  <span>API key</span>
                  <input
                    className="text-input"
                    type="text"
                    autoComplete="off"
                    placeholder="32-character API key"
                    value={lf.apiKey}
                    onChange={(e) => patch('lastfm', { apiKey: e.target.value.trim() })}
                  />
                </label>
                <label className="int-field">
                  <span>Shared secret</span>
                  <input
                    className="text-input"
                    type="password"
                    autoComplete="off"
                    placeholder="32-character secret"
                    value={lf.secret}
                    onChange={(e) => patch('lastfm', { secret: e.target.value.trim() })}
                  />
                </label>
              </div>
              <div className="int-actions">
                <button className="btn primary small" onClick={connectLastFm} disabled={lfBusy || !lf.apiKey || !lf.secret}>
                  <Icon name="link" size={15} /> {lfBusy ? 'Talking to Last.fm…' : 'Connect with Last.fm'}
                </button>
                {lf.pendingToken && (
                  <button className="btn ghost small" onClick={finishLastFm} disabled={lfBusy}>
                    <Icon name="check" size={15} /> Finish connection
                  </button>
                )}
                <a
                  className="text-btn"
                  href="https://www.last.fm/api/account/create"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Get a Last.fm API account
                </a>
              </div>
              {lfInfo && <p className="int-ok small">{lfInfo}</p>}
              {lfError && <p className="int-warn small">{lfError}</p>}
              <p className="muted small int-note">
                Create a free API account, paste the key and secret here. Sign-in opens on last.fm. Keys stay in this
                browser.
              </p>
            </>
          )}
        </div>

        {/* ListenBrainz */}
        <div className="int-sub">
          <div className="int-sub-head">
            <strong>ListenBrainz</strong>
            {lb.token ? <StatusPill tone="ok">Token saved</StatusPill> : <StatusPill tone="off">Not connected</StatusPill>}
          </div>
          {lb.token ? (
            <div className="int-actions">
              <button
                className="btn ghost small"
                onClick={() => {
                  scrobble.flush()
                  notify('Sending queued plays')
                }}
                disabled={snap.busy}
              >
                <Icon name="upload" size={15} /> Send queued plays
              </button>
              <button className="text-btn danger" onClick={disconnectListenBrainz}>
                Disconnect
              </button>
            </div>
          ) : (
            <>
              <div className="int-grid">
                <label className="int-field">
                  <span>User token</span>
                  <input
                    className="text-input"
                    type="password"
                    autoComplete="off"
                    placeholder="Token from listenbrainz.org/settings"
                    value={lb.token}
                    onChange={(e) => patch('listenbrainz', { token: e.target.value.trim() })}
                  />
                </label>
                <label className="int-field">
                  <span>Username (optional)</span>
                  <input
                    className="text-input"
                    type="text"
                    autoComplete="off"
                    placeholder="your ListenBrainz name"
                    value={lb.username}
                    onChange={(e) => patch('listenbrainz', { username: e.target.value.trim() })}
                  />
                </label>
              </div>
              <div className="int-actions">
                <button className="btn primary small" onClick={saveListenBrainz}>
                  <Icon name="check" size={15} /> Save token
                </button>
                <a
                  className="text-btn"
                  href="https://listenbrainz.org/settings/"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Find my token
                </a>
              </div>
              {lbError && <p className="int-warn small">{lbError}</p>}
            </>
          )}
        </div>

        {/* Send listens to Spotify */}
        <div className="int-sub">
          <div className="int-sub-head">
            <strong>Send listens to Spotify</strong>
            <StatusPill tone={isSpotifyConnected() && sp.sendListens ? 'ok' : 'off'}>
              {isSpotifyConnected() ? (sp.sendListens ? 'On' : 'Off') : 'Not connected'}
            </StatusPill>
          </div>
          <p className="muted small int-note">
            Spotify's API has no endpoint for scrobbles, so Zoitify adds each song you finish to the playlist
            “Zoitify Listens” on your Spotify account. Play that playlist in Spotify with Discord's Spotify connection
            on and Discord shows “Listening to Spotify”. For your current song, use the Send to Spotify button in the
            full player. Earlier plays can still be exported as JSON.
          </p>
          <div className="int-actions">
            <button className="btn primary small" onClick={() => onOpenAuth && onOpenAuth('spotify')}>
              <Icon name="spotify" size={15} /> Open Spotify login page
            </button>
            <button className="btn ghost small" onClick={onExportListens}>
              <Icon name="download" size={15} /> Export my listens (JSON)
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
