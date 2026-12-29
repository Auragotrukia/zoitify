import { useEffect, useRef, useState } from 'react'
import Icon from './Icons'
import * as scrobble from '../lib/scrobble'
import { bridgeStatus, clearPresence } from '../lib/presence'

const clean = (v) => (v == null ? '' : String(v).trim())

function Pill({ tone, children }) {
  return <span className={`int-pill ${tone || ''}`}>{children}</span>
}

export default function IntegrationsPanel({ settings, update, onExportListens, listenCount }) {
  const discord = settings.discord || {}
  const lastfm = settings.lastfm || {}
  const listenbrainz = settings.listenbrainz || {}
  const [snap, setSnap] = useState(() => scrobble.getSnapshot())
  const [bridge, setBridge] = useState(null)
  const [checking, setChecking] = useState(false)
  const [lfStep, setLfStep] = useState('idle')
  const [lfToken, setLfToken] = useState('')
  const [lfError, setLfError] = useState('')
  const [lfName, setLfName] = useState('')
  const [toast, setToast] = useState('')
  const timer = useRef(null)

  useEffect(() => scrobble.subscribe(() => setSnap(scrobble.getSnapshot())), [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const flash = (msg) => {
    setToast(msg)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3200)
  }

  const setDiscord = (patch) => update({ discord: { ...discord, ...patch } })
  const setLastfm = (patch) => update({ lastfm: { ...lastfm, ...patch } })
  const setListenbrainz = (patch) => update({ listenbrainz: { ...listenbrainz, ...patch } })

  const checkBridge = async () => {
    setChecking(true)
    const res = await bridgeStatus(discord.bridgeUrl)
    setChecking(false)
    setBridge(res)
    if (res.offline) return
    if (res.discord) flash('Bridge is running and Discord is open')
    else flash(res.error || 'Bridge is running, but Discord is not open')
  }

  const clearDiscord = async () => {
    await clearPresence(discord.bridgeUrl, discord.clientId)
    flash('Discord presence cleared')
  }

  const beginLastfm = async () => {
    setLfError('')
    try {
      const { token, url } = await scrobble.lastfmBeginAuth(lastfm.apiKey, lastfm.secret)
      setLfToken(token)
      setLfStep('pending')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      setLfError((e && e.message) || 'Could not reach Last.fm')
    }
  }

  const finishLastfm = async () => {
    setLfError('')
    try {
      const res = await scrobble.lastfmFinishAuth(lastfm.apiKey, lastfm.secret, lfToken)
      setLastfm({ sessionKey: res.sessionKey, username: res.username || lastfm.username || '', connected: true })
      setLfName(res.username || '')
      setLfStep('idle')
      setLfToken('')
      flash(`Connected to Last.fm as ${res.username || 'your account'}`)
    } catch (e) {
      setLfError((e && e.message) || 'Last.fm has not approved yet')
    }
  }

  const disconnectLastfm = () => {
    setLastfm({ sessionKey: '', connected: false })
    setLfStep('idle')
    setLfToken('')
    flash('Last.fm disconnected')
  }

  const saveListenbrainz = () => {
    setListenbrainz({ token: clean(listenbrainz.token), connected: !!clean(listenbrainz.token) })
    flash(clean(listenbrainz.token) ? 'ListenBrainz token saved' : 'ListenBrainz token removed')
  }

  const lfConnected = !!clean(lastfm.sessionKey)
  const lbConnected = !!clean(listenbrainz.token)
  const discordOn = !!discord.enabled && !!clean(discord.clientId)
  const queueLen = snap.queue.length
  const bridgeTone = bridge ? (bridge.offline ? 'warn' : bridge.discord ? 'ok' : 'warn') : ''
  const bridgeText = !bridge
    ? 'Not checked'
    : bridge.offline
      ? 'Bridge offline'
      : bridge.discord
        ? 'Bridge online · Discord open'
        : 'Bridge online · Discord closed'

  return (
    <div className="int-panel">
      <p className="int-lead">
        Zoitify plays streams to the services below. Nothing here is required for playback. Keys and tokens stay in this
        browser and are never put in a backup file.
      </p>

      {/* Discord Rich Presence */}
      <section className="int-card">
        <header className="int-head">
          <div className="int-title">
            <span className="int-logo discord">
              <Icon name="gamepad" size={20} />
            </span>
            <div>
              <h3>Discord Rich Presence</h3>
              <p>Show the song you are playing on your Discord profile.</p>
            </div>
          </div>
          <Pill tone={discordOn ? 'ok' : ''}>{discordOn ? 'On' : 'Off'}</Pill>
        </header>

        <label className="toggle-row">
          <span>
            <span className="toggle-title">Show what I play on Discord</span>
            <span className="toggle-sub">Needs the Zoitify presence bridge running on this computer.</span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={!!discord.enabled}
            onChange={(e) => setDiscord({ enabled: e.target.checked })}
          />
        </label>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">Discord application ID</span>
            <input
              className="text-input"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 123456789012345678"
              value={discord.clientId || ''}
              onChange={(e) => setDiscord({ clientId: e.target.value.replace(/[^0-9]/g, '').slice(0, 22) })}
              spellCheck={false}
            />
          </label>
          <label className="field">
            <span className="field-label">Bridge URL</span>
            <input
              className="text-input"
              type="text"
              placeholder="http://127.0.0.1:8765"
              value={discord.bridgeUrl || ''}
              onChange={(e) => setDiscord({ bridgeUrl: e.target.value })}
              spellCheck={false}
            />
          </label>
        </div>

        <label className="toggle-row">
          <span>
            <span className="toggle-title">Show audio quality</span>
            <span className="toggle-sub">Adds the source format and audio graph state as the second line.</span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={!!discord.showQuality}
            onChange={(e) => setDiscord({ showQuality: e.target.checked })}
          />
        </label>

        <div className="int-actions">
          <button className="btn ghost" onClick={checkBridge} disabled={checking}>
            <Icon name="link" size={16} /> {checking ? 'Checking…' : 'Check bridge'}
          </button>
          <button className="btn ghost" onClick={clearDiscord} disabled={!clean(discord.clientId)}>
            Clear presence
          </button>
          <Pill tone={bridgeTone}>{bridgeText}</Pill>
        </div>

        <div className="int-help">
          <strong>Setup in 3 steps</strong>
          <ol>
            <li>
              Make a Discord application at discord.com/developers/applications and copy its Application ID.
            </li>
            <li>
              Start the bridge in the Zoitify folder: <code>npm run presence</code>
            </li>
            <li>Keep the Discord desktop app open, paste the ID above and turn the switch on.</li>
          </ol>
          {bridge && !bridge.offline && (
            <p className="int-note ok">
              Bridge is running on port {bridge.port || 8765}. {bridge.discord ? 'Discord responded.' : bridge.error || 'Discord is closed.'}
            </p>
          )}
          {bridge && bridge.offline && (
            <p className="int-note warn">
              No bridge answered at {discord.bridgeUrl || 'http://127.0.0.1:8765'}. Start it with <code>npm run presence</code> on
              this computer, then press Check bridge again.
            </p>
          )}
        </div>
      </section>

      {/* Last.fm */}
      <section className="int-card">
        <header className="int-head">
          <div className="int-title">
            <span className="int-logo lastfm">
              <Icon name="radio" size={20} />
            </span>
            <div>
              <h3>Last.fm scrobbling</h3>
              <p>Send each finished play to your Last.fm profile.</p>
            </div>
          </div>
          <Pill tone={lfConnected ? 'ok' : ''}>
            {lfConnected ? `Connected${lastfm.username ? ` · ${lastfm.username}` : ''}` : 'Not connected'}
          </Pill>
        </header>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">API key</span>
            <input
              className="text-input"
              type="text"
              value={lastfm.apiKey || ''}
              onChange={(e) => setLastfm({ apiKey: e.target.value })}
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span className="field-label">Shared secret</span>
            <input
              className="text-input"
              type="password"
              value={lastfm.secret || ''}
              onChange={(e) => setLastfm({ secret: e.target.value })}
              spellCheck={false}
              autoComplete="off"
            />
          </label>
        </div>
        <p className="int-sub">
          Get both from your Last.fm API account page (last.fm/api/account/create). They are stored only in this browser.
        </p>

        <div className="int-actions">
          {!lfConnected && lfStep === 'idle' && (
            <button className="btn primary" onClick={beginLastfm} disabled={!clean(lastfm.apiKey) || !clean(lastfm.secret)}>
              <Icon name="link" size={16} /> Connect with Last.fm
            </button>
          )}
          {lfStep === 'pending' && (
            <>
              <button className="btn primary" onClick={finishLastfm}>
                Finish connection
              </button>
              <button className="btn ghost" onClick={beginLastfm}>
                Open Last.fm again
              </button>
              <Pill tone="warn">Approve Zoitify in the Last.fm tab, then press Finish</Pill>
            </>
          )}
          {lfConnected && (
            <button className="btn ghost" onClick={disconnectLastfm}>
              Disconnect
            </button>
          )}
        </div>
        {lfError && <p className="int-note warn">{lfError}</p>}
        {lfName && !lfError && <p className="int-note ok">Connected as {lfName}</p>}
      </section>

      {/* ListenBrainz */}
      <section className="int-card">
        <header className="int-head">
          <div className="int-title">
            <span className="int-logo listenbrainz">
              <Icon name="sparkles" size={20} />
            </span>
            <div>
              <h3>ListenBrainz</h3>
              <p>Open listening history for your ListenBrainz profile.</p>
            </div>
          </div>
          <Pill tone={lbConnected ? 'ok' : ''}>{lbConnected ? 'Token saved' : 'Not connected'}</Pill>
        </header>
        <div className="field-grid single">
          <label className="field">
            <span className="field-label">User token</span>
            <input
              className="text-input"
              type="password"
              placeholder="Paste your ListenBrainz user token"
              value={listenbrainz.token || ''}
              onChange={(e) => setListenbrainz({ token: e.target.value })}
              spellCheck={false}
              autoComplete="off"
            />
          </label>
        </div>
        <p className="int-sub">Copy it from listenbrainz.org/settings. It is stored only in this browser.</p>
        <div className="int-actions">
          <button className="btn primary" onClick={saveListenbrainz}>
            Save token
          </button>
        </div>
      </section>

      {/* Spotify */}
      <section className="int-card muted-card">
        <header className="int-head">
          <div className="int-title">
            <span className="int-logo spotify">
              <Icon name="note" size={20} />
            </span>
            <div>
              <h3>Send listens to Spotify</h3>
              <p>Can Zoitify add the songs I play to my Spotify account?</p>
            </div>
          </div>
          <Pill tone="warn">Not possible</Pill>
        </header>
        <p className="int-sub">
          Spotify's public API lets apps read your library and control playback, but it has no endpoint for another app to
          add plays to your listening history or your recently played list. Zoitify will not pretend to do this.
        </p>
        <div className="int-help">
          <strong>What you can do instead</strong>
          <ul>
            <li>Scrobble to Last.fm above. Tools like Spotify's own account page and most scrobblers keep your Last.fm in sync.</li>
            <li>Scrobble to ListenBrainz above for an open listening history.</li>
            <li>Export your Zoitify listens as a JSON file and import it into any tool that accepts scrobbles.</li>
          </ul>
        </div>
        <div className="int-actions">
          <button className="btn ghost" onClick={onExportListens}>
            <Icon name="download" size={16} /> Export listens ({listenCount || 0})
          </button>
          <Pill>JSON file</Pill>
        </div>
      </section>

      {/* Queue */}
      <section className="int-card">
        <header className="int-head">
          <div className="int-title">
            <span className="int-logo">
              <Icon name="clock" size={20} />
            </span>
            <div>
              <h3>Scrobble queue</h3>
              <p>Plays wait here while offline or while a service is not connected.</p>
            </div>
          </div>
          <Pill tone={queueLen ? 'warn' : 'ok'}>{queueLen ? `${queueLen} waiting` : 'Empty'}</Pill>
        </header>

        {queueLen > 0 && (
          <div className="queue-list">
            {snap.queue.slice(0, 8).map((q) => (
              <div key={q.id} className="queue-row">
                <span className="queue-main">
                  <strong>{q.title}</strong>
                  <span> · {q.artist}</span>
                </span>
                <span className="queue-tags">{(q.targets || []).join(', ')}</span>
                <button className="icon-btn" onClick={() => scrobble.removeQueued(q.id)} aria-label={`Remove ${q.title} from the queue`}>
                  <Icon name="close" size={14} />
                </button>
              </div>
            ))}
            {queueLen > 8 && <div className="muted queue-more">…and {queueLen - 8} more</div>}
          </div>
        )}

        {snap.lastError && <p className="int-note warn">Last error: {snap.lastError}</p>}
        {snap.lastSentAt && !snap.lastError && (
          <p className="int-note ok">Last sent {new Date(snap.lastSentAt).toLocaleTimeString()}</p>
        )}

        <div className="int-actions">
          <button className="btn primary" onClick={() => { scrobble.flush(); flash('Trying the queue now') }} disabled={snap.busy || queueLen === 0}>
            {snap.busy ? 'Sending…' : 'Send queue now'}
          </button>
          <button className="btn ghost" onClick={() => { scrobble.clearQueue(); flash('Queue cleared') }} disabled={queueLen === 0}>
            Clear queue
          </button>
          <span className="muted int-targets">
            Targets: {scrobble.enabledTargets(settings).join(', ') || 'none yet'}
          </span>
        </div>
      </section>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
