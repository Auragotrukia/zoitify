import { useContext } from 'react'
import Icon from './Icons'
import { UiContext } from '../lib/uiContext'
import { albumOf, artistNameOf, formatTime } from '../data/catalog'

export function TrackCover({ track, size = 44, className = '', rounded = 6 }) {
  const album = albumOf(track)
  const coverSrc = (album && album.cover) || (track && track.cover) || ''
  if (coverSrc) {
    return (
      <img
        className={`track-cover ${className}`}
        src={coverSrc}
        alt={album ? `${album.title} cover` : (track && track.title) || 'Cover'}
        width={size}
        height={size}
        style={{ width: size, height: size, borderRadius: rounded }}
        loading="lazy"
      />
    )
  }
  return (
    <div
      className={`track-cover cover-fallback ${className}`}
      style={{ width: size, height: size, borderRadius: rounded }}
      aria-hidden="true"
    >
      <Icon name="note" size={Math.max(14, Math.round(size * 0.45))} />
    </div>
  )
}

export function EqualizerBars() {
  return (
    <span className="eq-bars" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  )
}

export default function TrackList({
  items,
  currentId,
  isPlaying,
  likedIds = [],
  onPlay,
  onToggleLike,
  onAdd,
  onRemove,
  onJumpIndex,
  showIndex = true,
  showAlbum = true,
  showCover = false,
  showRemove = false,
  showDownload = true,
}) {
  const ui = useContext(UiContext)
  if (!items.length) {
    return <div className="empty-note">No tracks here yet.</div>
  }
  return (
    <div className="track-list" role="list">
      <div className={`track-row track-head ${showAlbum ? '' : 'no-album'}`} aria-hidden="true">
        <span className="col-index">{showIndex ? '#' : ''}</span>
        <span className="col-title">Title</span>
        {showAlbum && <span className="col-album">Album</span>}
        <span className="col-actions" />
        <span className="col-time"><Icon name="timer" size={15} /></span>
      </div>
      {items.map((t, i) => {
        const album = albumOf(t)
        const liked = likedIds.includes(t.id)
        const isCurrent = currentId === t.id
        const artist = artistNameOf(t)
        return (
          <div
            key={t.id}
            role="listitem"
            className={`track-row ${isCurrent ? 'current' : ''} ${showAlbum ? '' : 'no-album'}`}
            onClick={() => onPlay && onPlay(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onPlay && onPlay(i)
              }
            }}
            tabIndex={0}
            aria-label={`Play ${t.title} by ${artist}`}
          >
            <span className="col-index">
              {isCurrent && isPlaying ? (
                <EqualizerBars />
              ) : (
                <span className="index-num">{i + 1}</span>
              )}
              <button
                className="row-play icon-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  onPlay && onPlay(i)
                }}
                aria-label={`Play ${t.title}`}
                tabIndex={-1}
              >
                <Icon name="play" size={16} />
              </button>
            </span>
            <span className="col-title">
              {showCover && <TrackCover track={t} size={40} />}
              <span className="title-text">
                <span className="t-title">{t.title}</span>
                <span className="t-artist">{artist}</span>
              </span>
            </span>
            {showAlbum && (
              <span className="col-album muted">{album ? album.title : 'Local file'}</span>
            )}
            <span className="col-actions">
              {onToggleLike && (
                <button
                  className={`icon-btn heart ${liked ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleLike(t.id)
                  }}
                  aria-label={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  aria-pressed={liked}
                >
                  <Icon name={liked ? 'heartFilled' : 'heart'} size={17} />
                </button>
              )}
              {onAdd && (
                <button
                  className="icon-btn row-add"
                  onClick={(e) => {
                    e.stopPropagation()
                    onAdd(t)
                  }}
                  aria-label={`Add ${t.title} to a playlist`}
                  title="Add to playlist"
                >
                  <Icon name="plus" size={19} />
                </button>
              )}
              {showRemove && onRemove && (
                <button
                  className="icon-btn row-remove"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemove(t.id)
                  }}
                  aria-label={`Remove ${t.title}`}
                  title="Remove"
                >
                  <Icon name="close" size={17} />
                </button>
              )}
              {showDownload && ui.onDownload && !t.isLocal && (
                <button
                  className={`icon-btn row-dl ${(ui.downloadedIds || []).includes(t.id) ? 'downloaded' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    if ((ui.downloadedIds || []).includes(t.id)) {
                      if (ui.onRemoveDownload) ui.onRemoveDownload(t)
                    } else {
                      ui.onDownload(t)
                    }
                  }}
                  aria-label={
                    (ui.downloadedIds || []).includes(t.id)
                      ? `Remove download for ${t.title}`
                      : `Download ${t.title} for offline play`
                  }
                  title={(ui.downloadedIds || []).includes(t.id) ? 'Downloaded · remove' : 'Download for offline'}
                >
                  <Icon name={(ui.downloadedIds || []).includes(t.id) ? 'check' : 'download'} size={17} />
                </button>
              )}
            </span>
            <span className="col-time muted">{formatTime(t.duration)}</span>
          </div>
        )
      })}
    </div>
  )
}
