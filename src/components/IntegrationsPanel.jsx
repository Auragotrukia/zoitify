import { useEffect, useState, useSyncExternalStore } from 'react'
import Icon from './Icons'
import * as scrobble from '../lib/scrobble'
import { bridgeStatus } from '../lib/presence'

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

export default function IntegrationsPanel({ integrations, setIntegrations, presenceState, notify, onExportListens }) {
  const snap = useSyncExternalStore(scrobble.subscribe, scrobble.getSnapshot)
  const lf = integrations.lastfm
  const lb = integrations.listenbrainz
  const pr = integrations.presence

  const [lfBusy, setLfBusy] = useState(false)
  const [lfError, setLfError] = useState('')
  const [lfInfo, setLfInfo] = useState('')
  const [lbError, setLbError] = useState('')
  const [checking, setChecking] = useState(false)
  const [bridge, setBridge] = useState(null)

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

  const bridgeTone = bridge && bridge.online ? (bridge.discord ? 'ok' : 'warn') : 'off'
  const bridgeText =
    bridge == null
      ? 'Not checked yet'
      : !bridge.online
        ? 'Bridge offline'
        : bridge.discord
          ? 'Discord connected'
          : 'Discord not open'

  return (
    <div className="int-panel">
      {/* ------------------------------------------------ Discord */}
      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Discord Rich Presence</h3>
            <p className="muted small">Show the track, artist, album and progress on your Discord profile.</p>
          </div>
          <StatusPill tone={bridgeTone}>{bridgeText}</StatusPill>
        </div>

        <div className="int-toggle-row">
          <div className="setting-label">
            <strong>Show what I play on Discord</strong>
            <span>Off until you turn it on and add an application ID.</span>
          </div>
          <Switch
            checked={!!pr.enabled}
            onChange={(v) => patch('presence', { enabled: v })}
            label="Discord Rich Presence"
          />
        </div>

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

        <div className="int-toggle-row">
          <div className="setting-label">
            <strong>Show audio quality</strong>
            <span>Adds “MP3 128 kbps” (or “Local file”) to the presence line.</span>
          </div>
          <Switch
            checked={!!pr.showQuality}
            onChange={(v) => patch('presence', { showQuality: v })}
            label="Show audio quality in Discord presence"
          />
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
          Rich Presence needs the Discord desktop app and the small local bridge. Run <code>npm run presence</code> in
          the Zoitify folder while you listen. The bridge only listens on 127.0.0.1, and the application ID is not a
          secret. SoundCloud-style browser tabs cannot reach Discord directly, so the bridge does that part.
        </p>
        {bridge && bridge.online && bridge.discord && (
          <p className="int-ok small">
            <Icon name="check" size={14} /> Bridge online on port 8765. Presence updates go out with each track change.
          </p>
        )}
        {bridge && bridge.checked && !bridge.online && (
          <p className="int-warn small">{bridge.error || 'Bridge offline'} — start it with “npm run presence”.</p>
        )}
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
            <button className="text-btn danger" onClick={() => { scrobble.clearQueue(); notify('Scrobble queue cleared') }}>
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
              <button className="btn ghost small" onClick={() => { scrobble.flush(); notify('Sending queued plays') }} disabled={snap.busy}>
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

        {/* Spotify */}
        <div className="int-sub">
          <div className="int-sub-head">
            <strong>Spotify</strong>
            <StatusPill tone="off">Not possible</StatusPill>
          </div>
          <p className="muted small int-note">
            Spotify does not give other apps a way to send listens into your account. Its public API can read your
            library, but it has no endpoint for scrobbles. Spotify scrobbling works only from Spotify’s own players to
            Last.fm. So Zoitify sends your listens to Last.fm and ListenBrainz instead, and you can export your listens
            as a JSON file.
          </p>
          <div className="int-actions">
            <button className="btn ghost small" onClick={onExportListens}>
              <Icon name="download" size={15} /> Export my listens (JSON)
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
