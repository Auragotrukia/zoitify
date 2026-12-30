import { useEffect, useRef } from 'react'
import Icon from './Icons'
import { TrackCover } from './TrackList'
import { albumOf, artistNameOf } from '../data/catalog'

export function LyricsList({ track, currentTime, duration, onSeek, big = false, wordSync = true, offset = 0, loading = false }) {
  const lyrics = track?.lyrics || []
  const containerRef = useRef(null)
  const lineRefs = useRef([])
  // Positive offset shows the words sooner; negative holds them back.
  const adjTime = (currentTime || 0) + (Number(offset) || 0) / 1000
  const frac = duration > 0 ? adjTime / duration : 0
  let active = -1
  lyrics.forEach((l, i) => {
    if (l.at <= frac + 0.001) active = i
  })

  useEffect(() => {
    const c = containerRef.current
    const el = lineRefs.current[active]
    if (c && el) {
      c.scrollTo({ top: Math.max(0, el.offsetTop - c.clientHeight / 2 + el.clientHeight / 2), behavior: 'smooth' })
    }
  }, [active, track?.id])

  return (
    <div className={`lyrics ${big ? 'lyrics-big' : ''}`} ref={containerRef}>
      {!lyrics.length ? (
        loading ? (
          <div className="empty-note z-lyrics-loading">
            <span className="z-lyrics-dot" aria-hidden="true" />
            Looking up lyrics for “{track.title}”…
          </div>
        ) : (
          <div className="empty-note">
            No lyrics found for this track. YouTube Music and add-on songs are looked up in LRCLIB; local files do not have lyrics.
          </div>
        )
      ) : (
        <div className="lyrics-inner">
          <div className="lyrics-head">
            <strong>{track.title}</strong>
            <span>{artistNameOf(track)}</span>
          </div>
          {lyrics.map((l, i) => {
            const nextAt = i + 1 < lyrics.length ? lyrics[i + 1].at : 1
            const span = Math.max(0.001, nextAt - l.at)
            const within = Math.max(0, Math.min(1, (frac - l.at) / span))
            const isActive = i === active
            const words = l.text.split(' ')
            return (
              <button
                key={i}
                ref={(el) => {
                  lineRefs.current[i] = el
                }}
                className={`lyric-line ${isActive ? 'active' : ''} ${i < active ? 'past' : ''} ${isActive && wordSync ? 'word-sync' : ''}`}
                onClick={() => onSeek && duration > 0 && onSeek(Math.max(0, l.at * duration - (Number(offset) || 0) / 1000))}
                title="Jump to this line"
              >
                {isActive && wordSync ? (
                  words.map((w, wi) => (
                    <span key={wi} className={`lyric-word ${within * words.length > wi ? 'on' : ''}`}>
                      {w}
                      {wi < words.length - 1 ? ' ' : ''}
                    </span>
                  ))
                ) : (
                  l.text
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function QueueList({ queue, byId, currentId, isPlaying, onJump, onRemove, emptyText = 'Your queue is empty.' }) {
  const items = queue.ids.map((id, i) => ({ id, i, track: byId[id] })).filter((x) => x.track)
  if (!items.length) return <div className="empty-note">{emptyText}</div>
  return (
    <div className="queue-list">
      {items.map(({ id, i, track }) => {
        const current = id === currentId && i === queue.index
        return (
          <div
            key={`${id}-${i}`}
            className={`queue-row ${current ? 'current' : ''}`}
            onClick={() => onJump && onJump(i)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onJump && onJump(i)
              }
            }}
            aria-label={`Play ${track.title}`}
          >
            <TrackCover track={track} size={40} />
            <span className="queue-meta">
              <span className="q-title">{track.title}</span>
              <span className="q-artist">{artistNameOf(track)}</span>
            </span>
            {current ? (
              <span className="queue-now">{isPlaying ? 'Playing' : 'Paused'}</span>
            ) : (
              onRemove && (
                <button
                  className="icon-btn row-remove"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemove(i)
                  }}
                  aria-label={`Remove ${track.title} from queue`}
                  title="Remove from queue"
                >
                  <Icon name="close" size={16} />
                </button>
              )
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function RightPanel(p) {
  const track = p.track
  const s = p.settings || {}
  const tabs = [
    { id: 'now', label: 'Now playing', icon: 'note' },
    { id: 'queue', label: 'Queue', icon: 'queue' },
    { id: 'lyrics', label: 'Lyrics', icon: 'mic' },
  ]
  const upNext = []
  if (p.queue.ids.length) {
    for (let k = p.queue.index + 1; k < Math.min(p.queue.ids.length, p.queue.index + 4); k++) {
      const t = p.byId[p.queue.ids[k]]
      if (t) upNext.push({ track: t, index: k })
    }
  }

  return (
    <aside className="right-panel panel" aria-label="Now playing panel">
      <div className="panel-tabs" role="tablist" aria-label="Now playing tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={p.panel === t.id}
            className={`panel-tab ${p.panel === t.id ? 'active' : ''}`}
            onClick={() => p.setPanel(t.id)}
          >
            <Icon name={t.icon} size={16} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {p.panel === 'now' && (
        <div className="panel-body">
          {track ? (
            <>
              <div className="now-cover-wrap">
                <TrackCover track={track} size={286} rounded={12} className="now-cover" />
              </div>
              <div className="now-title-row">
                <div>
                  <div className="now-title">{track.title}</div>
                  <div className="now-sub">
                    {track.artistId ? (
                      <button className="link-btn" onClick={() => p.go({ name: 'artist', id: track.artistId })}>
                        {artistNameOf(track)}
                      </button>
                    ) : (
                      <span>{artistNameOf(track)}</span>
                    )}
                  </div>
                </div>
                <button
                  className={`icon-btn heart big ${p.liked ? 'active' : ''}`}
                  onClick={p.onToggleLike}
                  aria-label={p.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  aria-pressed={p.liked}
                >
                  <Icon name={p.liked ? 'heartFilled' : 'heart'} size={22} />
                </button>
              </div>
              {albumOf(track) && (
                <button className="now-album" onClick={() => p.go({ name: 'album', id: track.albumId })}>
                  <TrackCover track={track} size={26} rounded={4} />
                  <span>{albumOf(track).title}</span>
                  <span className="muted">· {albumOf(track).year}</span>
                </button>
              )}
              <button className="btn ghost wide" onClick={p.onExpand}>
                <Icon name="chevronUp" size={18} /> Full player
              </button>
              <div className="upnext">
                <div className="section-kicker">Up next</div>
                {upNext.length ? (
                  upNext.map(({ track: t, index }) => (
                    <button key={`${t.id}-${index}`} className="upnext-row" onClick={() => p.onJump(index)}>
                      <TrackCover track={t} size={38} />
                      <span className="queue-meta">
                        <span className="q-title">{t.title}</span>
                        <span className="q-artist">{artistNameOf(t)}</span>
                      </span>
                      <Icon name="play" size={14} />
                    </button>
                  ))
                ) : (
                  <div className="empty-note small">Nothing else in the queue.</div>
                )}
              </div>
            </>
          ) : (
            <div className="panel-empty">
              <div className="panel-empty-art">
                <Icon name="note" size={40} />
              </div>
              <div className="now-title">Nothing playing</div>
              <p className="muted">Pick a song, album or mix. Lyrics and queue will show up here.</p>
            </div>
          )}
        </div>
      )}

      {p.panel === 'queue' && (
        <div className="panel-body">
          <div className="section-kicker">Queue · {p.queue.ids.length} tracks</div>
          <QueueList
            queue={p.queue}
            byId={p.byId}
            currentId={p.currentId}
            isPlaying={p.isPlaying}
            onJump={p.onJump}
            onRemove={p.onRemove}
            emptyText="Nothing queued. Play a song, album or playlist to fill the queue."
          />
        </div>
      )}

      {p.panel === 'lyrics' && (
        <div className="panel-body">
          {track ? (
            <LyricsList
              track={track}
              currentTime={p.currentTime}
              duration={p.duration}
              onSeek={p.onSeek}
              wordSync={s.wordLyrics !== false}
              offset={s.lyricOffset || 0}
            />
          ) : (
            <div className="empty-note">Play a song to see its lyrics.</div>
          )}
        </div>
      )}
    </aside>
  )
}
