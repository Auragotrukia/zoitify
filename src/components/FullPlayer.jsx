import { useEffect, useRef, useState } from 'react'
import Icon from './Icons'
import { TrackCover } from './TrackList'
import { LyricsList, QueueList } from './RightPanel'
import { albumOf, artistNameOf, formatTime } from '../data/catalog'

function Visualizer({ engine, playing }) {
  const canvasRef = useRef(null)
  const playingRef = useRef(playing)
  playingRef.current = playing

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const c2d = canvas.getContext('2d')
    const data = new Uint8Array(64)
    let raf = 0
    let t = 0
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth || 400
      const h = canvas.clientHeight || 64
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0)
      c2d.clearRect(0, 0, w, h)
      const bars = 36
      const has = engine && engine.getSpectrum(data)
      t += 0.05
      for (let i = 0; i < bars; i++) {
        let v
        if (has) {
          const bi = Math.floor((i / bars) * 54)
          v = (data[bi] || 0) / 255
          if (!playingRef.current) v *= 0.3
        } else {
          v = (Math.sin(t + i * 0.55) * 0.5 + 0.5) * (playingRef.current ? 0.55 : 0.12) + 0.05
        }
        v = Math.max(0.05, v)
        const bh = v * (h - 4)
        const bw = (w / bars) * 0.55
        const x = (i + 0.5) * (w / bars) - bw / 2
        const y = h - bh
        const grad = c2d.createLinearGradient(0, h, 0, y)
        grad.addColorStop(0, 'rgba(255,255,255,0.25)')
        grad.addColorStop(1, 'rgba(255,255,255,0.95)')
        c2d.fillStyle = grad
        c2d.beginPath()
        if (c2d.roundRect) c2d.roundRect(x, y, bw, bh, Math.min(3, bw / 2))
        else c2d.rect(x, y, bw, bh)
        c2d.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [engine])

  return <canvas ref={canvasRef} className="viz" aria-hidden="true" />
}

const LAYOUT_LABELS = { stack: 'Studio', classic: 'Classic', lyric: 'Lyrics' }

