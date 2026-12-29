import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icons'
import { albums, artists, artistNameOf, formatTime, trackById } from '../data/catalog'
import { buildStats, dailyActivity, periodStart } from '../lib/listens'

const PERIODS = [
  { id: 'all', label: 'All time' },
  { id: 'month', label: 'Last 4 weeks' },
  { id: 'year', label: 'This year' },
]

const fmtMs = (ms) => {
  const min = Math.round((ms || 0) / 60000)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return `${h} h ${min % 60} min`
}

const fmtDate = (ts) => {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  } catch (e) {
    return ''
  }
}

const fmtWhen = (ts) => {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch (e) {
    return ''
  }
}

function BarChart({ days }) {
  const max = Math.max(1, ...days.map((d) => d.count))
  return (
    <div className="day-chart" role="img" aria-label="Plays per day, last 14 days">
      {days.map((d) => {
        const label = new Date(d.day).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)
        const h = Math.max(4, Math.round((d.count / max) * 100))
        return (
          <div key={d.day} className={`day-col ${d.count ? 'has' : ''}`} title={`${d.count} ${d.count === 1 ? 'play' : 'plays'}`}>
            <div className="day-bar-wrap">
              <div className="day-bar" style={{ height: `${h}%` }} />
            </div>
            <span className="day-count">{d.count || ''}</span>
            <span className="day-label">{label}</span>
          </div>
        )
      })}
    </div>
  )
}

// Draws the Replay share card on a canvas and returns a PNG blob.
async function makeShareCard(stats, periodLabel, bars) {
  const W = 1080
  const H = 1350
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready
    } catch (e) {
      /* ignore */
    }
  }
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  const bg = g.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#0c0d10')
  bg.addColorStop(0.55, '#15131c')
  bg.addColorStop(1, '#0b1410')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)

  // Soft accent glow, like the app background.
  const glow = g.createRadialGradient(W * 0.82, H * 0.12, 20, W * 0.82, H * 0.12, 620)
  glow.addColorStop(0, 'rgba(190, 242, 100, 0.22)')
  glow.addColorStop(1, 'rgba(190, 242, 100, 0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  const glow2 = g.createRadialGradient(W * 0.1, H * 0.9, 20, W * 0.1, H * 0.9, 560)
  glow2.addColorStop(0, 'rgba(167, 139, 250, 0.18)')
  glow2.addColorStop(1, 'rgba(167, 139, 250, 0)')
  g.fillStyle = glow2
  g.fillRect(0, 0, W, H)

  const FONT = '"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif'
  const pad = 84

  // Header: mark + wordmark + period pill.
  g.fillStyle = '#bef264'
  g.beginPath()
  g.roundRect(pad, pad, 66, 66, 20)
  g.fill()
  g.fillStyle = '#0c0d10'
  g.beginPath()
  g.arc(pad + 33, pad + 33, 17, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#bef264'
  g.beginPath()
  g.arc(pad + 33, pad + 33, 6, 0, Math.PI * 2)
  g.fill()

  g.fillStyle = '#f5f5f4'
  g.font = `800 42px ${FONT}`
  g.textBaseline = 'middle'
  g.fillText('Zoitify', pad + 92, pad + 28)
  g.fillStyle = '#a1a1aa'
  g.font = `600 24px ${FONT}`
  g.fillText('Replay', pad + 92, pad + 62)

  const pill = periodLabel.toUpperCase()
  g.font = `700 22px ${FONT}`
  const pw = g.measureText(pill).width + 52
  g.fillStyle = 'rgba(255,255,255,0.07)'
  g.beginPath()
  g.roundRect(W - pad - pw, pad + 16, pw, 46, 23)
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.14)'
  g.lineWidth = 2
  g.stroke()
  g.fillStyle = '#d4d4d8'
  g.textAlign = 'center'
  g.fillText(pill, W - pad - pw / 2, pad + 40)
  g.textAlign = 'left'

  // Big numbers.
  let y = pad + 190
  g.fillStyle = '#a1a1aa'
  g.font = `600 26px ${FONT}`
  g.fillText('MINUTES LISTENED', pad, y)
  g.fillStyle = '#f5f5f4'
  g.font = `800 150px ${FONT}`
  g.fillText(String(stats.minutes), pad, y + 96)

  const colX = W - pad - 300
  g.fillStyle = '#a1a1aa'
  g.font = `600 26px ${FONT}`
  g.fillText('PLAYS', colX, y)
  g.fillStyle = '#bef264'
  g.font = `800 84px ${FONT}`
  g.fillText(String(stats.plays), colX, y + 70)
  g.fillStyle = '#a1a1aa'
  g.font = `600 24px ${FONT}`
  g.fillText(`${stats.uniqueArtists} ${stats.uniqueArtists === 1 ? 'artist' : 'artists'} · ${stats.uniqueTracks} ${stats.uniqueTracks === 1 ? 'song' : 'songs'}`, colX, y + 142)

  // 14-day bars.
  y += 230
  g.fillStyle = '#a1a1aa'
  g.font = `600 22px ${FONT}`
  g.fillText('LAST 14 DAYS', pad, y)
  y += 26
  const chartW = W - pad * 2
  const chartH = 170
  const max = Math.max(1, ...bars.map((b) => b.count))
  const gap = chartW / bars.length
  bars.forEach((b, i) => {
    const bh = Math.max(5, Math.round((b.count / max) * chartH))
    const x = pad + gap * i + gap * 0.22
    g.fillStyle = b.count ? '#bef264' : 'rgba(255,255,255,0.09)'
    g.beginPath()
    g.roundRect(x, y + chartH - bh, gap * 0.56, bh, 8)
    g.fill()
  })

  // Top songs list.
  y += chartH + 74
  g.fillStyle = '#a1a1aa'
  g.font = `600 24px ${FONT}`
  g.fillText('TOP SONGS', pad, y)
  y += 26
  const top = stats.topTracks.slice(0, 5)
  if (!top.length) {
    g.fillStyle = '#71717a'
    g.font = `600 28px ${FONT}`
    g.fillText('No plays yet. Start listening.', pad, y + 48)
  }
  top.forEach((item, i) => {
    const t = trackById[item.id]
    if (!t) return
    y += 92
    g.fillStyle = '#71717a'
    g.font = `800 34px ${FONT}`
    g.fillText(String(i + 1), pad, y)
    g.fillStyle = '#f5f5f4'
    g.font = `700 36px ${FONT}`
    g.fillText(t.title, pad + 62, y - 4, W - pad * 2 - 360)
    g.fillStyle = '#a1a1aa'
    g.font = `500 26px ${FONT}`
    g.fillText(artistNameOf(t), pad + 62, y + 34, W - pad * 2 - 360)
    g.textAlign = 'right'
    g.fillStyle = '#bef264'
    g.font = `700 28px ${FONT}`
    g.fillText(`${item.plays} ${item.plays === 1 ? 'play' : 'plays'}`, W - pad, y + 6)
    g.textAlign = 'left'
  })

  // Footer.
  g.fillStyle = '#71717a'
  g.font = `600 24px ${FONT}`
  g.fillText('Listened on Zoitify — no ads, no account', pad, H - 64)

  return new Promise((resolve) => c.toBlob((blob) => resolve(blob), 'image/png'))
}

