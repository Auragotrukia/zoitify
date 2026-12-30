import { useMemo, useState } from 'react'
import Icon from './Icons'
import { TrackCover } from './TrackList'
import { albumById, artistById, artistNameOf, formatTime } from '../data/catalog'
import { buildStats, dailyActivity } from '../lib/listens'

const PERIODS = [
  { id: 'all', label: 'All time' },
  { id: 'month', label: 'Last 4 weeks' },
  { id: 'year', label: 'This year' },
]

const periodLabel = (p) => PERIODS.find((x) => x.id === p)?.label || 'All time'

const fmtMinutes = (min) => {
  if (min >= 60) {
    const h = Math.floor(min / 60)
    const m = min % 60
    return `${h} hr ${m} min`
  }
  return `${min} min`
}

const dayLabel = (ts) => {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch (e) {
    return ''
  }
}

function whenLabel(ts) {
  const d = new Date(ts)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (ts >= today) return `Today, ${time}`
  if (ts >= today - 86400000) return `Yesterday, ${time}`
  const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return `${date}, ${time}`
}

/* ---------------------------------------------------------------- share card */

function drawShareCard(stats, period, byId) {
  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')

  // Background
  const bg = c.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#141415')
  bg.addColorStop(0.55, '#0b0b0e')
  bg.addColorStop(1, '#10200a')
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)

  // Glow
  const glow = c.createRadialGradient(W * 0.85, H * 0.1, 20, W * 0.85, H * 0.1, 560)
  glow.addColorStop(0, 'rgba(182, 243, 74, 0.5)')
  glow.addColorStop(1, 'rgba(182, 243, 74, 0)')
  c.fillStyle = glow
  c.fillRect(0, 0, W, H)

  c.fillStyle = '#b6f34a'
  c.font = '800 34px Inter, "Segoe UI", Arial, sans-serif'
  c.fillText('ZOITIFY REPLAY', 72, 128)

  c.fillStyle = 'rgba(255,255,255,0.62)'
  c.font = '600 30px Inter, "Segoe UI", Arial, sans-serif'
  c.fillText(periodLabel(period), 72, 176)

  c.fillStyle = '#ffffff'
  c.font = '800 150px Inter, "Segoe UI", Arial, sans-serif'
  c.fillText(`${stats.minutes}`, 68, 360)
  const minWidth = c.measureText(`${stats.minutes}`).width
  c.fillStyle = '#b6f34a'
  c.font = '800 54px Inter, "Segoe UI", Arial, sans-serif'
  c.fillText('min', 68 + minWidth + 22, 360)

  c.fillStyle = 'rgba(255,255,255,0.72)'
  c.font = '600 36px Inter, "Segoe UI", Arial, sans-serif'
  c.fillText(`${stats.plays} plays · ${stats.uniqueArtists} artists · ${stats.uniqueTracks} songs`, 72, 428)

  // Cards
  const card = (x, y, w, h, label, value, sub) => {
    c.fillStyle = 'rgba(255,255,255,0.06)'
    c.beginPath()
    if (c.roundRect) c.roundRect(x, y, w, h, 34)
    else c.rect(x, y, w, h)
    c.fill()
    c.strokeStyle = 'rgba(255,255,255,0.1)'
    c.lineWidth = 2
    c.stroke()
    c.fillStyle = 'rgba(255,255,255,0.55)'
    c.font = '700 26px Inter, "Segoe UI", Arial, sans-serif'
    c.fillText(label.toUpperCase(), x + 34, y + 60)
    c.fillStyle = '#ffffff'
    c.font = '800 54px Inter, "Segoe UI", Arial, sans-serif'
    c.fillText(value, x + 34, y + 136, w - 68)
    if (sub) {
      c.fillStyle = 'rgba(255,255,255,0.6)'
      c.font = '600 30px Inter, "Segoe UI", Arial, sans-serif'
      c.fillText(sub, x + 34, y + 190, w - 68)
    }
  }

  const topArtist = stats.topArtists[0] ? artistById[stats.topArtists[0].id] : null
  const topTrack = stats.topTracks[0] ? stats.topTracks[0] : null
  const topTrackTitle = topTrack && byId[topTrack.id] ? byId[topTrack.id].title : '—'

  card(
    72,
    500,
    452,
    226,
    'Top artist',
    topArtist ? topArtist.name : '—',
    stats.topArtists[0] ? `${stats.topArtists[0].plays} plays` : 'Play more to fill this in',
  )
  card(
    556,
    500,
    452,
    226,
    'Top album',
    stats.topAlbums[0] ? albumById[stats.topAlbums[0].id]?.title || '—' : '—',
    stats.topAlbums[0] ? `${stats.topAlbums[0].plays} plays` : ' ',
  )

  card(
    72,
    760,
    936,
    226,
    'Top song',
    topTrackTitle,
    topTrack ? `${topTrack.plays} plays` : 'Play more to fill this in',
  )

  // Footer
  c.fillStyle = 'rgba(255,255,255,0.5)'
  c.font = '600 28px Inter, "Segoe UI", Arial, sans-serif'
  c.fillText('Zoitify · ad-free music player', 72, H - 86)
  c.fillStyle = '#b6f34a'
  c.beginPath()
  c.arc(W - 110, H - 100, 26, 0, Math.PI * 2)
  c.fill()
  return canvas
}

