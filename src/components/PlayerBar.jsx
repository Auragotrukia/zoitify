import Icon from './Icons'
import { TrackCover } from './TrackList'
import { artistNameOf, formatTime } from '../data/catalog'

const sliderPct = (v, max) => `${max > 0 ? Math.min(100, Math.max(0, (v / max) * 100)) : 0}%`

export default function PlayerBar(p) {
  const track = p.track
  const dur = p.duration || (track ? track.duration : 0) || 0
  const cur = Math.min(p.currentTime || 0, dur || 0)
  const pct = sliderPct(cur, dur)
  const volPct = `${(p.muted ? 0 : p.volume) * 100}%`

  return (
    <footer className="player" aria-label="Player">
      <div className="player-progress-mobile" aria-hidden="true">
        <div style={{ width: pct }} />
      </div>

      {track ? (
        <div className="player-left">
          <TrackCover track={track} size={56} rounded={6} />
          <button className="player-meta" onClick={p.onExpand} aria-label="Open full player" title="Open full player">
            <span className="player-title">{track.title}</span>
            <span className="player-artist">{artistNameOf(track)}</span>
          </button>
          <button
            className={`icon-btn heart ${p.liked ? 'active' : ''}`}
            onClick={p.onToggleLike}
            aria-label={p.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
            aria-pressed={p.liked}
          >
            <Icon name={p.liked ? 'heartFilled' : 'heart'} size={18} />
          </button>
        </div>
      ) : (
        <div className="player-left player-empty">
          <div className="track-cover cover-fallback" style={{ width: 56, height: 56 }} aria-hidden="true">
            <Icon name="note" size={24} />
          </div>
          <div className="player-meta static">
            <span className="player-title">Nothing playing</span>
            <span className="player-artist">Pick a track to start</span>
          </div>
        </div>
      )}

      <div className="player-center">
        <div className="player-controls">
          <button
            className={`icon-btn toggle ${p.shuffle ? 'active' : ''}`}
            onClick={p.onToggleShuffle}
            aria-label="Shuffle"
            aria-pressed={p.shuffle}
            title="Shuffle"
          >
            <Icon name="shuffle" size={18} />
          </button>
          <button className="icon-btn" onClick={p.onPrev} aria-label="Previous track" title="Previous">
            <Icon name="prev" size={22} />
          </button>
          <button className="play-btn" onClick={p.onTogglePlay} aria-label={p.isPlaying ? 'Pause' : 'Play'} title={p.isPlaying ? 'Pause' : 'Play'}>
            <Icon name={p.isPlaying ? 'pause' : 'play'} size={22} />
          </button>
          <button className="icon-btn" onClick={p.onNext} aria-label="Next track" title="Next">
            <Icon name="next" size={22} />
          </button>
          <button
            className={`icon-btn toggle ${p.repeat !== 'off' ? 'active' : ''}`}
            onClick={p.onToggleRepeat}
            aria-label={`Repeat: ${p.repeat}`}
            title={`Repeat: ${p.repeat}`}
          >
            <Icon name={p.repeat === 'one' ? 'repeat1' : 'repeat'} size={18} />
          </button>
        </div>
        <div className="player-progress">
          <span className="time">{formatTime(cur)}</span>
          <input
            className="range"
            type="range"
            min="0"
            max={dur || 1}
            step="0.05"
            value={cur}
            style={{ '--p': pct }}
            onChange={(e) => p.onSeek(Number(e.target.value))}
            aria-label="Seek"
          />
          <span className="time">{formatTime(dur)}</span>
        </div>
      </div>

      <div className="player-right">
        {p.sleepRemaining != null && (
          <span className="pill sleep-pill" title="Sleep timer remaining">
            <Icon name="timer" size={14} />
            {formatTime(p.sleepRemaining)}
          </span>
        )}
        <button
          className={`icon-btn toggle ${p.panel === 'lyrics' ? 'active' : ''}`}
          onClick={() => p.onShowPanel('lyrics')}
          aria-label="Lyrics"
          title="Lyrics"
        >
          <Icon name="mic" size={18} />
        </button>
        <button
          className={`icon-btn toggle ${p.panel === 'queue' ? 'active' : ''}`}
          onClick={() => p.onShowPanel('queue')}
          aria-label="Queue"
          title="Queue"
        >
          <Icon name="queue" size={18} />
        </button>
        <button className="icon-btn" onClick={p.onOpenSettings} aria-label="Settings and equalizer" title="Settings and equalizer">
          <Icon name="sliders" size={18} />
        </button>
        <div className="volume">
          <button className="icon-btn" onClick={p.onToggleMute} aria-label={p.muted ? 'Unmute' : 'Mute'} title={p.muted ? 'Unmute' : 'Mute'}>
            <Icon name={p.muted || p.volume === 0 ? 'mute' : 'volume'} size={18} />
          </button>
          <input
            className="range volume-range"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={p.muted ? 0 : p.volume}
            style={{ '--p': volPct }}
            onChange={(e) => p.onVolume(Number(e.target.value))}
            aria-label="Volume"
          />
        </div>
        <button className="icon-btn" onClick={p.onExpand} aria-label="Open full player" title="Full player">
          <Icon name="chevronUp" size={20} />
        </button>
      </div>

      <div className="player-mini">
        <button className="play-btn small" onClick={p.onTogglePlay} aria-label={p.isPlaying ? 'Pause' : 'Play'}>
          <Icon name={p.isPlaying ? 'pause' : 'play'} size={20} />
        </button>
        <button className="icon-btn" onClick={p.onNext} aria-label="Next track">
          <Icon name="next" size={22} />
        </button>
      </div>
    </footer>
  )
}
