import Icon from './Icons'
import { TrackCover } from './TrackList'
import { artistNameOf, formatTime } from '../data/catalog'

const pctOf = (v, max) => `${max > 0 ? Math.min(100, Math.max(0, (v / max) * 100)) : 0}%`

export default function PlayerBar(p) {
  const track = p.track
  const dur = p.duration || (track ? track.duration : 0) || 0
  const cur = Math.min(p.currentTime || 0, dur || 0)

  if (!track) {
    return (
      <footer className="z-player z-player-empty" aria-label="Player">
        <span className="z-player-cover z-player-placeholder" aria-hidden="true">
          <Icon name="note" size={20} />
        </span>
        <div className="z-player-meta static">
          <span className="z-player-title">Nothing playing</span>
          <span className="z-player-artist">Pick a song to start</span>
        </div>
      </footer>
    )
  }

  return (
    <footer className="z-player" aria-label="Player">
      <div className="z-player-bar" aria-hidden="true">
        <i style={{ width: pctOf(cur, dur) }} />
      </div>
      <button type="button" className="z-player-cover" onClick={p.onExpand} aria-label="Open full player" title="Open full player">
        <TrackCover track={track} size={46} rounded={10} />
      </button>
      <button type="button" className="z-player-meta" onClick={p.onExpand} aria-label="Open full player" title="Open full player">
        <span className="z-player-title">{track.title}</span>
        <span className="z-player-artist">{artistNameOf(track)}</span>
      </button>
      <div className="z-player-actions">
        <button
          type="button"
          className={`z-icon-btn z-player-heart ${p.liked ? 'active' : ''}`}
          onClick={p.onToggleLike}
          aria-label={p.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
          aria-pressed={p.liked}
        >
          <Icon name={p.liked ? 'heartFilled' : 'heart'} size={19} />
        </button>
        {p.sleepRemaining != null && (
          <span className="z-player-sleep" title="Sleep timer remaining">
            <Icon name="timer" size={14} />
            {formatTime(p.sleepRemaining)}
          </span>
        )}
        <button type="button" className="z-player-play" onClick={p.onTogglePlay} aria-label={p.isPlaying ? 'Pause' : 'Play'}>
          <Icon name={p.isPlaying ? 'pause' : 'play'} size={20} />
        </button>
        <button type="button" className="z-icon-btn z-player-next" onClick={p.onNext} aria-label="Next track">
          <Icon name="next" size={21} />
        </button>
        <button type="button" className="z-icon-btn z-player-expand" onClick={p.onExpand} aria-label="Open full player">
          <Icon name="chevronUp" size={20} />
        </button>
      </div>
    </footer>
  )
}
