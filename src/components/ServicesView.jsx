import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Icon from './Icons'
import TrackList from './TrackList'
import { isNative, openExternal } from '../lib/http'
import { hasNativePlayback, nativeSearch } from '../lib/nativePlayer'
import { SAMPLE_ADDON, normalizeManifest } from '../lib/addons'
import { qualityBadge } from '../lib/sources'
import {
  createSpotifyPlayer,
  getSpotify,
  getSpotifyLiked,
  getSpotifyPlaylists,
  getSpotifyPlaylistTracks,
  isSpotifyConnected,
  playSpotifyUri,
  subscribeSpotify,
  transferSpotifyPlayback,
} from '../lib/spotify'
import {
  getYtLiked,
  getYtMusic,
  getYtPlaylistTracks,
  getYtPlaylists,
  isYtMusicConnected,
  openInYtMusic,
  resolveYtStream,
  subscribeYtMusic,
} from '../lib/ytmusic'

/* ================================================================ Add-ons */

export function AddonsView({ app }) {
  const addons = app.addons || []
  const all = app.addonTracks || []
  const enabled = addons.filter((a) => a.enabled !== false)
  const playableIds = all.map((t) => t.id)
  const tagged = all.filter((t) => t.quality && qualityBadge(t.quality)).length

  const installSample = () => {
    try {
      const m = normalizeManifest(SAMPLE_ADDON)
      if (app.installAddon) app.installAddon(m)
      if (app.notify) app.notify(`Add-on “${m.name}” installed with ${m.tracks.length} tracks`)
    } catch (e) {
      if (app.notify) app.notify((e && e.message) || 'Could not install the sample add-on')
    }
  }

  return (
    <div className="z-view z-addons-view">
      <header className="z-page-head">
        <div>
          <span className="z-kicker">
            <Icon name="puzzle" size={14} /> Add-ons
          </span>
          <h1>Add-ons</h1>
        </div>
        <div className="z-top-actions">
          <button type="button" className="z-chip active" onClick={() => app.openSettings('addons')}>
            Manage
          </button>
        </div>
      </header>

      <p className="z-addons-lead">
        Extra streams for the same player: lossless, hi-res, Dolby Atmos and other links you add. InnerTubeX is built
        in, always on, and needs no add-on.
      </p>

      <div className="z-addons-stats">
        <span>
          <strong>{enabled.length}</strong>
          <em>{enabled.length === 1 ? 'add-on on' : 'add-ons on'}</em>
        </span>
        <span>
          <strong>{all.length}</strong>
          <em>{all.length === 1 ? 'track' : 'tracks'}</em>
        </span>
        <span>
          <strong>{tagged}</strong>
          <em>quality tagged</em>
        </span>
      </div>

      <div className="z-addons-actions">
        {playableIds.length > 0 && (
          <>
            <button type="button" className="z-auth-btn primary" onClick={() => app.playIds(playableIds, 0, 'Add-ons')}>
              <Icon name="play" size={17} /> Play all
            </button>
            <button type="button" className="z-auth-btn ghost" onClick={() => app.shufflePlay(playableIds, 'Add-ons')}>
              <Icon name="shuffle" size={17} /> Shuffle
            </button>
          </>
        )}
        <button type="button" className="z-auth-btn ghost" onClick={installSample}>
          <Icon name="plus" size={17} /> Add sample add-on
        </button>
        <button type="button" className="z-auth-btn ghost" onClick={() => app.openSettings('addons')}>
          <Icon name="sliders" size={17} /> Install from JSON or link
        </button>
      </div>

      {addons.length === 0 ? (
        <div className="z-ai-empty">
          <Icon name="puzzle" size={20} />
          <div>
            <strong>No add-ons yet</strong>
            <span>Add the sample add-on, or paste your own stream list in Settings → Add-ons.</span>
          </div>
        </div>
      ) : null}

      <div className="z-addons-grid">
        {addons.map((a) => {
          const trackIds = all.filter((t) => t.addonId === a.id).map((t) => t.id)
          const items = trackIds.map((id) => app.byId[id]).filter(Boolean)
          const badges = [...new Set((a.tracks || []).map((t) => t.quality && qualityBadge(t.quality)).filter(Boolean))]
          const off = a.enabled === false
          return (
            <section className={`z-addon-card ${off ? 'off' : ''}`} key={a.id}>
              <div className="z-addon-card-head">
                <span className="z-addon-ic">
                  <Icon name="puzzle" size={20} />
                </span>
                <div className="z-addon-card-text">
                  <strong>{a.name}</strong>
                  <span>
                    v{a.version || '1.0.0'} · {(a.tracks || []).length} {(a.tracks || []).length === 1 ? 'track' : 'tracks'}
                    {a.developer ? ` · by ${a.developer}` : ''}
                    {a.category ? ` · ${a.category}` : ''}
                  </span>
                  {a.description ? <span>{a.description}</span> : null}
                  {(a.capabilities || []).length ? (
                    <span className="z-addon-badges">
                      {(a.capabilities || []).slice(0, 4).map((c) => (
                        <span className="z-qbadge" key={c}>{c}</span>
                      ))}
                    </span>
                  ) : null}
                  {badges.length > 0 && (
                    <span className="z-addon-badges">
                      {badges.map((b) => (
                        <span className="z-qbadge" key={b}>
                          {b}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!off}
                  aria-label={`Enable ${a.name}`}
                  className={`switch ${!off ? 'on' : ''}`}
                  onClick={() => app.toggleAddon(a.id, off)}
                >
                  <span className="switch-dot" />
                </button>
                <button
                  type="button"
                  className="z-icon-btn"
                  onClick={() => app.removeAddon(a.id)}
                  aria-label={`Remove ${a.name}`}
                  title="Remove add-on"
                >
                  <Icon name="trash" size={17} />
                </button>
              </div>
              {items.length > 0 ? (
                <div className="z-list z-glass-list">
                  <TrackList
                    items={items}
                    currentId={app.currentId}
                    isPlaying={app.isPlaying}
                    likedIds={app.liked}
                    onPlay={(i) => app.playIds(trackIds, i, a.name)}
                    onToggleLike={app.toggleLike}
                    onAdd={(t) => app.setAddTrackId(t.id)}
                    showAlbum={false}
                  />
                </div>
              ) : (
                <p className="z-note" style={{ margin: '8px 0 0' }}>
                  This add-on has no tracks that match its filter. Check the stream links in its JSON.
                </p>
              )}
            </section>
          )
        })}
      </div>

      <p className="z-note">
        Lossless, Hi-Res and Dolby Atmos badges come from what the add-on declares for each stream. Zoitify shows the
        label but does not verify it, and playback depends on your phone's audio decoder.
      </p>
    </div>
  )
}

/* ================================================================ shared bits */

function ServiceEmpty({ icon, title, text, actionLabel, onAction }) {
  return (
    <div className="empty-state">
      <div className="panel-empty-art">
        <Icon name={icon} size={36} />
      </div>
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      <button className="btn primary" onClick={onAction}>
        <Icon name="link" size={17} /> {actionLabel}
      </button>
    </div>
  )
}

function ServiceTrack({ track, playing, busy, hint, onPlay, onOpen, openLabel }) {
  return (
    <div className="service-track">
      {track.art ? (
        <img className="st-art" src={track.art} alt="" loading="lazy" />
      ) : (
        <span className="st-art" style={{ display: 'grid', placeItems: 'center' }}>
          <Icon name="note" size={18} />
        </span>
      )}
      <div className="st-info">
        <div className="st-title">{track.title}</div>
        <div className="st-sub">
          {track.artist}
          {track.album ? ` · ${track.album}` : ''}
        </div>
      </div>
      <div className="st-actions">
        <button
          className="play-btn round"
          style={{ width: 36, height: 36 }}
          onClick={() => onPlay(track)}
          disabled={busy}
          aria-label={`Play ${track.title} — ${hint}`}
          title={hint}
        >
          <Icon name={playing ? 'pause' : 'play'} size={16} />
        </button>
        {onOpen && (
          <button
            className="icon-btn"
            onClick={() => onOpen(track)}
            aria-label={`${openLabel} ${track.title}`}
            title={openLabel}
          >
            <Icon name="external" size={17} />
          </button>
        )}
      </div>
    </div>
  )
}

/* ================================================================ Spotify view */

const spRuntime = { player: null, deviceId: '', ready: null, hook: null }

function disconnectSpotifyRuntime() {
  if (spRuntime.player) {
    try {
      spRuntime.player.disconnect()
    } catch (e) {
      /* ignore */
    }
  }
  spRuntime.player = null
  spRuntime.deviceId = ''
  spRuntime.ready = null
}

async function ensureSpotifyPlayer(hook) {
  spRuntime.hook = hook
  if (spRuntime.player && spRuntime.deviceId) return { player: spRuntime.player, deviceId: spRuntime.deviceId }
  if (isNative()) throw new Error('In-app Spotify playback is not supported in the Android app')
  if (hook.product === 'free') throw new Error('Spotify Premium is needed for in-app playback')
  if (spRuntime.player) {
    try {
      spRuntime.player.disconnect()
    } catch (e) {
      /* ignore */
    }
    spRuntime.player = null
  }
  const ready = new Promise((resolve, reject) => {
    spRuntime.ready = { resolve, reject }
  })
  const player = await createSpotifyPlayer({
    onReady: async (id) => {
      spRuntime.deviceId = id
      if (spRuntime.ready) {
        spRuntime.ready.resolve(id)
        spRuntime.ready = null
      }
      if (spRuntime.hook) spRuntime.hook.onDevice(id)
      try {
        await transferSpotifyPlayback(id, false)
      } catch (e) {
        /* ignore */
      }
    },
    onNotReady: () => {
      spRuntime.deviceId = ''
      if (spRuntime.hook) spRuntime.hook.onDevice('')
    },
    onState: (state) => {
      if (spRuntime.hook) spRuntime.hook.onState(state)
    },
    onError: (msg) => {
      const message = msg || 'Spotify playback is not available here'
      if (spRuntime.ready) {
        spRuntime.ready.reject(new Error(message))
        spRuntime.ready = null
      }
      if (spRuntime.hook) spRuntime.hook.onPlayerError(message)
    },
  })
  spRuntime.player = player
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Spotify player did not become ready')), 14000),
  )
  const deviceId = await Promise.race([ready, timeout])
  return { player, deviceId }
}

export function SpotifyView({ app }) {
  const sp = useSyncExternalStore(subscribeSpotify, getSpotify)
  const connected = isSpotifyConnected()
  const [liked, setLiked] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [section, setSection] = useState({ type: 'liked' })
  const [tracks, setTracks] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [playerError, setPlayerError] = useState('')
  const [pb, setPb] = useState(null)
  const [activeUri, setActiveUri] = useState('')
  const [busyUri, setBusyUri] = useState('')
  const [deviceId, setDeviceId] = useState(spRuntime.deviceId)
  const player = spRuntime.player

  const loadAll = useCallback(async () => {
    if (!connected) return
    setError('')
    setLoading(true)
    try {
      const [l, p] = await Promise.all([getSpotifyLiked(), getSpotifyPlaylists()])
      setLiked(l)
      setPlaylists(p)
    } catch (e) {
      setError((e && e.message) || 'Could not load your Spotify library')
    } finally {
      setLoading(false)
    }
  }, [connected])

  useEffect(() => {
    if (connected) loadAll()
  }, [connected, loadAll])

  useEffect(() => {
    if (!connected || section.type !== 'playlist') return undefined
    let cancelled = false
    setLoading(true)
    setError('')
    getSpotifyPlaylistTracks(section.id)
      .then((list) => {
        if (!cancelled) setTracks(list)
      })
      .catch((e) => {
        if (!cancelled) setError((e && e.message) || 'Could not load this playlist')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [connected, section])

  useEffect(
    () => () => {
      spRuntime.hook = null
    },
    [],
  )

  if (!connected) {
    return (
      <div className="view collection">
        <div className="view-body">
          <ServiceEmpty
            icon="note"
            title="Spotify is not connected"
            text="Log in with your Spotify account in Settings → Connect. Zoitify then loads your liked songs and playlists."
            actionLabel="Open Connect settings"
            onAction={() => app.openSettings('connect')}
          />
        </div>
      </div>
    )
  }

  const handlePlayerError = (message) => setPlayerError(message)

  const playTrack = async (track) => {
    setPlayerError('')
    if (activeUri === track.uri && player) {
      try {
        await player.togglePlay()
      } catch (e) {
        /* ignore */
      }
      return
    }
    setBusyUri(track.uri)
    try {
      if (app.stopMain) app.stopMain()
      const { player: p, deviceId: id } = await ensureSpotifyPlayer({
        product: sp.profile && sp.profile.product,
        onDevice: (d) => setDeviceId(d),
        onState: (state) => {
          if (!state) {
            setPb(null)
            return
          }
          const t = state.track_window && state.track_window.current_track
          setPb({
            paused: !!state.paused,
            track: t
              ? {
                  title: t.name,
                  artist: (t.artists || []).map((a) => a.name).join(', '),
                  art: (t.album && t.album.images && t.album.images[0] && t.album.images[0].url) || '',
                }
              : null,
            position: state.position || 0,
            duration: state.duration || 0,
          })
        },
        onPlayerError: handlePlayerError,
      })
      const r = await playSpotifyUri(id, track.uri)
      if (!r.ok) throw new Error(r.error || 'Spotify did not start playback')
      setActiveUri(track.uri)
      try {
        await p.setVolume(1)
      } catch (e) {
        /* optional */
      }
    } catch (e) {
      const message = (e && e.message) || 'Spotify playback is not available here'
      setPlayerError(message)
      openExternal(track.uri.replace(/^spotify:/, 'https://open.spotify.com/'))
      app.notify('Opening this track in Spotify')
    } finally {
      setBusyUri('')
    }
  }

  const openTrack = (track) => {
    openExternal(track.uri.replace(/^spotify:/, 'https://open.spotify.com/'))
  }

  const items = section.type === 'liked' ? liked : tracks
  const sectionTitle = section.type === 'liked' ? 'Liked Songs' : section.title || 'Playlist'

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="section-kicker">Spotify account</div>
          <h1>{sp.profile ? sp.profile.name : 'Your Spotify'}</h1>
        </div>
        <div className="view-head-actions">
          <button className="btn ghost" onClick={loadAll} disabled={loading}>
            <Icon name="repeat" size={17} /> Refresh
          </button>
        </div>
      </div>

      <div className="service-banner">
        {sp.profile && sp.profile.image ? (
          <img className="service-avatar" src={sp.profile.image} alt="" />
        ) : (
          <span className="service-avatar">
            <Icon name="note" size={20} />
          </span>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>{sp.profile ? sp.profile.name : 'Spotify user'}</strong>
          <div className="muted small">
            {sp.profile && sp.profile.product
              ? sp.profile.product === 'premium'
                ? 'Spotify Premium · in-app playback via Spotify'
                : 'Spotify Free · tracks open in the Spotify app'
              : 'Logged in'}
          </div>
        </div>
        <button className="btn ghost small" onClick={() => app.openSettings('connect')}>
          Manage
        </button>
      </div>

      {playerError && (
        <p className="warn-box" style={{ marginBottom: 14 }}>
          {playerError}. Tracks open in the Spotify app and play through your account instead.
          {playerError && /in-app/i.test(playerError) ? '' : ''}
        </p>
      )}
      {error && (
        <p className="warn-box" style={{ marginBottom: 14 }}>
          {error}
        </p>
      )}

      {pb && (
        <div className="service-banner" style={{ position: 'sticky', top: 6, zIndex: 6 }}>
          {pb.track && pb.track.art ? (
            <img className="st-art" src={pb.track.art} alt="" />
          ) : (
            <span className="service-avatar">
              <Icon name="note" size={18} />
            </span>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>{pb.track ? pb.track.title : 'Spotify'}</strong>
            <div className="muted small">{pb.track ? pb.track.artist : ''}</div>
          </div>
          {deviceId && (
            <>
              <button
                className="icon-btn"
                onClick={() => spRuntime.player && spRuntime.player.previousTrack()}
                aria-label="Previous Spotify track"
              >
                <Icon name="prev" size={20} />
              </button>
              <button
                className="play-btn round"
                style={{ width: 40, height: 40 }}
                onClick={() => spRuntime.player && spRuntime.player.togglePlay()}
                aria-label={pb.paused ? 'Resume Spotify' : 'Pause Spotify'}
              >
                <Icon name={pb.paused ? 'play' : 'pause'} size={18} />
              </button>
              <button
                className="icon-btn"
                onClick={() => spRuntime.player && spRuntime.player.nextTrack()}
                aria-label="Next Spotify track"
              >
                <Icon name="next" size={20} />
              </button>
            </>
          )}
        </div>
      )}

      <div className="chip-row filter-row">
        <button
          className={`chip ${section.type === 'liked' ? 'active' : ''}`}
          onClick={() => setSection({ type: 'liked' })}
        >
          Liked Songs ({liked.length})
        </button>
        {playlists.map((p) => (
          <button
            key={p.id}
            className={`chip ${section.type === 'playlist' && section.id === p.id ? 'active' : ''}`}
            onClick={() => setSection({ type: 'playlist', id: p.id, title: p.title })}
          >
            {p.title}
          </button>
        ))}
      </div>

      <div className="view-body">
        <div className="section-head">
          <div>
            <div className="section-kicker">Spotify</div>
            <h2>{sectionTitle}</h2>
          </div>
          {loading && <span className="muted small">Loading…</span>}
        </div>
        {items.length ? (
          <div>
            {items.map((t) => (
              <ServiceTrack
                key={t.id + t.uri}
                track={t}
                playing={!!(pb && !pb.paused && activeUri === t.uri)}
                busy={busyUri === t.uri}
                hint="Play with Spotify"
                onPlay={playTrack}
                onOpen={openTrack}
                openLabel="Open in Spotify:"
              />
            ))}
          </div>
        ) : (
          !loading && (
            <p className="muted">
              {section.type === 'liked' ? 'No liked songs found on this Spotify account.' : 'This playlist has no playable tracks.'}
            </p>
          )
        )}
        <p className="muted small" style={{ marginTop: 16 }}>
          In-app playback uses Spotify’s Web Playback SDK (Premium, and a browser with DRM). In the Android app, or when
          the SDK is not available, the track opens in Spotify and plays through your account.
        </p>
      </div>
    </div>
  )
}

/* ================================================================ YouTube Music view */

export function YtMusicView({ app }) {
  const yt = useSyncExternalStore(subscribeYtMusic, getYtMusic)
  const connected = isYtMusicConnected()
  const [liked, setLiked] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [section, setSection] = useState({ type: 'liked' })
  const [tracks, setTracks] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(null)
  const [busyId, setBusyId] = useState('')
  const [ytQuery, setYtQuery] = useState('')
  const [searchResults, setSearchResults] = useState(null)
  const [searchBusy, setSearchBusy] = useState(false)
  const [searchError, setSearchError] = useState('')
  const audioRef = useRef(null)

  const runYtSearch = async (e) => {
    if (e) e.preventDefault()
    const q = ytQuery.trim()
    if (!q) return
    setSearchBusy(true)
    setSearchError('')
    try {
      const res = await nativeSearch(q, 20)
      setSearchResults(
        res.map((r) => ({
          videoId: r.videoId,
          title: r.title,
          artist: r.artists || 'YouTube Music',
          album: r.album || '',
          duration: r.duration || 0,
          art: r.thumbnail || '',
        })),
      )
    } catch (err) {
      setSearchError((err && err.message) || 'Search failed')
      setSearchResults([])
    } finally {
      setSearchBusy(false)
    }
  }

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.pause()
      } catch (e) {
        /* ignore */
      }
      audioRef.current = null
    }
    setNow(null)
  }, [])

  useEffect(() => stopAudio, [stopAudio])

  const loadAll = useCallback(async () => {
    if (!connected) return
    setError('')
    setLoading(true)
    const errors = []
    try {
      setLiked(await getYtLiked(yt.cookie))
    } catch (e) {
      errors.push((e && e.message) || 'Could not load liked songs')
    }
    try {
      setPlaylists(await getYtPlaylists(yt.cookie))
    } catch (e) {
      errors.push((e && e.message) || 'Could not load playlists')
    }
    if (errors.length) setError(errors[0])
    setLoading(false)
  }, [connected, yt.cookie])

  useEffect(() => {
    if (connected) loadAll()
  }, [connected, loadAll])

  useEffect(() => {
    if (!connected || section.type !== 'playlist') return undefined
    let cancelled = false
    setLoading(true)
    setError('')
    getYtPlaylistTracks(yt.cookie, section.id)
      .then((list) => {
        if (!cancelled) setTracks(list)
      })
      .catch((e) => {
        if (!cancelled) setError((e && e.message) || 'Could not load this playlist')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [connected, section, yt.cookie])

  if (!connected) {
    return (
      <div className="view collection">
        <div className="view-body">
          <ServiceEmpty
            icon="youtube"
            title="YouTube Music is not connected"
            text="Log in with your YouTube Music cookie in Settings → Connect. Zoitify then loads your liked songs and playlists."
            actionLabel="Open Connect settings"
            onAction={() => app.openSettings('connect')}
          />
        </div>
      </div>
    )
  }

  const playTrack = async (track) => {
    setError('')
    if (now && now.track.videoId === track.videoId && audioRef.current) {
      const audio = audioRef.current
      if (audio.paused) {
        try {
          await audio.play()
          setNow({ track, paused: false })
        } catch (e) {
          /* ignore */
        }
      } else {
        audio.pause()
        setNow({ track, paused: true })
      }
      return
    }
    setBusyId(track.videoId)
    try {
      if (app.stopMain) app.stopMain()
      stopAudio()
      const url = await resolveYtStream(yt.cookie, track.videoId)
      if (!url) {
        openInYtMusic(track.videoId)
        app.notify('Opening this track in YouTube Music')
        return
      }
      const audio = new Audio(url)
      audio.preload = 'auto'
      audioRef.current = audio
      audio.addEventListener('ended', () => {
        if (audioRef.current === audio) {
          audioRef.current = null
          setNow(null)
        }
      })
      audio.addEventListener('error', () => {
        if (audioRef.current === audio) {
          audioRef.current = null
          setNow(null)
          openInYtMusic(track.videoId)
          app.notify('YouTube did not allow in-app playback. Opening it in YouTube Music.')
        }
      })
      await audio.play()
      setNow({ track, paused: false })
    } catch (e) {
      openInYtMusic(track.videoId)
      app.notify('Opening this track in YouTube Music')
    } finally {
      setBusyId('')
    }
  }

  const items = section.type === 'liked' ? liked : tracks
  const sectionTitle = section.type === 'liked' ? 'Liked songs' : section.title || 'Playlist'

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <div className="section-kicker">YouTube Music token</div>
          <h1>{yt.name || 'Your YouTube Music'}</h1>
        </div>
        <div className="view-head-actions">
          <button className="btn ghost" onClick={loadAll} disabled={loading}>
            <Icon name="repeat" size={17} /> Refresh
          </button>
        </div>
      </div>

      <div className="service-banner">
        {yt.avatar ? (
          <img className="service-avatar" src={yt.avatar} alt="" />
        ) : (
          <span className="service-avatar">
            <Icon name="youtube" size={20} />
          </span>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>{yt.name || 'YouTube Music user'}</strong>
          <div className="muted small">Connected with a cookie token</div>
        </div>
        <button className="btn ghost small" onClick={() => app.openSettings('connect')}>
          Manage
        </button>
      </div>

      {error && (
        <p className="warn-box" style={{ marginBottom: 14 }}>
          {error}
        </p>
      )}

      {now && (
        <div className="service-banner" style={{ position: 'sticky', top: 6, zIndex: 6 }}>
          <span className="service-avatar">
            <Icon name="youtube" size={20} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>{now.track.title}</strong>
            <div className="muted small">{now.track.artist}</div>
          </div>
          <button
            className="icon-btn"
            onClick={() => audioRef.current && audioRef.current.currentTime > 3 && (audioRef.current.currentTime = 0)}
            aria-label="Restart track"
          >
            <Icon name="prev" size={20} />
          </button>
          <button
            className="play-btn round"
            style={{ width: 40, height: 40 }}
            onClick={() => {
              if (!audioRef.current) return
              if (audioRef.current.paused) {
                audioRef.current.play().then(() => setNow({ track: now.track, paused: false })).catch(() => {})
              } else {
                audioRef.current.pause()
                setNow({ track: now.track, paused: true })
              }
            }}
            aria-label={now.paused ? 'Resume' : 'Pause'}
          >
            <Icon name={now.paused ? 'play' : 'pause'} size={18} />
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              stopAudio()
              if (now.track) openInYtMusic(now.track.videoId)
            }}
            aria-label="Close player"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
      )}

      {hasNativePlayback() ? (
        <form className="yt-search-row" onSubmit={runYtSearch} role="search">
          <input
            className="search-input"
            type="search"
            placeholder="Search YouTube Music with InnerTubeX…"
            value={ytQuery}
            onChange={(e) => setYtQuery(e.target.value)}
            aria-label="Search YouTube Music"
          />
          <button className="btn primary" type="submit" disabled={searchBusy || !ytQuery.trim()}>
            {searchBusy ? 'Searching…' : 'Search'}
          </button>
          {searchResults !== null && (
            <button className="btn ghost" type="button" onClick={() => { setSearchResults(null); setSearchError('') }}>
              Clear
            </button>
          )}
        </form>
      ) : null}
      {searchError && (
        <p className="warn-box" style={{ marginBottom: 14 }}>
          {searchError}
        </p>
      )}

      {searchResults !== null ? (
        <div className="view-body">
          <div className="section-head">
            <div>
              <div className="section-kicker">InnerTubeX search</div>
              <h2>Results for “{ytQuery.trim()}”</h2>
            </div>
            {searchBusy && <span className="muted small">Searching…</span>}
          </div>
          {searchResults.length ? (
            <div>
              {searchResults.map((t, i) => (
                <ServiceTrack
                  key={`${t.videoId}-${i}`}
                  track={t}
                  playing={!!(now && now.track.videoId === t.videoId && !now.paused)}
                  busy={busyId === t.videoId}
                  hint="Play with InnerTubeX"
                  onPlay={playTrack}
                  onOpen={(tr) => openInYtMusic(tr.videoId)}
                  openLabel="Open in YouTube Music:"
                />
              ))}
            </div>
          ) : (
            <p className="muted">No songs found for that search.</p>
          )}
        </div>
      ) : (
      <>
      <div className="chip-row filter-row">
        <button
          className={`chip ${section.type === 'liked' ? 'active' : ''}`}
          onClick={() => setSection({ type: 'liked' })}
        >
          Liked songs ({liked.length})
        </button>
        {playlists.map((p) => (
          <button
            key={p.id}
            className={`chip ${section.type === 'playlist' && section.id === p.id ? 'active' : ''}`}
            onClick={() => setSection({ type: 'playlist', id: p.id, title: p.title })}
          >
            {p.title}
          </button>
        ))}
      </div>

      <div className="view-body">
        <div className="section-head">
          <div>
            <div className="section-kicker">YouTube Music</div>
            <h2>{sectionTitle}</h2>
          </div>
          {loading && <span className="muted small">Loading…</span>}
        </div>
        {items.length ? (
          <div>
            {items.map((t) => (
              <ServiceTrack
                key={t.videoId}
                track={t}
                playing={!!(now && now.track.videoId === t.videoId && !now.paused)}
                busy={busyId === t.videoId}
                hint="Play with YouTube Music"
                onPlay={playTrack}
                onOpen={(tr) => openInYtMusic(tr.videoId)}
                openLabel="Open in YouTube Music:"
              />
            ))}
          </div>
        ) : (
          !loading && (
            <p className="muted">
              {section.type === 'liked'
                ? 'No liked songs found. Like songs in YouTube Music and press Refresh.'
                : 'This playlist has no tracks.'}
            </p>
          )
        )}
        <p className="muted small" style={{ marginTop: 16 }}>
          YouTube Music has no official API for third-party players. Zoitify tries a direct stream when you press play;
          if YouTube does not allow it, the track opens in the YouTube Music app with your account.
        </p>
      </div>
      </>
      )}
    </div>
  )
}