export default function FullPlayer(p) {
  const [tab, setTab] = useState(p.tab || 'lyrics')
  const [shared, setShared] = useState(false)
  useEffect(() => {
    if (p.tab) setTab(p.tab)
  }, [p.tab])

  const track = p.track
  const album = track ? albumOf(track) : null
  const s = p.settings || {}
  const layout = LAYOUT_LABELS[s.playerLayout] ? s.playerLayout : 'stack'
  const dur = p.duration || (track && track.duration) || 0
  const cur = Math.min(p.currentTime || 0, dur || 0)
  const pct = dur ? (cur / dur) * 100 : 0
  const stats = (p.engine && p.engine.getStats && p.engine.getStats()) || null

  const shareLyrics = async () => {
    if (!track) return
    const lyrics = track.lyrics || []
    const frac = dur > 0 ? Math.min(1, Math.max(0, (cur + (Number(s.lyricOffset) || 0) / 1000) / dur)) : 0
    let line = ''
    lyrics.forEach((l) => {
      if (l.at <= frac + 0.001) line = l.text
    })
    const text = line
      ? `“${line}” — ${track.title} by ${artistNameOf(track)}, on Zoitify`
      : `${track.title} by ${artistNameOf(track)}, on Zoitify`
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        window.prompt('Copy this lyric', text)
      }
      setShared(true)
      if (p.notify) p.notify('Lyric copied to clipboard')
      setTimeout(() => setShared(false), 1800)
    } catch (e) {
      window.prompt('Copy this lyric', text)
      if (p.notify) p.notify('Copy the lyric from the box')
    }
  }

  return (
    <div
      className="full-player"
      role="dialog"
      aria-modal="true"
      aria-label="Full player"
      data-layout={layout}
      data-blur={s.blur || 'full'}
      style={{ '--fp-accent': (album && album.color) || '#b6f34a' }}
    >
      <header className="fp-head">
        <button className="icon-btn" onClick={p.onClose} aria-label="Close full player">
          <Icon name="chevronDown" size={26} />
        </button>
        <div className="fp-from">
          <span>Playing from</span>
          <strong>{p.fromLabel}</strong>
        </div>
        <button className="icon-btn" onClick={p.onOpenSettings} aria-label="Settings and equalizer">
          <Icon name="sliders" size={20} />
        </button>
      </header>

      {!track ? (
        <div className="fp-empty">
          <div className="panel-empty-art">
            <Icon name="note" size={44} />
          </div>
          <div className="now-title">Nothing playing</div>
          <p className="muted">Pick a song, album or mix to start.</p>
          <button className="btn primary" onClick={p.onClose}>
            Back to browsing
          </button>
        </div>
      ) : (
        <div className="fp-body">
          <div className="fp-left">
            <div className="fp-art">
              <TrackCover track={track} size={420} rounded={18} />
            </div>
            <Visualizer engine={p.engine} playing={p.isPlaying} />
          </div>

          <div className="fp-right">
            <div className="fp-titlerow">
              <div>
                <div className="fp-title">{track.title}</div>
                <div className="fp-artist">
                  {track.artistId ? (
                    <button className="link-btn" onClick={() => p.go({ name: 'artist', id: track.artistId })}>
                      {artistNameOf(track)}
                    </button>
                  ) : (
                    artistNameOf(track)
                  )}
                  {album ? <span className="fp-album"> · {album.title}</span> : null}
                </div>
                {stats && (stats.source || stats.format) ? (
                  <div className="fp-quality" title="Source and audio quality of the playing stream">
                    <span>{stats.engine === 'Media3 / ExoPlayer' ? 'Media3' : 'Web'}</span>
                    {stats.source ? (
                      <>
                        <span>·</span>
                        <b>{stats.source}</b>
                      </>
                    ) : null}
                    {stats.format ? (
                      <>
                        <span>·</span>
                        <span>{stats.format}</span>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="fp-title-actions">
                <button
                  className={`icon-btn heart big ${p.liked ? 'active' : ''}`}
                  onClick={p.onToggleLike}
                  aria-label={p.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  aria-pressed={p.liked}
                >
                  <Icon name={p.liked ? 'heartFilled' : 'heart'} size={24} />
                </button>
                <button className="icon-btn big" onClick={() => p.onAdd(track)} aria-label="Add to playlist" title="Add to playlist">
                  <Icon name="plus" size={24} />
                </button>
              </div>
            </div>

            <div className="fp-progress">
              <input
                className="range"
                type="range"
                min="0"
                max={dur || 1}
                step="0.05"
                value={cur}
                style={{ '--p': `${pct}%` }}
                onChange={(e) => p.onSeek(Number(e.target.value))}
                aria-label="Seek"
              />
              <div className="fp-times">
                <span>{formatTime(cur)}</span>
                <span>{formatTime(dur)}</span>
              </div>
            </div>

            <div className="fp-controls">
              <button
                className={`icon-btn toggle ${p.shuffle ? 'active' : ''}`}
                onClick={p.onToggleShuffle}
                aria-label="Shuffle"
                aria-pressed={p.shuffle}
              >
                <Icon name="shuffle" size={20} />
              </button>
              <button className="icon-btn big" onClick={p.onPrev} aria-label="Previous track">
                <Icon name="prev" size={30} />
              </button>
              <button
                className="play-btn xl"
                onClick={p.onTogglePlay}
                aria-label={p.isPlaying ? 'Pause' : 'Play'}
              >
                <Icon name={p.isPlaying ? 'pause' : 'play'} size={30} />
              </button>
              <button className="icon-btn big" onClick={p.onNext} aria-label="Next track">
                <Icon name="next" size={30} />
              </button>
              <button
                className={`icon-btn toggle ${p.repeat !== 'off' ? 'active' : ''}`}
                onClick={p.onToggleRepeat}
                aria-label={`Repeat: ${p.repeat}`}
              >
                <Icon name={p.repeat === 'one' ? 'repeat1' : 'repeat'} size={20} />
              </button>
            </div>

            <div className="fp-tabs-row">
              <div className="fp-tabs" role="tablist" aria-label="Track details">
                <button
                  role="tab"
                  aria-selected={tab === 'lyrics'}
                  className={`fp-tab ${tab === 'lyrics' ? 'active' : ''}`}
                  onClick={() => setTab('lyrics')}
                >
                  <Icon name="mic" size={16} /> Lyrics
                </button>
                <button
                  role="tab"
                  aria-selected={tab === 'queue'}
                  className={`fp-tab ${tab === 'queue' ? 'active' : ''}`}
                  onClick={() => setTab('queue')}
                >
                  <Icon name="queue" size={16} /> Queue
                </button>
              </div>
              <button className="fp-share" onClick={shareLyrics} title="Copy the current lyric line">
                <Icon name={shared ? 'check' : 'share'} size={15} /> {shared ? 'Copied' : 'Share lyric'}
              </button>
            </div>

            <div className="fp-tab-body">
              {tab === 'lyrics' ? (
                <LyricsList
                  big
                  track={track}
                  currentTime={p.currentTime}
                  duration={dur}
                  onSeek={p.onSeek}
                  wordSync={s.wordLyrics !== false}
                  offset={s.lyricOffset || 0}
                />
              ) : (
                <QueueList
                  queue={p.queue}
                  byId={p.byId}
                  currentId={track.id}
                  isPlaying={p.isPlaying}
                  onJump={p.onJump}
                  onRemove={p.onRemove}
                />
              )}
            </div>

            {p.sleepRemaining != null && (
              <div className="fp-sleep">
                <Icon name="timer" size={15} /> Sleep timer ends in {formatTime(p.sleepRemaining)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
