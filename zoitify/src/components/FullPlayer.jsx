import { useEffect, useState } from 'react'
import Icon from './Icons'
import { TrackCover } from './TrackList'
import { LyricsList, QueueList } from './RightPanel'
import { albumOf, artistNameOf, formatTime } from '../data/catalog'

function fmtKbps(v) {
  if (!v) return ''
  return v >= 1000000 ? `${(v / 1000000).toFixed(1)} Mbps` : `${Math.round(v / 1000)} kbps`
}

export default function FullPlayer(p) {
  const [tab, setTab] = useState(p.tab || 'lyrics')
  const [shared, setShared] = useState(false)
  useEffect(() => {
    if (p.tab) setTab(p.tab)
  }, [p.tab])

  const track = p.track
  const album = track ? albumOf(track) : null
  const s = p.settings || {}
  const dur = p.duration || (track && track.duration) || 0
  const cur = Math.min(p.currentTime || 0, dur || 0)
  const pct = dur ? (cur / dur) * 100 : 0
  const stats = (p.engine && p.engine.getStats && p.engine.getStats()) || null
  const badge = stats && stats.badge
  const accent = (album && album.color) || '#7c5cff'
  const layout = s.playerLayout || 'stack'
  const artSize = s.artSize || 'large'
  const bgMode = s.playerBg || 'artwork'
  const showArtBg = bgMode === 'artwork' && s.dynArtBg !== false && track
  let coverUrl = ''
  if (track) {
    const base = (album && album.cover) || track.cover || ''
    if (base) {
      try {
        coverUrl = /^(https?:|data:)/i.test(base) ? base : new URL(base, window.location.origin).href
      } catch (e) {
        coverUrl = ''
      }
    }
  }
  const SPEEDS = [0.75, 1, 1.25, 1.5, 2]
  const CROSSFADES = [0, 2, 4, 6, 8, 12]
  const SLEEPS = [15, 30, 45, 60]
  const cycleSpeed = () => {
    if (!p.setSettings) return
    const cur = Number(s.speed || 1)
    const next = SPEEDS[(SPEEDS.indexOf(cur) + 1) % SPEEDS.length]
    p.setSettings((prev) => ({ ...prev, speed: next }))
    if (p.notify) p.notify(`Speed ${next}x`)
  }
  const cycleCrossfade = () => {
    if (!p.setSettings) return
    const cur = Number(s.crossfade || 0)
    const next = CROSSFADES[(CROSSFADES.indexOf(cur) + 1) % CROSSFADES.length]
    p.setSettings((prev) => ({ ...prev, crossfade: next }))
    if (p.notify) p.notify(next ? `Crossfade ${next}s` : 'Crossfade off')
  }
  const cycleSleep = () => {
    if (!p.onSetSleep) return
    if (p.sleepRemaining != null) {
      p.onSetSleep(null)
      return
    }
    p.onSetSleep(SLEEPS[1])
  }
  const cycleLayout = () => {
    if (!p.setSettings) return
    const order = ['stack', 'classic', 'lyric']
    const next = order[(order.indexOf(layout) + 1) % order.length]
    p.setSettings((prev) => ({ ...prev, playerLayout: next }))
    if (p.notify) p.notify(`Layout: ${next === 'stack' ? 'Studio' : next === 'classic' ? 'Classic' : 'Lyrics'}`)
  }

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
    <div className={`z-fullplayer z-fp-layout-${layout} z-fp-art-${artSize} ${bgMode === 'solid' ? 'z-fp-bg-solid' : ''}`} role="dialog" aria-modal="true" aria-label="Full player" style={{ '--fp-accent': accent }}>
      <div className="z-fp-glow" aria-hidden="true" />
      {showArtBg && coverUrl ? (
        <div className="z-fp-bg" aria-hidden="true" style={{ backgroundImage: `url("${coverUrl}")` }} />
      ) : null}
      <div className="z-fp-scrim" aria-hidden="true" />

      <header className="z-fp-head">
        <button type="button" className="z-icon-btn" onClick={p.onClose} aria-label="Close full player">
          <Icon name="chevronDown" size={26} />
        </button>
        <span className="z-fp-from">Playing from {p.fromLabel || 'Zoitify'}</span>
        <button type="button" className="z-icon-btn" onClick={p.onOpenSettings} aria-label="Settings and equalizer">
          <Icon name="more" size={24} />
        </button>
      </header>

      {!track ? (
        <div className="z-fp-empty">
          <div className="z-fp-empty-art">
            <Icon name="note" size={44} />
          </div>
          <h2>Nothing playing</h2>
          <p>Pick a song, album or mix to start.</p>
          <button type="button" className="btn primary" onClick={p.onClose}>
            Back to browsing
          </button>
        </div>
      ) : (
        <div className="z-fp-body">
          <div className="z-fp-artwrap">
            <TrackCover track={track} size={420} rounded={22} className="z-fp-art" />
          </div>

          <div className="z-fp-main">
            <div className="z-fp-titlerow">
              <div className="z-fp-titles">
                <h2 className="z-fp-title">{track.title}</h2>
                <div className="z-fp-artist">
                  {track.artistId ? (
                    <button type="button" className="link-btn" onClick={() => { p.onClose(); p.go({ name: 'artist', id: track.artistId }) }}>
                      {artistNameOf(track)}
                    </button>
                  ) : (
                    artistNameOf(track)
                  )}
                  {album ? <span className="z-fp-album"> · {album.title}</span> : null}
                </div>
              </div>
              <div className="z-fp-title-actions">
                <button
                  type="button"
                  className={`z-fp-heart ${p.liked ? 'active' : ''}`}
                  onClick={p.onToggleLike}
                  aria-label={p.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  aria-pressed={p.liked}
                >
                  <Icon name={p.liked ? 'heartFilled' : 'heart'} size={24} />
                </button>
                <button type="button" className="z-fp-plus" onClick={() => p.onAdd(track)} aria-label="Add to playlist" title="Add to playlist">
                  <Icon name="plus" size={23} />
                </button>
              </div>
            </div>

            <div className="z-fp-progress">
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
              <div className="z-fp-times">
                <span>{formatTime(cur)}</span>
                <span>{formatTime(dur)}</span>
              </div>
            </div>

            <div className="z-fp-controls">
              <button
                type="button"
                className={`z-fp-ctl small ${p.shuffle ? 'active' : ''}`}
                onClick={p.onToggleShuffle}
                aria-label="Shuffle"
                aria-pressed={p.shuffle}
              >
                <Icon name="shuffle" size={21} />
              </button>
              <button type="button" className="z-fp-ctl" onClick={p.onPrev} aria-label="Previous track">
                <Icon name="prev" size={32} />
              </button>
              <button type="button" className="z-fp-play" onClick={p.onTogglePlay} aria-label={p.isPlaying ? 'Pause' : 'Play'}>
                <Icon name={p.isPlaying ? 'pause' : 'play'} size={32} />
              </button>
              <button type="button" className="z-fp-ctl" onClick={p.onNext} aria-label="Next track">
                <Icon name="next" size={32} />
              </button>
              <button
                type="button"
                className={`z-fp-ctl small ${p.repeat !== 'off' ? 'active' : ''}`}
                onClick={p.onToggleRepeat}
                aria-label={`Repeat: ${p.repeat}`}
              >
                <Icon name={p.repeat === 'one' ? 'repeat1' : 'repeat'} size={21} />
              </button>
            </div>

            <div className="z-fp-quickrow" aria-label="Quick player controls">
              <button type="button" className="z-fp-quick" onClick={cycleSpeed} title="Playback speed">
                <span className="z-fp-quick-k">Speed</span>
                <span className="z-fp-quick-v">{Number(s.speed || 1)}x</span>
              </button>
              <button type="button" className="z-fp-quick" onClick={cycleCrossfade} title="Crossfade">
                <span className="z-fp-quick-k">Crossfade</span>
                <span className="z-fp-quick-v">{Number(s.crossfade || 0) ? `${Number(s.crossfade)}s` : 'Off'}</span>
              </button>
              <button type="button" className={`z-fp-quick ${p.sleepRemaining != null ? 'on' : ''}`} onClick={cycleSleep} title="Sleep timer">
                <span className="z-fp-quick-k">Sleep</span>
                <span className="z-fp-quick-v">{p.sleepRemaining != null ? formatTime(p.sleepRemaining) : 'Off'}</span>
              </button>
              <button type="button" className="z-fp-quick" onClick={cycleLayout} title="Player layout">
                <span className="z-fp-quick-k">Layout</span>
                <span className="z-fp-quick-v">{layout === 'stack' ? 'Studio' : layout === 'classic' ? 'Classic' : 'Lyrics'}</span>
              </button>
            </div>

            <div className="z-fp-qualityrow">
              <button type="button" className={`z-fp-qpill ${badge ? 'hq' : ''}`} onClick={() => setTab('info')} title="Codec and playback details">
                <span className="z-fp-qdot" />
                {badge ? `${badge}` : stats && stats.format ? stats.format : 'Audio info'}
                {badge && stats.format ? <em> · {stats.format}</em> : null}
              </button>
              <span className="z-fp-source">{stats && stats.source ? stats.source : ''}</span>
              {p.spotifyConnected ? (
                <button
                  type="button"
                  className="z-fp-send"
                  onClick={() => p.onSendSpotify && p.onSendSpotify()}
                  title="Add this song to your Spotify playlist Zoitify Listens"
                >
                  <Icon name="spotify" size={14} /> Send to Spotify
                </button>
              ) : null}
            </div>

            <div className="z-fp-tools">
              <button
                type="button"
                className={`z-fp-tool ${tab === 'lyrics' ? 'active' : ''}`}
                onClick={() => setTab('lyrics')}
              >
                <Icon name="mic" size={17} /> Lyrics
              </button>
              <button
                type="button"
                className={`z-fp-tool ${tab === 'queue' ? 'active' : ''}`}
                onClick={() => setTab('queue')}
              >
                <Icon name="queue" size={17} /> Queue
              </button>
              <button
                type="button"
                className={`z-fp-tool ${tab === 'info' ? 'active' : ''}`}
                onClick={() => setTab('info')}
              >
                <Icon name="sliders" size={17} /> Audio
              </button>
              <button type="button" className="z-fp-share" onClick={shareLyrics} title="Copy the current lyric line">
                <Icon name={shared ? 'check' : 'share'} size={15} /> {shared ? 'Copied' : 'Share'}
              </button>
            </div>

            <div className="z-fp-tabbody">
              {tab === 'lyrics' && (
                <LyricsList
                  big
                  track={track}
                  currentTime={p.currentTime}
                  duration={dur}
                  onSeek={p.onSeek}
                  wordSync={s.wordLyrics !== false}
                  offset={s.lyricOffset || 0}
                  loading={!!p.lyricsLoading}
                />
              )}
              {tab === 'queue' && (
                <QueueList
                  queue={p.queue}
                  byId={p.byId}
                  currentId={track.id}
                  isPlaying={p.isPlaying}
                  onJump={p.onJump}
                  onRemove={p.onRemove}
                />
              )}
              {tab === 'info' && (
                <div className="z-fp-info">
                  <div className="z-info-row">
                    <span>Quality</span>
                    <strong>{badge || (stats && stats.format) || 'Unknown'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Codec</span>
                    <strong>{stats && stats.codec ? String(stats.codec).toUpperCase() : 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Bitrate</span>
                    <strong>{stats && stats.bitrate ? fmtKbps(stats.bitrate) : 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Sample rate</span>
                    <strong>{stats && stats.sampleRate ? `${(stats.sampleRate / 1000).toFixed(stats.sampleRate % 1000 ? 1 : 0)} kHz` : 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Bit depth</span>
                    <strong>{stats && stats.bitDepth ? `${stats.bitDepth}-bit` : 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Channels</span>
                    <strong>
                      {stats && stats.channels ? (stats.channels === 2 ? 'Stereo (2)' : stats.channels === 1 ? 'Mono (1)' : `${stats.channels} ch`) : 'n/a'}
                    </strong>
                  </div>
                  <div className="z-info-row">
                    <span>Source</span>
                    <strong>{(stats && stats.source) || 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Audio engine</span>
                    <strong>{stats && stats.engine ? stats.engine : 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Buffer ahead</span>
                    <strong>{stats && Number.isFinite(stats.bufferAhead) ? `${stats.bufferAhead.toFixed(1)} s` : 'n/a'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Audio output</span>
                    <strong>{stats && /Media3/i.test(stats.engine || '') ? 'Android Media3 (device audio)' : stats && stats.webAudio ? 'Web Audio output' : 'Device default output'}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Playback speed</span>
                    <strong>{Number(s.speed || 1)}x{stats && stats.pitchLock === false ? ' · pitch free' : ''}</strong>
                  </div>
                  <div className="z-info-row">
                    <span>Crossfade</span>
                    <strong>{Number(s.crossfade || 0) ? `${Number(s.crossfade)} s` : 'Off'}</strong>
                  </div>
                  <p className="z-info-note">
                    {stats && stats.declaredQuality
                      ? 'Lossless / hi-res / Dolby Atmos values are declared by the add-on that provides this stream. This app does not verify them.'
                      : 'Values come from the live stream and the audio decoder. Dolby Atmos and hi-res lossless need an add-on source that provides them.'}
                  </p>
                </div>
              )}
            </div>

            {p.sleepRemaining != null && (
              <div className="z-fp-sleep">
                <Icon name="timer" size={15} /> Sleep timer ends in {formatTime(p.sleepRemaining)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