export function ReplayView({ history, onPlay }) {
  const [period, setPeriod] = useState('all')
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])
  const flash = (msg) => {
    setToast(msg)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 2800)
  }

  const stats = useMemo(() => buildStats(history, trackById, period), [history, period])
  const bars = useMemo(() => dailyActivity(history, 14), [history])
  const periodLabel = (PERIODS.find((p) => p.id === period) || PERIODS[0]).label
  const from = periodStart(period)
  const recent = useMemo(() => (history || []).slice(0, 5), [history])

  const share = async () => {
    if (busy) return
    setBusy(true)
    try {
      const blob = await makeShareCard(stats, periodLabel, bars)
      if (!blob) throw new Error('no image')
      const file = new File([blob], `zoitify-replay-${period}-${new Date().toISOString().slice(0, 10)}.png`, { type: 'image/png' })
      const canShareFiles =
        typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })
      if (canShareFiles && navigator.share) {
        try {
          await navigator.share({ files: [file], title: 'My Zoitify Replay' })
          flash('Share card ready')
          setBusy(false)
          return
        } catch (e) {
          if (e && e.name === 'AbortError') {
            setBusy(false)
            return
          }
        }
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      flash('Share card saved as PNG')
    } catch (e) {
      flash('Could not make the share card')
    }
    setBusy(false)
  }

  const topList = (items, lookup, sub) => (
    <ol className="replay-rank">
      {items.map((item, i) => {
        const obj = lookup[item.id]
        if (!obj) return null
        return (
          <li key={item.id}>
            <span className="rank-num">{String(i + 1).padStart(2, '0')}</span>
            <span className="rank-main">
              <span className="rank-title">{obj.title || obj.name}</span>
              <span className="rank-sub">{sub(obj)}</span>
            </span>
            <span className="rank-plays">
              {item.plays} {item.plays === 1 ? 'play' : 'plays'}
            </span>
          </li>
        )
      })}
    </ol>
  )

  return (
    <div className="view replay-view">
      <header className="view-head replay-head">
        <div>
          <div className="section-kicker">Your listening</div>
          <h1>Replay</h1>
        </div>
        <div className="replay-actions">
          <div className="seg" role="tablist" aria-label="Replay period">
            {PERIODS.map((p) => (
              <button key={p.id} role="tab" aria-selected={period === p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          <button className="btn primary" onClick={share} disabled={busy}>
            <Icon name="share" size={18} />
            {busy ? 'Making card…' : 'Share card'}
          </button>
        </div>
      </header>

      {stats.plays === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Icon name="chart" size={26} />
          </div>
          <h2>No listens yet</h2>
          <p>Play a song for a little while and it will show up here.</p>
        </div>
      ) : (
        <>
          <div className="replay-tiles">
            <div className="replay-tile big">
              <span className="tile-label">Minutes listened</span>
              <span className="tile-value">{stats.minutes}</span>
              <span className="tile-sub">
                {stats.firstAt ? `Since ${fmtDate(stats.firstAt)}` : 'Your plays'}
              </span>
            </div>
            <div className="replay-tile">
              <span className="tile-label">Plays</span>
              <span className="tile-value small">{stats.plays}</span>
              <span className="tile-sub">Counted at half a song</span>
            </div>
            <div className="replay-tile">
              <span className="tile-label">Artists</span>
              <span className="tile-value small">{stats.uniqueArtists}</span>
              <span className="tile-sub">{stats.uniqueTracks} songs</span>
            </div>
            <div className="replay-tile">
              <span className="tile-label">Time</span>
              <span className="tile-value small">{fmtMs(stats.ms)}</span>
              <span className="tile-sub">In {periodLabel.toLowerCase()}</span>
            </div>
          </div>

          <section className="replay-card">
            <div className="replay-card-head">
              <h2>Last 14 days</h2>
              <span className="muted">Plays per day</span>
            </div>
            <BarChart days={bars} />
          </section>

          <div className="replay-cols">
            <section className="replay-card">
              <div className="replay-card-head">
                <h2>Top songs</h2>
              </div>
              {topList(stats.topTracks.slice(0, 5), trackById, (t) => artistNameOf(t))}
            </section>
            <section className="replay-card">
              <div className="replay-card-head">
                <h2>Top artists</h2>
              </div>
              {topList(
                stats.topArtists.slice(0, 5),
                artists,
                (a) => `${a.plays ? '' : ''}${albums.filter((al) => al.artistId === a.id).length} albums`,
              )}
            </section>
          </div>

          <section className="replay-card">
            <div className="replay-card-head">
              <h2>Top albums</h2>
            </div>
            {topList(stats.topAlbums.slice(0, 4), albums, (al) => artistNameOf(al))}
          </section>

          {recent.length > 0 && (
            <section className="replay-card">
              <div className="replay-card-head">
                <h2>Recently played</h2>
              </div>
              <div className="replay-recent">
                {recent.map((h) => {
                  const t = trackById[h.trackId]
                  if (!t) return null
                  return (
                    <button key={h.id} className="recent-chip" onClick={() => onPlay(t)} title={`Play ${t.title}`}>
                      <Icon name="play" size={14} />
                      <span className="recent-title">{t.title}</span>
                      <span className="recent-artist">{artistNameOf(t)}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}
        </>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}

export function HistoryView({ history, onPlay, onRemove, onClear }) {
  const rows = history || []
  return (
    <div className="view history-view">
      <header className="view-head">
        <div>
          <div className="section-kicker">Your listening</div>
          <h1>History</h1>
        </div>
        {rows.length > 0 && (
          <button className="btn ghost" onClick={onClear}>
            <Icon name="trash" size={18} /> Clear history
          </button>
        )}
      </header>

      {rows.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Icon name="clock" size={26} />
          </div>
          <h2>Nothing played yet</h2>
          <p>Songs you listen to show up here, newest first.</p>
        </div>
      ) : (
        <div className="history-list">
          {rows.map((h) => {
            const t = trackById[h.trackId]
            if (!t) return null
            return (
              <div key={h.id} className="history-row">
                <button className="history-main" onClick={() => onPlay(t)} title={`Play ${t.title}`}>
                  <span className="history-cover" style={{ background: t.cover || '#333' }}>
                    <Icon name="play" size={14} />
                  </span>
                  <span className="history-meta">
                    <span className="history-title">{t.title}</span>
                    <span className="history-sub">
                      {artistNameOf(t)} · {t.albumTitle || 'Single'}
                    </span>
                  </span>
                  <span className="history-when">{fmtWhen(h.at)}</span>
                </button>
                <button className="icon-btn history-del" onClick={() => onRemove(h.id)} aria-label={`Remove ${t.title} from history`}>
                  <Icon name="close" size={16} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