/* ---------------------------------------------------------------- replay */

export function ReplayView({ app }) {
  const [period, setPeriod] = useState('all')
  const [busy, setBusy] = useState(false)
  const now = Date.now()
  const stats = useMemo(() => buildStats(app.history, app.byId, period, now), [app.history, app.byId, period, now])
  const activity = useMemo(() => dailyActivity(app.history, 14, now), [app.history, now])

  const topTrackItems = stats.topTracks.map((x) => ({ ...x, track: app.byId[x.id] })).filter((x) => x.track)
  const maxDay = Math.max(1, ...activity.map((d) => d.count))
  const topArtist = stats.topArtists[0] ? artistById[stats.topArtists[0].id] : null

  const downloadCard = async () => {
    setBusy(true)
    try {
      const canvas = drawShareCard(stats, period, app.byId)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('no image')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `zoitify-replay-${period}-${new Date().toISOString().slice(0, 10)}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 3000)
      app.notify('Replay card downloaded')
    } catch (e) {
      app.notify('Could not make the share card in this browser')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="view replay">
      <header className="replay-head">
        <div>
          <div className="section-kicker">Zoitify Replay</div>
          <h1>Your listening, counted</h1>
          <p className="muted">
            Every play past half a song lands here. Stats stay in this browser and never leave your device.
          </p>
        </div>
        <div className="hero-actions">
          <div className="chip-row">
            {PERIODS.map((x) => (
              <button
                key={x.id}
                className={`chip ${period === x.id ? 'active' : ''}`}
                onClick={() => setPeriod(x.id)}
                aria-pressed={period === x.id}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {stats.plays === 0 ? (
        <div className="empty-state replay-empty">
          <div className="panel-empty-art">
            <Icon name="chart" size={36} />
          </div>
          <h3>No listens yet</h3>
          <p className="muted">
            Play a track for at least half its length, then come back. History, Replay and scrobbling all count the same
            plays.
          </p>
          <button className="btn primary" onClick={() => app.playIds(app.topPicks, 0, 'Top Picks')}>
            <Icon name="play" size={18} /> Play Top Picks
          </button>
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-label">Minutes listened</span>
              <strong className="stat-value">{fmtMinutes(stats.minutes)}</strong>
              <span className="muted small">for {periodLabel(period).toLowerCase()}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Plays</span>
              <strong className="stat-value">{stats.plays}</strong>
              <span className="muted small">{stats.uniqueTracks} different songs</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">Top artist</span>
              <strong className="stat-value small-value">{topArtist ? topArtist.name : '—'}</strong>
              <span className="muted small">
                {stats.topArtists[0] ? `${stats.topArtists[0].plays} plays` : 'Keep listening'}
              </span>
            </div>
          </div>

          <div className="replay-cols">
            <section className="replay-block">
              <div className="section-head-row">
                <h3>Top songs</h3>
                <span className="muted small">ranked by plays, then minutes</span>
              </div>
              <div className="replay-list">
                {topTrackItems.slice(0, 5).map((x, i) => {
                  const album = x.track.albumId ? albumById[x.track.albumId] : null
                  return (
                    <button
                      key={x.id}
                      className="replay-row"
                      onClick={() =>
                        app.playIds(
                          topTrackItems.map((t) => t.id),
                          i,
                          'Replay · Top songs',
                        )
                      }
                    >
                      <span className="replay-rank">{i + 1}</span>
                      <TrackCover track={x.track} size={44} />
                      <span className="replay-meta">
                        <span className="q-title">{x.track.title}</span>
                        <span className="q-artist">{artistNameOf(x.track)}</span>
                      </span>
                      <span className="replay-plays">
                        {x.plays} {x.plays === 1 ? 'play' : 'plays'}
                        <span className="muted small"> · {fmtMinutes(Math.round(x.ms / 60000))}</span>
                      </span>
                      <Icon name="play" size={15} />
                    </button>
                  )
                })}
              </div>

              <div className="section-head-row replay-subhead">
                <h3>Last 14 days</h3>
                <span className="muted small">{activity.reduce((s, d) => s + d.count, 0)} plays</span>
              </div>
              <div className="activity-chart" role="img" aria-label="Plays per day over the last 14 days">
                {activity.map((d) => (
                  <div className="activity-col" key={d.day} title={`${dayLabel(d.day)}: ${d.count} plays`}>
                    <div className="activity-bar-wrap">
                      <div className="activity-bar" style={{ height: `${Math.max(4, (d.count / maxDay) * 100)}%` }} />
                    </div>
                    <span>{new Date(d.day).getDate()}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="replay-block">
              <div className="section-head-row">
                <h3>Top artists</h3>
                <span className="muted small">by plays</span>
              </div>
              <div className="bar-list">
                {stats.topArtists.slice(0, 4).map((a) => {
                  const artist = artistById[a.id]
                  if (!artist) return null
                  const pct = Math.round((a.plays / stats.topArtists[0].plays) * 100)
                  return (
                    <button key={a.id} className="bar-row" onClick={() => app.go({ name: 'artist', id: a.id })}>
                      <span className="bar-name">{artist.name}</span>
                      <span className="bar-track">
                        <i style={{ width: `${pct}%`, background: artist.color }} />
                      </span>
                      <span className="bar-val">{a.plays}</span>
                    </button>
                  )
                })}
              </div>

              <div className="section-head-row replay-subhead">
                <h3>Top albums</h3>
                <span className="muted small">by plays</span>
              </div>
              <div className="bar-list">
                {stats.topAlbums.slice(0, 4).map((a) => {
                  const album = albumById[a.id]
                  if (!album) return null
                  const pct = Math.round((a.plays / stats.topAlbums[0].plays) * 100)
                  return (
                    <button key={a.id} className="bar-row" onClick={() => app.go({ name: 'album', id: a.id })}>
                      <span className="bar-name">{album.title}</span>
                      <span className="bar-track">
                        <i style={{ width: `${pct}%`, background: album.color }} />
                      </span>
                      <span className="bar-val">{a.plays}</span>
                    </button>
                  )
                })}
              </div>

              <div className="replay-share">
                <div>
                  <strong>Share your Replay</strong>
                  <span className="muted small">Download a card with your numbers as a PNG.</span>
                </div>
                <button className="btn primary" onClick={downloadCard} disabled={busy}>
                  <Icon name="share" size={17} /> {busy ? 'Making card…' : 'Download card'}
                </button>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- history */

export function HistoryView({ app }) {
  const rows = app.history
    .map((h, index) => ({ h, index, track: app.byId[h.trackId] }))
    .filter((x) => x.track)
    .slice(0, 200)

  const clearAll = () => {
    if (window.confirm('Clear your whole listening history? Replay stats and Top Picks use it.')) {
      app.clearHistory()
    }
  }

  return (
    <div className="view history-view">
      <div className="view-head">
        <div>
          <div className="section-kicker">History</div>
          <h1>What you played</h1>
          <p className="muted">Newest first. Plays count when you pass half of a song. Saved in this browser only.</p>
        </div>
        <div className="view-head-actions">
          {rows.length > 0 && (
            <button className="btn ghost danger" onClick={clearAll}>
              <Icon name="trash" size={17} /> Clear history
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <div className="panel-empty-art">
            <Icon name="clock" size={36} />
          </div>
          <h3>Nothing played yet</h3>
          <p className="muted">Start a song and let it run for a few seconds. It will show up here.</p>
          <button className="btn primary" onClick={() => app.playIds(app.topPicks, 0, 'Top Picks')}>
            <Icon name="play" size={18} /> Play Top Picks
          </button>
        </div>
      ) : (
        <div className="history-list">
          {rows.map(({ h, index, track }) => (
            <div className="history-row" key={`${h.at}-${h.trackId}-${index}`}>
              <button
                className="history-main"
                onClick={() => app.playIds([track.id], 0, 'History')}
                aria-label={`Play ${track.title} again`}
              >
                <TrackCover track={track} size={44} />
                <span className="replay-meta">
                  <span className="q-title">{track.title}</span>
                  <span className="q-artist">{artistNameOf(track)}</span>
                </span>
              </button>
              <span className="history-when">{whenLabel(h.at)}</span>
              <span className="history-len muted small">{formatTime((h.ms || 0) / 1000)}</span>
              <button className="icon-btn" onClick={() => app.playIds([track.id], 0, 'History')} aria-label={`Play ${track.title}`} title="Play again">
                <Icon name="play" size={16} />
              </button>
              <button
                className="icon-btn"
                onClick={() => app.removeHistory(index)}
                aria-label={`Remove ${track.title} from history`}
                title="Remove from history"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
