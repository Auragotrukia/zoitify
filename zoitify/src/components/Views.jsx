import { useEffect, useRef, useState } from 'react'
import Icon from './Icons'
import TrackList, { TrackCover } from './TrackList'
import {
  albums,
  artists,
  mixes,
  tracks,
  genres,
  albumById,
  mixById,
  albumTracks,
  artistTracks,
  artistNameOf,
  formatTotal,
  formatTime,
} from '../data/catalog'
import { qualityBadge } from '../lib/sources'

/* ---------------------------------------------------------------- shared bits */

export function MixCover({ mix, size = 180, className = '' }) {
  const covers = (mix.covers && mix.covers.length ? mix.covers : ['/covers/neon-tide.svg']).slice(0, 2)
  return (
    <div className={`mix-cover ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {covers.length > 1 ? (
        <>
          <img src={covers[0]} alt="" loading="lazy" />
          <img src={covers[1]} alt="" loading="lazy" />
        </>
      ) : (
        <img src={covers[0]} alt="" loading="lazy" />
      )}
    </div>
  )
}

function Section({ title, kicker, onAction, actionLabel = 'Show all', children }) {
  return (
    <section className="section">
      <div className="section-head">
        <div>
          {kicker && <div className="section-kicker">{kicker}</div>}
          <h2>{title}</h2>
        </div>
        {onAction && (
          <button className="text-btn" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

export function AlbumCard({ album, app }) {
  const artist = artists.find((a) => a.id === album.artistId)
  const ids = albumTracks(album.id).map((t) => t.id)
  const open = () => app.go({ name: 'album', id: album.id })
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          open()
        }
      }}
      aria-label={`Open album ${album.title}`}
    >
      <div className="card-art">
        <img src={album.cover} alt={`${album.title} cover`} loading="lazy" />
        <button
          className="card-play"
          onClick={(e) => {
            e.stopPropagation()
            app.playIds(ids, 0, `Album · ${album.title}`)
          }}
          aria-label={`Play ${album.title}`}
          title="Play album"
        >
          <Icon name="play" size={20} />
        </button>
      </div>
      <div className="card-title">{album.title}</div>
      <div className="card-sub">
        {artist ? artist.name : ''} · {album.year}
      </div>
    </div>
  )
}

function MixCard({ mix, app }) {
  const open = () => app.go({ name: 'collection', id: mix.id })
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          open()
        }
      }}
      aria-label={`Open ${mix.title}`}
    >
      <div className="card-art">
        <MixCover mix={mix} size={220} className="mix-cover-card" />
        <button
          className="card-play"
          onClick={(e) => {
            e.stopPropagation()
            app.playIds(mix.trackIds, 0, mix.title)
          }}
          aria-label={`Play ${mix.title}`}
          title="Play mix"
        >
          <Icon name="play" size={20} />
        </button>
      </div>
      <div className="card-title">{mix.title}</div>
      <div className="card-sub">{mix.description}</div>
    </div>
  )
}

function ArtistCard({ artist, app }) {
  return (
    <div
      className="card artist-card"
      role="button"
      tabIndex={0}
      onClick={() => app.go({ name: 'artist', id: artist.id })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          app.go({ name: 'artist', id: artist.id })
        }
      }}
      aria-label={`Open artist ${artist.name}`}
    >
      <div
        className="card-art artist-avatar"
        style={{ background: `linear-gradient(135deg, ${artist.gradients[0]}, ${artist.gradients[1]})` }}
      >
        <span className="artist-initials">{artist.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
      </div>
      <div className="card-title">{artist.name}</div>
      <div className="card-sub">Artist</div>
    </div>
  )
}

/* ---------------------------------------------------------------- home / search / library (photo layout) */

function BtnIcon({ name, onClick, label, size = 22, className = '' }) {
  return (
    <button type="button" className={`z-icon-btn ${className}`} onClick={onClick} aria-label={label} title={label}>
      <Icon name={name} size={size} />
    </button>
  )
}

function YtSongRow({ track, app, onPlay }) {
  const isCurrent = app.currentId === track.id
  return (
    <div
      className={`z-row ${isCurrent ? 'playing' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onPlay}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onPlay()
        }
      }}
      aria-label={`Play ${track.title} by ${artistNameOf(track)}`}
    >
      <TrackCover track={track} size={50} rounded={10} />
      <div className="z-row-text">
        <strong>{track.title}</strong>
        <span>
          {artistNameOf(track)}
          {track.album ? ` · ${track.album}` : ''}
        </span>
      </div>
      {track.quality && qualityBadge(track.quality) ? <span className="z-qbadge">{qualityBadge(track.quality)}</span> : null}
      <span className="z-row-time">{formatTime(track.duration)}</span>
      <button
        type="button"
        className="z-row-more"
        onClick={(e) => {
          e.stopPropagation()
          app.setAddTrackId(track.id)
        }}
        aria-label={`Add ${track.title} to a playlist`}
        title="Add to playlist"
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  )
}

