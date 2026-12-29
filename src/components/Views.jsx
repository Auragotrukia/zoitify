import { useRef, useState } from 'react'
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
} from '../data/catalog'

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

/* ---------------------------------------------------------------- home */

function GachaCard({ app }) {
  const [pickId, setPickId] = useState(null)
  const pick = pickId ? app.byId[pickId] : null
  const roll = () => {
    let id = tracks[Math.floor(Math.random() * tracks.length)]?.id
    for (let guard = 0; guard < 8 && id === pickId; guard++) {
      id = tracks[Math.floor(Math.random() * tracks.length)]?.id
    }
    setPickId(id)
  }
  return (
    <div className="gacha-card">
      <div className="gacha-left">
        <span className="section-kicker">
          <Icon name="dice" size={14} /> Gacha pick
        </span>
        <h3>{pick ? 'Your roll' : 'Leave it to chance'}</h3>
        <p className="muted small">Roll for a random song from the catalog. No skips, no bad pulls: only surprises.</p>
        <div className="gacha-actions">
          <button className="btn primary" onClick={roll}>
            <Icon name="dice" size={17} /> {pick ? 'Roll again' : 'Roll the gacha'}
          </button>
          {pick && (
            <button className="btn ghost" onClick={() => app.playIds([pick.id], 0, 'Gacha')}>
              <Icon name="play" size={17} /> Play it
            </button>
          )}
        </div>
      </div>
      <div className={`gacha-result ${pick ? 'has' : ''}`}>
        {pick ? (
          <>
            <TrackCover track={pick} size={96} rounded={12} />
            <div className="gacha-meta">
              <strong>{pick.title}</strong>
              <span className="muted small">{artistNameOf(pick)}</span>
            </div>
            <button
              className="play-btn small gacha-play"
              onClick={() => app.playIds([pick.id], 0, 'Gacha')}
              aria-label={`Play ${pick.title}`}
            >
              <Icon name="play" size={18} />
            </button>
          </>
        ) : (
          <div className="gacha-placeholder" aria-hidden="true">
            <Icon name="sparkles" size={40} />
            <span>? ? ?</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function HomeView({ app }) {
  const hour = new Date().getHours()
  const greeting = hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const quick = [...mixes.slice(0, 4), { id: 'liked', title: 'Liked Songs', liked: true }]
  const recent = app.recentTracks.slice(0, 6)
  const sec = app.settings?.homeSections || {}
  const picks = (app.topPicks || []).map((id) => app.byId[id]).filter(Boolean).slice(0, 6)
  const pickIds = picks.map((t) => t.id)

  return (
    <div className="view home">
      <h1 className="greeting">{greeting}</h1>

      <div className="quick-grid">
        {quick.map((m) =>
          m.liked ? (
            <button key={m.id} className="quick-tile" onClick={() => app.go({ name: 'collection', id: 'liked' })}>
              <span className="quick-cover liked-cover">
                <Icon name="heartFilled" size={26} />
              </span>
              <span className="quick-name">Liked Songs</span>
              <span
                className="quick-play"
                role="button"
                aria-label="Play Liked Songs"
                onClick={(e) => {
                  e.stopPropagation()
                  app.playIds(app.liked, 0, 'Liked Songs')
                }}
              >
                <Icon name="play" size={16} />
              </span>
            </button>
          ) : (
            <button key={m.id} className="quick-tile" onClick={() => app.go({ name: 'collection', id: m.id })}>
              <MixCover mix={m} size={64} className="quick-cover" />
              <span className="quick-name">{m.title}</span>
              <span
                className="quick-play"
                role="button"
                aria-label={`Play ${m.title}`}
                onClick={(e) => {
                  e.stopPropagation()
                  app.playIds(m.trackIds, 0, m.title)
                }}
              >
                <Icon name="play" size={16} />
              </span>
            </button>
          ),
        )}
      </div>

      {sec.topPicks !== false && picks.length > 0 && (
        <Section
          title="Top Picks"
          kicker="Picked from what you play and like, and it rotates each day"
          onAction={() => app.go({ name: 'replay' })}
          actionLabel="See Replay"
        >
          <TrackList
            items={picks}
            currentId={app.currentId}
            isPlaying={app.isPlaying}
            likedIds={app.liked}
            onPlay={(i) => app.playIds(pickIds, i, 'Top Picks')}
            onToggleLike={app.toggleLike}
            onAdd={(t) => app.setAddTrackId(t.id)}
            showCover
          />
        </Section>
      )}

      {sec.gacha !== false && (
        <section className="section">
          <GachaCard app={app} />
        </section>
      )}

      {sec.mixes !== false && (
        <Section title="Made for you" kicker="Mixes that fit your mood" onAction={() => app.go({ name: 'library' })}>
          <div className="card-grid">
            {mixes.map((m) => (
              <MixCard key={m.id} mix={m} app={app} />
            ))}
          </div>
        </Section>
      )}

      {sec.recent !== false && recent.length > 0 && (
        <Section title="Recently played" kicker="Pick up where you left off">
          <TrackList
            items={recent}
            currentId={app.currentId}
            isPlaying={app.isPlaying}
            likedIds={app.liked}
            onPlay={(i) => app.playIds(recent.map((t) => t.id), i, 'Recently played')}
            onToggleLike={app.toggleLike}
            onAdd={(t) => app.setAddTrackId(t.id)}
            showCover
          />
        </Section>
      )}

      {sec.newReleases !== false && (
        <Section title="New releases" kicker="Fresh from the catalog" onAction={() => app.go({ name: 'library' })}>
          <div className="card-grid">
            {albums.map((a) => (
              <AlbumCard key={a.id} album={a} app={app} />
            ))}
          </div>
        </Section>
      )}

      {sec.artists !== false && (
        <Section title="Artists" kicker="The people behind the sound">
          <div className="card-grid">
            {artists.map((a) => (
              <ArtistCard key={a.id} artist={a} app={app} />
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- search */

export function SearchView({ app }) {
  const { query, setQuery, results } = app.search
  const q = query.trim()
  const inputRef = useRef(null)
  const [focused, setFocused] = useState(false)

  return (
    <div className="view search">
      <div className={`search-box ${focused ? 'focused' : ''}`}>
        <Icon name="search" size={22} />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Songs, albums, artists or genres"
          aria-label="Search music"
        />
        {query && (
          <button className="icon-btn" onClick={() => { setQuery(''); inputRef.current && inputRef.current.focus() }} aria-label="Clear search">
            <Icon name="close" size={20} />
          </button>
        )}
      </div>

      {!q ? (
        <>
          <Section title="Browse all" kicker="Search by genre or start with a favorite">
            <div className="genre-grid">
              {genres.map((g) => (
                <button
                  key={g.id}
                  className="genre-card"
                  style={{ background: `linear-gradient(135deg, ${g.color}, rgba(0,0,0,0.55))` }}
                  onClick={() => setQuery(g.id)}
                >
                  <span>{g.id}</span>
                  <Icon name="note" size={28} />
                </button>
              ))}
            </div>
          </Section>
          <Section title="All albums" kicker="Four original albums">
            <div className="card-grid">
              {albums.map((a) => (
                <AlbumCard key={a.id} album={a} app={app} />
              ))}
            </div>
          </Section>
        </>
      ) : !results || (!results.tracks.length && !results.albums.length && !results.artists.length) ? (
        <div className="empty-state">
          <div className="panel-empty-art">
            <Icon name="search" size={34} />
          </div>
          <h3>No results for “{q}”</h3>
          <p className="muted">Try a song name, an artist, or a genre like lo-fi or synthwave.</p>
        </div>
      ) : (
        <>
          {results.tracks.length > 0 && (
            <Section title="Songs" kicker={`${results.tracks.length} ${results.tracks.length === 1 ? 'result' : 'results'}`}>
              <TrackList
                items={results.tracks}
                currentId={app.currentId}
                isPlaying={app.isPlaying}
                likedIds={app.liked}
                onPlay={(i) => app.playIds(results.tracks.map((t) => t.id), i, 'Search')}
                onToggleLike={app.toggleLike}
                onAdd={(t) => app.setAddTrackId(t.id)}
                showCover
              />
            </Section>
          )}
          {results.artists.length > 0 && (
            <Section title="Artists">
              <div className="card-grid">
                {results.artists.map((a) => (
                  <ArtistCard key={a.id} artist={a} app={app} />
                ))}
              </div>
            </Section>
          )}
          {results.albums.length > 0 && (
            <Section title="Albums">
              <div className="card-grid">
                {results.albums.map((a) => (
                  <AlbumCard key={a.id} album={a} app={app} />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- library */

export function LibraryView({ app }) {
  const [filter, setFilter] = useState('all')
  const chips = [
    { id: 'all', label: 'All' },
    { id: 'playlists', label: 'Playlists' },
    { id: 'albums', label: 'Albums' },
    { id: 'downloads', label: 'Downloads' },
    { id: 'local', label: 'Local files' },
  ]
  const showPlaylists = filter === 'all' || filter === 'playlists'
  const showAlbums = filter === 'all' || filter === 'albums'
  const showLocal = filter === 'all' || filter === 'local'
  const showDownloads = filter === 'all' || filter === 'downloads'

  return (
    <div className="view library">
      <div className="view-head">
        <div>
          <div className="section-kicker">Your Library</div>
          <h1>Saved in this browser</h1>
        </div>
        <div className="view-head-actions">
          <button className="btn ghost" onClick={() => app.openFilePicker()}>
            <Icon name="upload" size={18} /> Import files
          </button>
          <button className="btn primary" onClick={() => app.createPlaylist()}>
            <Icon name="plus" size={18} /> New playlist
          </button>
        </div>
      </div>

      <div className="chip-row filter-row">
        {chips.map((c) => (
          <button
            key={c.id}
            className={`chip ${filter === c.id ? 'active' : ''}`}
            onClick={() => setFilter(c.id)}
            aria-pressed={filter === c.id}
          >
            {c.label}
          </button>
        ))}
      </div>

      {showPlaylists && (
        <Section title="Playlists" kicker={`${app.liked.length} liked songs · ${app.playlists.length} ${app.playlists.length === 1 ? 'playlist' : 'playlists'}`}>
          <div className="card-grid">
            <div
              className="card"
              role="button"
              tabIndex={0}
              onClick={() => app.go({ name: 'collection', id: 'liked' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  app.go({ name: 'collection', id: 'liked' })
                }
              }}
              aria-label="Open Liked Songs"
            >
              <div className="card-art liked-cover">
                <Icon name="heartFilled" size={64} />
                <button
                  className="card-play"
                  onClick={(e) => {
                    e.stopPropagation()
                    app.playIds(app.liked, 0, 'Liked Songs')
                  }}
                  aria-label="Play Liked Songs"
                >
                  <Icon name="play" size={20} />
                </button>
              </div>
              <div className="card-title">Liked Songs</div>
              <div className="card-sub">Playlist · {app.liked.length} songs</div>
            </div>

            {app.playlists.map((pl) => {
              const first = pl.trackIds.map((id) => app.byId[id]).find(Boolean)
              return (
                <div
                  key={pl.id}
                  className="card"
                  role="button"
                  tabIndex={0}
                  onClick={() => app.go({ name: 'collection', id: pl.id })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      app.go({ name: 'collection', id: pl.id })
                    }
                  }}
                  aria-label={`Open playlist ${pl.name}`}
                >
                  <div className="card-art">
                    {first ? (
                      <TrackCover track={first} size={220} rounded={8} className="card-cover-img" />
                    ) : (
                      <div className="cover-fallback playlist-empty-cover">
                        <Icon name="note" size={40} />
                      </div>
                    )}
                    {pl.trackIds.length > 0 && (
                      <button
                        className="card-play"
                        onClick={(e) => {
                          e.stopPropagation()
                          app.playIds(pl.trackIds, 0, `Playlist · ${pl.name}`)
                        }}
                        aria-label={`Play ${pl.name}`}
                      >
                        <Icon name="play" size={20} />
                      </button>
                    )}
                  </div>
                  <div className="card-title">{pl.name}</div>
                  <div className="card-sub">
                    Playlist · {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              )
            })}

            <button className="card card-new" onClick={() => app.createPlaylist()}>
              <div className="card-art new-playlist-art">
                <Icon name="plus" size={44} />
              </div>
              <div className="card-title">New playlist</div>
              <div className="card-sub">Start a fresh collection</div>
            </button>
          </div>
        </Section>
      )}

      {showDownloads && (
        <Section
          title="Downloads"
          kicker={
            app.downloadedTracks.length
              ? `${app.downloadedTracks.length} ${app.downloadedTracks.length === 1 ? 'track' : 'tracks'} saved for offline play`
              : 'Save tracks to play without a network'
          }
        >
          {app.downloadedTracks.length ? (
            <TrackList
              items={app.downloadedTracks}
              currentId={app.currentId}
              isPlaying={app.isPlaying}
              likedIds={app.liked}
              onPlay={(i) => app.playIds(app.downloadedTracks.map((t) => t.id), i, 'Downloads')}
              onToggleLike={app.toggleLike}
              onAdd={(t) => app.setAddTrackId(t.id)}
              showCover
            />
          ) : (
            <div className="local-banner">
              <div className="local-banner-art">
                <Icon name="download" size={28} />
              </div>
              <div className="local-banner-text">
                <strong>No downloads yet</strong>
                <span>Press the download arrow on any song. It is saved in this browser and plays offline.</span>
              </div>
              <div className="local-banner-actions">
                <button className="btn primary" onClick={() => app.go({ name: 'search' })}>
                  <Icon name="search" size={18} /> Find music
                </button>
              </div>
            </div>
          )}
        </Section>
      )}

      {showLocal && (
        <Section title="Local files" kicker="Play music from this device">
          <div className="local-banner">
            <div className="local-banner-art">
              <Icon name="folder" size={30} />
            </div>
            <div className="local-banner-text">
              <strong>{app.localTracks.length ? `${app.localTracks.length} local ${app.localTracks.length === 1 ? 'track' : 'tracks'} loaded` : 'Bring your own music'}</strong>
              <span>Choose MP3, WAV, OGG, M4A or FLAC files. They play in the same player with queue, crossfade and equalizer.</span>
            </div>
            <div className="local-banner-actions">
              {app.localTracks.length > 0 && (
                <button className="btn ghost" onClick={() => app.go({ name: 'local' })}>
                  Open
                </button>
              )}
              <button className="btn primary" onClick={() => app.openFilePicker()} disabled={app.localBusy}>
                <Icon name="upload" size={18} /> {app.localBusy ? 'Reading files…' : 'Choose files'}
              </button>
            </div>
          </div>
          <p className="muted small local-note">Local files stay in this session only. They are not uploaded anywhere.</p>
        </Section>
      )}

      {showAlbums && (
        <Section title="Albums" kicker="From the Zoitify catalog">
          <div className="card-grid">
            {albums.map((a) => (
              <AlbumCard key={a.id} album={a} app={app} />
            ))}
          </div>
        </Section>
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