function Tile({ track, app, onPlay, size = 108, caption }) {
  return (
    <button type="button" className="z-tile" onClick={onPlay} aria-label={`Play ${track.title}`}>
      <span className="z-tile-art">
        <TrackCover track={track} size={size} rounded={14} />
        <span className="z-tile-play">
          <Icon name="play" size={16} />
        </span>
      </span>
      <span className="z-tile-title">{track.title}</span>
      <span className="z-tile-sub">{caption || artistNameOf(track)}</span>
    </button>
  )
}

function SecHead({ title, action, actionLabel = 'See all', onAction }) {
  return (
    <div className="z-sec-head">
      <h2>{title}</h2>
      {action !== false && (
        <button type="button" className="z-see-all" onClick={onAction || action}>
          {actionLabel} ›
        </button>
      )}
    </div>
  )
}

export function HomeView({ app }) {
  const hour = new Date().getHours()
  const greeting = hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,'
  const name = String(app.userName || 'Guest').trim() || 'Guest'
  const real = (app.ytHome || []).filter((t) => t && (t.videoId || t.previewUrl))
  const seed = new Date().getDate() + hour
  const rank = (t) => {
    const s = `${t.id}:${seed}`
    let h = 0
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
    return h
  }
  // AI Picks: a fresh order of real songs each day/hour, and sooner songs you
  // played before. Real songs only: no demo catalog tracks on Home.
  const aiPicks = [...real]
    .map((t) => {
      const played = (app.recentTracks || []).findIndex((r) => r && r.id === t.id)
      return { t, score: rank(t) + (played >= 0 ? played * 350000 : 0) }
    })
    .sort((a, b) => a.score - b.score)
    .map((x) => x.t)
  const hero = aiPicks[0] || null
  const aiIds = aiPicks.map((t) => t.id)
  const recentReal = (app.recentTracks || [])
    .filter((t) => t && (t.videoId || t.previewUrl || t.isReal || t.isYt))
    .slice(0, 8)
  const recentIds = recentReal.map((t) => t.id)
  const topRows = aiPicks.slice(0, 9)
  const moreTiles = aiPicks.slice(9, 20)
  const loading = !!app.homeLoading
  const failed = !loading && !real.length

  return (
    <div className="z-view z-home">
      <header className="z-topbar">
        <span className="z-wordmark">Zoitify</span>
        <div className="z-top-actions">
          <BtnIcon name="search" onClick={() => app.go({ name: 'search' })} label="Search" />
          <button type="button" className="z-avatar" onClick={() => app.openSettings('profile')} aria-label="Open profile and settings">
            {app.userAvatar ? (
              <img src={app.userAvatar} alt="" />
            ) : (
              <span className="z-avatar-letter">{name.slice(0, 1).toUpperCase()}</span>
            )}
          </button>
        </div>
      </header>

      <div className="z-greeting">
        <span>{greeting}</span>
        <h1>{name}</h1>
        {app.userSub && app.userSub !== 'Not signed in' ? <em className="z-greeting-sub">{app.userSub}</em> : null}
      </div>

      {hero ? (
        <section className="z-hero z-hero-ai" aria-label="AI Pick">
          {hero.cover ? <img className="z-hero-bg" src={hero.cover} alt="" /> : null}
          <div className="z-hero-shade" />
          <div className="z-hero-glow" aria-hidden="true" />
          <div className="z-hero-text">
            <span className="z-hero-kicker">
              <Icon name="sparkles" size={13} /> AI Pick · For you
            </span>
            <strong>{hero.title}</strong>
            <span>{artistNameOf(hero)}{hero.album ? ` · ${hero.album}` : ''}</span>
          </div>
          <button
            type="button"
            className="z-hero-play"
            onClick={() => app.playYtList(aiPicks, 0, 'AI Picks')}
            aria-label={`Play ${hero.title}`}
          >
            <Icon name="play" size={24} />
          </button>
        </section>
      ) : (
        <section className={`z-hero z-hero-ai z-hero-empty ${loading ? 'is-loading' : ''}`} aria-label="AI Picks">
          <div className="z-hero-shade" />
          <div className="z-hero-glow" aria-hidden="true" />
          <div className="z-hero-text">
            <span className="z-hero-kicker">
              <Icon name="sparkles" size={13} /> AI Picks
            </span>
            <strong>{loading ? 'Finding songs for you…' : 'Find your next favourite song'}</strong>
            <span>
              {loading
                ? (app.hasNative ? 'Asking YouTube Music through InnerTubeX' : 'Loading real songs')
                : (app.realSongsError || 'Search for a song or artist to start your picks.')}
            </span>
          </div>
          <button
            type="button"
            className="z-hero-play"
            onClick={() => app.go({ name: 'search' })}
            aria-label="Open search"
          >
            <Icon name="search" size={22} />
          </button>
        </section>
      )}

      {failed ? (
        <div className="z-ai-empty">
          <Icon name="sparkles" size={20} />
          <div>
            <strong>AI Picks could not load real songs</strong>
            <span>{app.realSongsError || 'Check your connection and try again.'}</span>
          </div>
          <button type="button" className="z-chip active" onClick={() => app.go({ name: 'search' })}>
            Search
          </button>
        </div>
      ) : null}

      {loading && !real.length ? (
        <section className="z-section">
          <SecHead title="AI Picks for You" action={false} />
          <div className="z-hrow">
            {[0, 1, 2, 3].map((i) => (
              <span className="z-skeleton-tile" key={i}>
                <i />
                <b />
                <em />
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {topRows.length > 0 && (
        <section className="z-section">
          <SecHead
            title="AI Picks for You"
            actionLabel="Play all"
            onAction={() => app.playYtList(aiPicks, 0, 'AI Picks')}
          />
          <div className="z-hrow">
            {topRows.map((t, i) => (
              <Tile
                key={t.id}
                track={t}
                app={app}
                size={116}
                onPlay={() => app.playYtList(aiPicks, aiIds.indexOf(t.id) >= 0 ? aiIds.indexOf(t.id) : i, 'AI Picks')}
                caption={artistNameOf(t)}
              />
            ))}
          </div>
        </section>
      )}

      {recentReal.length > 0 && (
        <section className="z-section">
          <SecHead title="Recently Played" onAction={() => app.go({ name: 'history' })} actionLabel="See all" />
          <div className="z-hrow">
            {recentReal.map((t, i) => (
              <Tile
                key={t.id}
                track={t}
                app={app}
                size={108}
                onPlay={() => app.playYtList(recentReal, i, 'Recently played')}
                caption={t.album || artistNameOf(t)}
              />
            ))}
          </div>
        </section>
      )}

      {real.length > 0 && (
        <section className="z-section">
          <SecHead
            title={app.hasNative ? 'From YouTube Music' : 'Trending songs'}
            actionLabel="Play all"
            onAction={() => app.playYtList(aiPicks, 0, app.hasNative ? 'YouTube Music' : 'Real songs')}
          />
          <div className="z-list z-glass-list">
            {aiPicks.slice(0, 7).map((t, i) => (
              <YtSongRow key={t.id} track={t} app={app} onPlay={() => app.playYtList(aiPicks, i, app.hasNative ? 'YouTube Music' : 'Real songs')} />
            ))}
          </div>
        </section>
      )}

      {moreTiles.length > 0 && (
        <section className="z-section">
          <SecHead title="More to explore" action={false} />
          <div className="z-hrow">
            {moreTiles.map((t) => (
              <Tile
                key={t.id}
                track={t}
                app={app}
                size={108}
                onPlay={() => app.playYtList(aiPicks, aiIds.indexOf(t.id), 'AI Picks')}
                caption={artistNameOf(t)}
              />
            ))}
          </div>
        </section>
      )}

      {real.length > 0 && !app.hasNative ? (
        <p className="z-note z-home-note">
          Real songs in this browser use 30-second previews. In the Android app, the same songs play in full through
          InnerTubeX.
        </p>
      ) : null}
    </div>
  )
}

/* ---------------------------------------------------------------- search */

const SEARCH_CATS = [
  { id: 'Songs', icon: 'note', tone: 'violet' },
  { id: 'Artists', icon: 'mic', tone: 'green' },
  { id: 'Albums', icon: 'library', tone: 'pink' },
  { id: 'Playlists', icon: 'queue', tone: 'orange' },
]

const BROWSE = [
  { id: 'Chill', q: 'chill songs', grad: 'linear-gradient(135deg, #1f5fa8 0%, #0b1e36 100%)' },
  { id: 'Workout', q: 'workout songs', grad: 'linear-gradient(135deg, #b3244a 0%, #1a0a14 100%)' },
  { id: 'Focus', q: 'focus music', grad: 'linear-gradient(135deg, #4c5a7a 0%, #141a26 100%)' },
  { id: 'Party', q: 'party songs', grad: 'linear-gradient(135deg, #7a35c9 0%, #1c1036 100%)' },
  { id: 'Late Night', q: 'late night songs', grad: 'linear-gradient(135deg, #182a52 0%, #070b16 100%)' },
  { id: 'Lo-fi', q: 'lofi songs', grad: 'linear-gradient(135deg, #8a5a2b 0%, #1d1208 100%)' },
]

export function SearchView({ app }) {
  const { query, setQuery, results } = app.search
  const q = query.trim()
  const [cat, setCat] = useState('Songs')
  const [ytResults, setYtResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (!q) {
      setYtResults([])
      setBusy(false)
      setErr('')
      return undefined
    }
    let cancelled = false
    setBusy(true)
    setErr('')
    const term =
      cat === 'Songs' ? q : cat === 'Artists' ? `${q} artist` : cat === 'Albums' ? `${q} album` : `${q} playlist`
    const timer = setTimeout(() => {
      app
        .searchYouTube(term, 24)
        .then((list) => {
          if (!cancelled) setYtResults(list)
        })
        .catch((e) => {
          if (!cancelled) {
            setYtResults([])
            setErr((e && e.message) || 'YouTube Music search failed')
          }
        })
        .finally(() => {
          if (!cancelled) setBusy(false)
        })
    }, 450)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [q, cat, app.searchYouTube])

  const trending = (app.ytHome || []).slice(0, 6)

  return (
    <div className="z-view">
      <header className="z-page-head">
        <h1>Search</h1>
      </header>

      <div className="z-search">
        <Icon name="search" size={20} />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search songs, artists..."
          aria-label="Search music"
          autoComplete="off"
        />
        {query ? (
          <button type="button" className="z-search-clear" onClick={() => { setQuery(''); inputRef.current && inputRef.current.focus() }} aria-label="Clear search">
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </div>

      <div className="z-cats" role="tablist" aria-label="Search type">
        {SEARCH_CATS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={cat === c.id}
            className={`z-cat ${cat === c.id ? 'active' : ''}`}
            onClick={() => setCat(c.id)}
          >
            <span className={`z-cat-ic ${c.tone}`}>
              <Icon name={c.icon} size={19} />
            </span>
            <span>{c.id}</span>
          </button>
        ))}
      </div>

      {!q ? (
        <>
          {trending.length > 0 && (
            <section className="z-section">
              <SecHead title={app.hasNative ? 'Trending on YouTube Music' : 'Trending songs'} action={false} />
              <div className="z-list">
                {trending.map((t, i) => (
                  <YtSongRow
                    key={t.id}
                    track={t}
                    app={app}
                    onPlay={() => app.playYtList(trending, i, app.hasNative ? 'YouTube Music' : 'Real songs')}
                  />
                ))}
              </div>
            </section>
          )}
          <section className="z-section">
            <SecHead title="Browse Categories" action={false} />
            <div className="z-browse">
              {BROWSE.map((b) => (
                <button key={b.id} type="button" className="z-browse-card" style={{ background: b.grad }} onClick={() => { setCat('Songs'); setQuery(b.q) }}>
                  <span>{b.id}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="z-section">
            <SecHead
              title={busy ? 'Searching…' : `${cat} · Real songs`}
              actionLabel="Play all"
              onAction={() => ytResults.length && app.playYtList(ytResults, 0, `Search · ${q}`)}
              action={ytResults.length > 0}
            />
            {err ? <p className="z-note">{err}</p> : null}
            {ytResults.length ? (
              <div className="z-list z-glass-list">
                {ytResults.map((t, i) => (
                  <YtSongRow key={t.id} track={t} app={app} onPlay={() => app.playYtList(ytResults, i, `Search · ${q}`)} />
                ))}
              </div>
            ) : !busy ? (
              <p className="z-note">No songs found for “{q}”. Try another spelling.</p>
            ) : null}
            {!app.hasNative && ytResults.length ? (
              <p className="z-note">
                In this browser, real songs play as 30-second previews. The Android app plays full songs through
                InnerTubeX.
              </p>
            ) : null}
          </section>

          {results && results.tracks.length > 0 && (
            <section className="z-section">
              <SecHead title="In your library" action={false} />
              <div className="z-list">
                {results.tracks.slice(0, 12).map((t, i) => (
                  <YtSongRow
                    key={t.id}
                    track={t}
                    app={app}
                    onPlay={() => app.playIds(results.tracks.map((x) => x.id), i, 'Search')}
                  />
                ))}
              </div>
            </section>
          )}
          {results && results.albums.length > 0 && (
            <section className="z-section">
              <SecHead title="Albums" action={false} />
              <div className="z-hrow">
                {results.albums.map((a) => (
                  <button key={a.id} type="button" className="z-tile" onClick={() => app.go({ name: 'album', id: a.id })}>
                    <span className="z-tile-art">
                      <img className="z-tile-img" src={a.cover} alt="" loading="lazy" />
                    </span>
                    <span className="z-tile-title">{a.title}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {(!results || (!results.tracks.length && !results.albums.length && !results.artists.length)) && !ytResults.length && !busy ? (
            <div className="z-empty">
              <h3>No results for “{q}”</h3>
              <p>Try a song name, an artist, or a genre like lo-fi or synthwave.</p>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- library */

export function LibraryView({ app }) {
  const [filter, setFilter] = useState('Playlists')
  const chips = ['Playlists', 'Albums', 'Artists', 'Tracks']
  const yt = app.ytHome || []

  return (
    <div className="z-view">
      <header className="z-page-head">
        <h1>Your Library</h1>
        <div className="z-top-actions">
          <BtnIcon name="search" onClick={() => app.go({ name: 'search' })} label="Search" />
          <BtnIcon name="plus" onClick={() => app.createPlaylist()} label="New playlist" />
        </div>
      </header>

      <div className="z-chips" role="tablist" aria-label="Library filter">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={filter === c}
            className={`z-chip ${filter === c ? 'active' : ''}`}
            onClick={() => setFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>

      {filter === 'Playlists' && (
        <>
          <div className="z-list z-lib-list">
            <button type="button" className="z-lib-row" onClick={() => app.go({ name: 'collection', id: 'liked' })}>
              <span className="z-lib-art z-liked-art">
                <Icon name="heartFilled" size={24} />
              </span>
              <span className="z-row-text">
                <strong>Liked Songs</strong>
                <span>{app.liked.length} {app.liked.length === 1 ? 'song' : 'songs'}</span>
              </span>
              <span
                className="z-row-play"
                role="button"
                aria-label="Play Liked Songs"
                onClick={(e) => {
                  e.stopPropagation()
                  app.playIds(app.liked, 0, 'Liked Songs')
                }}
              >
                <Icon name="play" size={15} />
              </span>
            </button>

            {app.playlists.map((pl) => {
              const first = pl.trackIds.map((id) => app.byId[id]).find(Boolean)
              return (
                <button key={pl.id} type="button" className="z-lib-row" onClick={() => app.go({ name: 'collection', id: pl.id })}>
                  {first ? (
                    <TrackCover track={first} size={52} rounded={10} className="z-lib-art" />
                  ) : (
                    <span className="z-lib-art z-lib-fallback">
                      <Icon name="note" size={22} />
                    </span>
                  )}
                  <span className="z-row-text">
                    <strong>{pl.name}</strong>
                    <span>{pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}</span>
                  </span>
                  {pl.trackIds.length > 0 && (
                    <span
                      className="z-row-play"
                      role="button"
                      aria-label={`Play ${pl.name}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        app.playIds(pl.trackIds, 0, `Playlist · ${pl.name}`)
                      }}
                    >
                      <Icon name="play" size={15} />
                    </span>
                  )}
                </button>
              )
            })}

            <button type="button" className="z-lib-row z-lib-action" onClick={() => app.createPlaylist()}>
              <span className="z-lib-art z-lib-fallback">
                <Icon name="plus" size={22} />
              </span>
              <span className="z-row-text">
                <strong>Create Playlist</strong>
                <span>Start a fresh collection</span>
              </span>
            </button>

            <button type="button" className="z-lib-row z-lib-action" onClick={() => app.openFilePicker()}>
              <span className="z-lib-art z-lib-fallback">
                <Icon name="upload" size={20} />
              </span>
              <span className="z-row-text">
                <strong>Import Playlist</strong>
                <span>Add music files from this device</span>
              </span>
            </button>

            <button type="button" className="z-lib-row z-lib-action" onClick={() => app.openSettings('addons')}>
              <span className="z-lib-art z-lib-fallback">
                <Icon name="puzzle" size={20} />
              </span>
              <span className="z-row-text">
                <strong>Add-ons</strong>
                <span>Lossless, hi-res and extra sources</span>
              </span>
            </button>

            <button type="button" className="z-lib-row z-lib-action" onClick={() => app.go({ name: 'local' })}>
              <span className="z-lib-art z-lib-fallback">
                <Icon name="folder" size={20} />
              </span>
              <span className="z-row-text">
                <strong>Local files</strong>
                <span>{app.localTracks.length ? `${app.localTracks.length} tracks ready` : 'Play music from this device'}</span>
              </span>
            </button>

            {app.downloadedTracks.length > 0 && (
              <button type="button" className="z-lib-row z-lib-action" onClick={() => setFilter('Tracks')}>
                <span className="z-lib-art z-lib-fallback">
                  <Icon name="download" size={20} />
                </span>
                <span className="z-row-text">
                  <strong>Downloads</strong>
                  <span>{app.downloadedTracks.length} saved for offline play</span>
                </span>
              </button>
            )}
          </div>

          {app.recentTracks.length > 0 && (
            <section className="z-section">
              <SecHead title="Recently Played" onAction={() => app.go({ name: 'history' })} />
              <div className="z-hrow">
                {app.recentTracks.slice(0, 8).map((t, i) => (
                  <Tile
                    key={t.id}
                    track={t}
                    app={app}
                    size={108}
                    onPlay={() => app.playIds(app.recentTracks.slice(0, 8).map((x) => x.id), i, 'Recently played')}
                    caption={artistNameOf(t)}
                  />
                ))}
              </div>
            </section>
          )}

          {yt.length > 0 && (
            <section className="z-section">
              <SecHead title="From YouTube Music" actionLabel="Play all" onAction={() => app.playYtList(yt, 0, 'YouTube Music')} />
              <div className="z-list">
                {yt.slice(0, 4).map((t, i) => (
                  <YtSongRow key={t.id} track={t} app={app} onPlay={() => app.playYtList(yt, i, 'YouTube Music')} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {filter === 'Albums' && (
        <section className="z-section">
          <div className="z-hrow z-wrap">
            {albums.map((a) => (
              <button key={a.id} type="button" className="z-tile" onClick={() => app.go({ name: 'album', id: a.id })}>
                <span className="z-tile-art">
                  <img className="z-tile-img" src={a.cover} alt="" loading="lazy" />
                </span>
                <span className="z-tile-title">{a.title}</span>
                <span className="z-tile-sub">{a.year}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {filter === 'Artists' && (
        <section className="z-section">
          <div className="z-hrow z-wrap">
            {artists.map((a) => (
              <button key={a.id} type="button" className="z-tile z-artist-tile" onClick={() => app.go({ name: 'artist', id: a.id })}>
                <span className="z-tile-art z-artist-art" style={{ background: `linear-gradient(135deg, ${a.gradients[0]}, ${a.gradients[1]})` }}>
                  <span>{a.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
                </span>
                <span className="z-tile-title">{a.name}</span>
                <span className="z-tile-sub">Artist</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {filter === 'Tracks' && (
        <section className="z-section">
          <div className="z-list z-tracklist-wrap">
            {app.liked.length > 0 && (
              <SecHead title="Liked Songs" actionLabel="Play" onAction={() => app.playIds(app.liked, 0, 'Liked Songs')} />
            )}
            <TrackList
              items={app.liked.length ? app.liked.map((id) => app.byId[id]).filter(Boolean) : tracks}
              currentId={app.currentId}
              isPlaying={app.isPlaying}
              likedIds={app.liked}
              onPlay={(i) => {
                const list = app.liked.length ? app.liked : tracks.map((t) => t.id)
                app.playIds(list, i, 'Library')
              }}
              onToggleLike={app.toggleLike}
              onAdd={(t) => app.setAddTrackId(t.id)}
              showCover
              showAlbum={false}
            />
          </div>
        </section>
      )}

      {app.addonTracks && app.addonTracks.length > 0 && filter === 'Tracks' && (
        <section className="z-section">
          <SecHead title="Add-on tracks" actionLabel="Play all" onAction={() => app.playIds(app.addonTracks.map((t) => t.id), 0, 'Add-ons')} />
          <div className="z-list">
            {app.addonTracks.map((t, i) => (
              <YtSongRow key={t.id} track={t} app={app} onPlay={() => app.playIds(app.addonTracks.map((x) => x.id), i, 'Add-ons')} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- local files */

export function LocalView({ app }) {
  const items = app.localTracks
  const ids = items.map((t) => t.id)
  return (
    <div className="view collection">
      <header className="hero local-hero">
        <div className="hero-art cover-fallback hero-cover-fallback">
          <Icon name="folder" size={84} />
        </div>
        <div className="hero-info">
          <span className="hero-kicker">On this device</span>
          <h1 className="hero-title">Local files</h1>
          <p className="hero-artist-line">
            Your own music, in the same player. {items.length ? `${items.length} ${items.length === 1 ? 'track' : 'tracks'} loaded.` : 'No tracks yet.'}
          </p>
          <div className="hero-actions">
            {items.length > 0 && (
              <>
                <button className="play-btn round" onClick={() => app.playIds(ids, 0, 'Local files')} aria-label="Play local files">
                  <Icon name="play" size={24} />
                </button>
                <button className="btn ghost" onClick={() => app.shufflePlay(ids, 'Local files')}>
                  <Icon name="shuffle" size={18} /> Shuffle
                </button>
              </>
            )}
            <button className="btn primary" onClick={() => app.openFilePicker()} disabled={app.localBusy}>
              <Icon name="upload" size={18} /> {app.localBusy ? 'Reading files…' : items.length ? 'Add more files' : 'Choose files'}
            </button>
          </div>
        </div>
      </header>
      <div className="view-body">
        {items.length ? (
          <TrackList
            items={items}
            currentId={app.currentId}
            isPlaying={app.isPlaying}
            likedIds={app.liked}
            onPlay={(i) => app.playIds(ids, i, 'Local files')}
            onToggleLike={app.toggleLike}
            onAdd={(t) => app.setAddTrackId(t.id)}
            showAlbum={false}
          />
        ) : (
          <div className="empty-state">
            <div className="panel-empty-art">
              <Icon name="folder" size={36} />
            </div>
            <h3>No local files yet</h3>
            <p className="muted">
              Pick audio files from this device. They stay in this browser tab and are never uploaded. Name files like
              “Artist - Title.mp3” to fill in both fields automatically.
            </p>
            <button className="btn primary" onClick={() => app.openFilePicker()} disabled={app.localBusy}>
              <Icon name="upload" size={18} /> Choose audio files
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- liked / mix / playlist */

export function CollectionView({ app, id }) {
  if (id === 'liked') {
    const items = app.liked.map((tid) => app.byId[tid]).filter(Boolean)
    const ids = items.map((t) => t.id)
    return (
      <div className="view collection">
        <header className="hero liked-hero">
          <div className="hero-art liked-cover hero-liked-art">
            <Icon name="heartFilled" size={92} />
          </div>
          <div className="hero-info">
            <span className="hero-kicker">Playlist</span>
            <h1 className="hero-title">Liked Songs</h1>
            <p className="hero-artist-line">
              Every song you hearted. <span className="muted">· {items.length} {items.length === 1 ? 'song' : 'songs'}</span>
            </p>
            <div className="hero-actions">
              <button
                className="play-btn round"
                onClick={() => app.playIds(ids, 0, 'Liked Songs')}
                disabled={!items.length}
                aria-label="Play Liked Songs"
              >
                <Icon name="play" size={24} />
              </button>
              <button className="btn ghost" onClick={() => app.shufflePlay(ids, 'Liked Songs')} disabled={!items.length}>
                <Icon name="shuffle" size={18} /> Shuffle
              </button>
            </div>
          </div>
        </header>
        <div className="view-body">
          {items.length ? (
            <TrackList
              items={items}
              currentId={app.currentId}
              isPlaying={app.isPlaying}
              likedIds={app.liked}
              onPlay={(i) => app.playIds(ids, i, 'Liked Songs')}
              onToggleLike={app.toggleLike}
              onAdd={(t) => app.setAddTrackId(t.id)}
            />
          ) : (
            <div className="empty-state">
              <div className="panel-empty-art">
                <Icon name="heart" size={36} />
              </div>
              <h3>No liked songs yet</h3>
              <p className="muted">Tap the heart on any song. It lands here and stays saved in this browser.</p>
              <button className="btn primary" onClick={() => app.go({ name: 'search' })}>
                Find music
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  const mix = mixById[id]
  if (mix) {
    const items = mix.trackIds.map((tid) => app.byId[tid]).filter(Boolean)
    const ids = items.map((t) => t.id)
    return (
      <div className="view collection">
        <header className="hero mix-hero" style={{ '--hero-color': mix.color }}>
          <div className="hero-art">
            <MixCover mix={mix} size={210} className="hero-mix-cover" />
          </div>
          <div className="hero-info">
            <span className="hero-kicker">Mix</span>
            <h1 className="hero-title">{mix.title}</h1>
            <p className="hero-artist-line">{mix.description}</p>
            <p className="hero-meta muted">{items.length} songs · {formatTotal(items.reduce((s, t) => s + t.duration, 0))}</p>
            <div className="hero-actions">
              <button className="play-btn round" onClick={() => app.playIds(ids, 0, mix.title)} aria-label={`Play ${mix.title}`}>
                <Icon name="play" size={24} />
              </button>
              <button className="btn ghost" onClick={() => app.shufflePlay(ids, mix.title)}>
                <Icon name="shuffle" size={18} /> Shuffle
              </button>
            </div>
          </div>
        </header>
        <div className="view-body">
          <TrackList
            items={items}
            currentId={app.currentId}
            isPlaying={app.isPlaying}
            likedIds={app.liked}
            onPlay={(i) => app.playIds(ids, i, mix.title)}
            onToggleLike={app.toggleLike}
            onAdd={(t) => app.setAddTrackId(t.id)}
          />
        </div>
      </div>
    )
  }

  const pl = app.playlists.find((p) => p.id === id)
  if (!pl) {
    return (
      <div className="view">
        <div className="view-body">
          <div className="empty-state">
            <h3>Playlist not found</h3>
            <button className="btn primary" onClick={() => app.go({ name: 'library' })}>
              Back to Library
            </button>
          </div>
        </div>
      </div>
    )
  }

  const items = pl.trackIds.map((tid) => app.byId[tid]).filter(Boolean)
  const ids = items.map((t) => t.id)
  const label = `Playlist · ${pl.name}`
  const first = items[0]

  return (
    <div className="view collection" style={{ '--hero-color': first && first.albumId ? '#5b5b6b' : '#3d3d4a' }}>
      <header className="hero playlist-hero">
        <div className="hero-art">
          {first ? (
            <TrackCover track={first} size={210} rounded={10} className="hero-cover-img" />
          ) : (
            <div className="cover-fallback hero-cover-fallback">
              <Icon name="note" size={72} />
            </div>
          )}
        </div>
        <div className="hero-info">
          <span className="hero-kicker">Playlist</span>
          <h1 className="hero-title">{pl.name}</h1>
          <p className="hero-meta muted">
            {items.length} {items.length === 1 ? 'song' : 'songs'}
            {items.length ? ` · ${formatTotal(items.reduce((s, t) => s + t.duration, 0))}` : ''}
          </p>
          <div className="hero-actions">
            <button className="play-btn round" onClick={() => app.playIds(ids, 0, label)} disabled={!items.length} aria-label={`Play ${pl.name}`}>
              <Icon name="play" size={24} />
            </button>
            <button className="btn ghost" onClick={() => app.shufflePlay(ids, label)} disabled={!items.length}>
              <Icon name="shuffle" size={18} /> Shuffle
            </button>
            <button className="btn ghost danger" onClick={() => app.deletePlaylist(pl.id)}>
              <Icon name="trash" size={18} /> Delete
            </button>
          </div>
        </div>
      </header>
      <div className="view-body">
        {items.length ? (
          <TrackList
            items={items}
            currentId={app.currentId}
            isPlaying={app.isPlaying}
            likedIds={app.liked}
            onPlay={(i) => app.playIds(ids, i, label)}
            onToggleLike={app.toggleLike}
            onAdd={(t) => app.setAddTrackId(t.id)}
            onRemove={(tid) => app.removeFromPlaylist(pl.id, tid)}
            showRemove
          />
        ) : (
          <div className="empty-state">
            <div className="panel-empty-art">
              <Icon name="note" size={36} />
            </div>
            <h3>This playlist is empty</h3>
            <p className="muted">Open any album or search result and press + to add songs here.</p>
            <button className="btn primary" onClick={() => app.go({ name: 'search' })}>
              Find music
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- album */

export function AlbumView({ app, id }) {
  const album = albumById[id]
  if (!album) {
    return (
      <div className="view">
        <div className="view-body">
          <div className="empty-state">
            <h3>Album not found</h3>
            <button className="btn primary" onClick={() => app.go({ name: 'home' })}>
              Go Home
            </button>
          </div>
        </div>
      </div>
    )
  }
  const artist = artists.find((a) => a.id === album.artistId)
  const items = albumTracks(album.id)
  const ids = items.map((t) => t.id)
  const label = `Album · ${album.title}`
  const total = items.reduce((s, t) => s + t.duration, 0)

  return (
    <div className="view collection" style={{ '--hero-color': album.color }}>
      <header className="hero album-hero">
        <div className="hero-art">
          <img className="hero-cover-img" src={album.cover} alt={`${album.title} cover`} width={210} height={210} />
        </div>
        <div className="hero-info">
          <span className="hero-kicker">Album</span>
          <h1 className="hero-title">{album.title}</h1>
          <p className="hero-artist-line">
            {artist && (
              <button className="link-btn strong" onClick={() => app.go({ name: 'artist', id: artist.id })}>
                {artist.name}
              </button>
            )}
          </p>
          <p className="hero-meta muted">
            {album.genre} · {album.year} · {items.length} songs, {formatTotal(total)}
          </p>
          <div className="hero-actions">
            <button className="play-btn round" onClick={() => app.playIds(ids, 0, label)} aria-label={`Play ${album.title}`}>
              <Icon name="play" size={24} />
            </button>
            <button className="btn ghost" onClick={() => app.shufflePlay(ids, label)}>
              <Icon name="shuffle" size={18} /> Shuffle
            </button>
          </div>
        </div>
      </header>
      <div className="view-body">
        <TrackList
          items={items}
          currentId={app.currentId}
          isPlaying={app.isPlaying}
          likedIds={app.liked}
          onPlay={(i) => app.playIds(ids, i, label)}
          onToggleLike={app.toggleLike}
          onAdd={(t) => app.setAddTrackId(t.id)}
          showAlbum={false}
        />
        <p className="muted small catalog-foot">
          {album.year} Zoitify demo catalog · Original music generated for this demo. Synced lyrics are included.
        </p>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- artist */

export function ArtistView({ app, id }) {
  const artist = artists.find((a) => a.id === id)
  if (!artist) {
    return (
      <div className="view">
        <div className="view-body">
          <div className="empty-state">
            <h3>Artist not found</h3>
            <button className="btn primary" onClick={() => app.go({ name: 'home' })}>
              Go Home
            </button>
          </div>
        </div>
      </div>
    )
  }
  const items = artistTracks(artist.id)
  const ids = items.map((t) => t.id)
  const artistAlbums = albums.filter((a) => a.artistId === artist.id)
  const label = `Artist · ${artist.name}`

  return (
    <div className="view collection artist-view" style={{ '--hero-color': artist.color }}>
      <header
        className="hero artist-hero"
        style={{ background: `linear-gradient(135deg, ${artist.gradients[0]}, ${artist.gradients[1]})` }}
      >
        <div className="hero-art">
          <div className="artist-big-avatar">
            {artist.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}
          </div>
        </div>
        <div className="hero-info">
          <span className="hero-kicker light">Artist</span>
          <h1 className="hero-title xl">{artist.name}</h1>
          <p className="hero-artist-line light">{artist.bio}</p>
          <p className="hero-meta light">{artist.monthly} monthly listeners</p>
          <div className="hero-actions">
            <button className="play-btn round light" onClick={() => app.playIds(ids, 0, label)} aria-label={`Play ${artist.name}`}>
              <Icon name="play" size={24} />
            </button>
            <button className="btn ghost light" onClick={() => app.shufflePlay(ids, label)}>
              <Icon name="shuffle" size={18} /> Shuffle
            </button>
          </div>
        </div>
      </header>
      <div className="view-body">
        <Section title="Popular" kicker={`By ${artist.name}`}>
          <TrackList
            items={items}
            currentId={app.currentId}
            isPlaying={app.isPlaying}
            likedIds={app.liked}
            onPlay={(i) => app.playIds(ids, i, label)}
            onToggleLike={app.toggleLike}
            onAdd={(t) => app.setAddTrackId(t.id)}
            showCover
          />
        </Section>
        <Section title="Albums">
          <div className="card-grid">
            {artistAlbums.map((a) => (
              <AlbumCard key={a.id} album={a} app={app} />
            ))}
          </div>
        </Section>
        <p className="muted small catalog-foot">Listener numbers are demo data for this prototype.</p>
      </div>
    </div>
  )
}
