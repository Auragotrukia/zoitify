import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  tracks,
  albums,
  artists,
  trackById,
  albumOf,
  artistNameOf,
} from './data/catalog'
import { AudioEngine, EQ_PRESETS } from './lib/audio'
import { topPicks as computeTopPicks, listenThreshold } from './lib/listens'
import * as scrobble from './lib/scrobble'
import { bridgeStatus, pushPresence, clearPresence } from './lib/presence'
import {
  downloadTrack,
  removeDownload,
  isDownloaded,
  resolveSrc,
  clearDownloads as clearOfflineCache,
} from './lib/offline'
import { UiContext } from './lib/uiContext'
import { resolvePlayable } from './lib/sources'
import { fetchLyrics } from './lib/lyrics'
import { hasNativePlayback, nativeSearch, nativeAbiInfo } from './lib/nativePlayer'
import { loadAddons, saveAddons, enabledAddonTracks, installAddon as addAddonTo } from './lib/addons'
import {
  connectDiscordRpc,
  disconnectDiscordRpc,
  setDiscordActivity,
  clearDiscordActivity,
  buildDiscordActivity,
} from './lib/discordRpc'
import { bindLockScreen, updateLockMetadata, updateLockPlayback, updateLockPosition } from './lib/mediaSession'
import {
  handleSpotifyCallback,
  parseSpotifyCallback,
  getSpotify,
  subscribeSpotify,
  isSpotifyConnected,
  sendListenToSpotify,
  getSpotifyCurrentlyPlaying,
} from './lib/spotify'
import { fetchRealChart, searchRealSongs } from './lib/realSongs'
import { getUserIdentity } from './lib/identity'
import { activePreset, buildCustomActivity } from './lib/rpcCustom'
import { isNative } from './lib/http'
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import Icon from './components/Icons'
import PlayerBar from './components/PlayerBar'
import FullPlayer from './components/FullPlayer'
import SettingsSheet from './components/SettingsSheet'
import Welcome from './components/Welcome'
import AddToPlaylistModal from './components/AddToPlaylistModal'
import { AddonsView, SpotifyView, YtMusicView } from './components/ServicesView'
import { ReplayView, HistoryView } from './components/Insights'
import {
  HomeView,
  SearchView,
  LibraryView,
  LocalView,
  CollectionView,
  AlbumView,
  ArtistView,
} from './components/Views'

const STORAGE_KEY = 'zoitify:v1'
const LEGACY_STORAGE_KEY = 'nocturne:v1'
const INTEGRATIONS_KEY = 'zoitify:integrations:v1'

const STARTER_PLAYLIST = {
  id: 'pl-starter',
  name: 'Late Night Coding',
  trackIds: ['glass-hours-02', 'paper-lanterns-01', 'glass-hours-01', 'paper-lanterns-03'],
}

const DEFAULT_HOME_SECTIONS = {
  topPicks: true,
  gacha: true,
  mixes: true,
  recent: true,
  newReleases: true,
  artists: true,
}

const freshIntegrations = () => ({
  lastfm: { apiKey: '', secret: '', sessionKey: '', username: '', pendingToken: '' },
  listenbrainz: { token: '', username: '' },
  presence: {
    enabled: false,
    mode: 'bridge',
    clientId: '',
    bridgeUrl: 'http://127.0.0.1:8765',
    showQuality: false,
  },
  discord: { token: '', username: '', globalName: '', userId: '', avatar: '' },
  rpc: null,
})

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY)
    return raw ? JSON.parse(raw) || {} : {}
  } catch (e) {
    return {}
  }
}

function loadIntegrations() {
  const base = freshIntegrations()
  try {
    const raw = localStorage.getItem(INTEGRATIONS_KEY)
    const saved = raw ? JSON.parse(raw) || {} : {}
    return {
      lastfm: { ...base.lastfm, ...(saved.lastfm || {}) },
      listenbrainz: { ...base.listenbrainz, ...(saved.listenbrainz || {}) },
      presence: { ...base.presence, ...(saved.presence || {}) },
      discord: { ...base.discord, ...(saved.discord || {}) },
      rpc: saved.rpc || null,
    }
  } catch (e) {
    return base
  }
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2500)
}

const sameView = (a, b) => a && b && a.name === b.name && (a.id || null) === (b.id || null)

export default function App() {
  const savedRef = useRef(null)
  if (savedRef.current === null) savedRef.current = loadSaved()
  const saved = savedRef.current

  const engineRef = useRef(null)
  if (!engineRef.current) engineRef.current = new AudioEngine()

  /* ------------------------------------------------------------ state */
  const [view, setView] = useState({ name: 'home' })
  const [liked, setLiked] = useState(() =>
    Array.isArray(saved.liked) ? saved.liked : ['static-bloom-01', 'paper-lanterns-02'],
  )
  const [playlists, setPlaylists] = useState(() =>
    Array.isArray(saved.playlists) ? saved.playlists : [STARTER_PLAYLIST],
  )
  const [recents, setRecents] = useState(() => (Array.isArray(saved.recents) ? saved.recents : []))
  const [history, setHistory] = useState(() => (Array.isArray(saved.history) ? saved.history : []))
  const [downloads, setDownloads] = useState(() => (Array.isArray(saved.downloaded) ? saved.downloaded : []))
  const [integrations, setIntegrations] = useState(loadIntegrations)
  const [presenceState, setPresenceState] = useState({ online: false, discord: false })
  const [addons, setAddons] = useState(loadAddons)
  const [ytTracks, setYtTracks] = useState({})
  const [ytHome, setYtHome] = useState([])
  const [lyricsMap, setLyricsMap] = useState({})
  const [lyricsLoadingId, setLyricsLoadingId] = useState(null)
  const [homeLoading, setHomeLoading] = useState(true)
  const [realSongsError, setRealSongsError] = useState('')
  const [nativeAbi, setNativeAbi] = useState('web')
  const [settingsTab, setSettingsTab] = useState('sound')
  const [localTracks, setLocalTracks] = useState([])
  const [localBusy, setLocalBusy] = useState(false)
  const [settings, setSettings] = useState(() => {
    const s = saved.settings || {}
    return {
      crossfade: 4,
      speed: 1,
      eqPreset: 'Flat',
      eq: EQ_PRESETS.Flat.slice(),
      automix: false,
      bassBoost: 0,
      reverb: 0,
      balance: 0,
      pitchLock: true,
      playerLayout: 'stack',
      blur: 'full',
      wordLyrics: true,
      lyricOffset: 0,
      theme: 'midnight',
      onboarded: false,
      profileImage: '',
      artSize: 'large',
      playerBg: 'artwork',
      gapless: false,
      ...s,
      homeSections: { ...DEFAULT_HOME_SECTIONS, ...(s.homeSections || {}) },
    }
  })
  const [volume, setVolume] = useState(() => (typeof saved.volume === 'number' ? saved.volume : 0.8))
  const [muted, setMuted] = useState(false)
  const [queue, setQueue] = useState({ ids: [], index: 0 })
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [shuffle, setShuffle] = useState(() => !!saved.shuffle)
  const [repeat, setRepeat] = useState(() =>
    saved.repeat === 'all' || saved.repeat === 'one' ? saved.repeat : 'off',
  )
  const [panel, setPanel] = useState('now')
  const [showSettings, setShowSettings] = useState(false)
  const [fullPlayer, setFullPlayer] = useState(false)
  const [fpTab, setFpTab] = useState('lyrics')
  const [addTrackId, setAddTrackId] = useState(null)
  const [toast, setToast] = useState(null)
  const [sleepAt, setSleepAt] = useState(null)
  const [sleepRemaining, setSleepRemaining] = useState(null)
  const [query, setQuery] = useState('')
  const [fromLabel, setFromLabel] = useState('Zoitify')
  const [spotifyAd, setSpotifyAd] = useState(null)
  const [adDismissed, setAdDismissed] = useState(false)

  const spotifySnap = useSyncExternalStore(subscribeSpotify, getSpotify)
  const identity = useMemo(
    () => getUserIdentity({ settings, integrations, spotify: spotifySnap }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.profileName, integrations.discord, spotifySnap.profile, spotifySnap.clientId],
  )

  const toastTimerRef = useRef(null)
  const toastIdRef = useRef(0)
  const fadingRef = useRef(false)
  const shuffleHistoryRef = useRef([])
  const viewHistoryRef = useRef([])
  const mainRef = useRef(null)
  const fileInputRef = useRef(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const listenRef = useRef({ trackId: null, done: true })
  const presencePrevRef = useRef(false)
  const timeRef = useRef(0)
  timeRef.current = currentTime
  const actionsRef = useRef({})
  const showSettingsRef = useRef(false)
  showSettingsRef.current = showSettings
  const fullPlayerRef = useRef(false)
  fullPlayerRef.current = fullPlayer
  const goBackRef = useRef(() => {})
  const durRef = useRef(0)
  durRef.current = duration
  const downloadsCheckedRef = useRef(false)

  const notify = useCallback((msg) => {
    toastIdRef.current += 1
    setToast({ msg, id: toastIdRef.current })
    clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 2600)
  }, [])

  /* ------------------------------------------------------------ derived data */
  const addonTracks = useMemo(() => enabledAddonTracks(addons), [addons])

  const byId = useMemo(() => {
    const m = { ...trackById }
    addonTracks.forEach((t) => {
      m[t.id] = t
    })
    localTracks.forEach((t) => {
      m[t.id] = t
    })
    Object.values(ytTracks).forEach((t) => {
      m[t.id] = t
    })
    Object.keys(lyricsMap).forEach((id) => {
      if (m[id]) m[id] = { ...m[id], lyrics: lyricsMap[id] }
    })
    return m
  }, [localTracks, addonTracks, ytTracks, lyricsMap])

  const allTracks = useMemo(() => [...tracks, ...addonTracks, ...localTracks], [addonTracks, localTracks])
  const currentId = queue.ids[queue.index] || null
  const currentTrack = currentId ? byId[currentId] || null : null
  const recentTracks = useMemo(
    () => recents.map((id) => byId[id]).filter((t) => t && !t.isLocal),
    [recents, byId],
  )
  const topPicks = useMemo(() => computeTopPicks(history, liked, byId), [history, liked, byId])

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const has = (values) => values.some((v) => v && String(v).toLowerCase().includes(q))
    const matchedTracks = allTracks.filter((t) => {
      const album = albumOf(t)
      const artist = t.artistId ? artists.find((a) => a.id === t.artistId) : null
      return has([t.title, t.artist, artist && artist.name, album && album.title, album && album.genre])
    })
    const matchedAlbums = albums.filter((a) => {
      const artist = artists.find((x) => x.id === a.artistId)
      return has([a.title, artist && artist.name, a.genre, a.year])
    })
    const matchedArtists = artists.filter((a) => has([a.name, a.bio]))
    return { tracks: matchedTracks, albums: matchedAlbums, artists: matchedArtists }
  }, [query, allTracks])

  /* ------------------------------------------------------------ refs for engine callbacks */
  const stateRef = useRef({})
  stateRef.current = { queue, shuffle, repeat, settings, isPlaying, currentTrack, duration }

  /* ------------------------------------------------------------ audio side effects */
  useEffect(() => {
    engineRef.current.setVolume(muted ? 0 : volume)
  }, [volume, muted])

  useEffect(() => {
    engineRef.current.setRate(settings.speed)
  }, [settings.speed])

  useEffect(() => {
    engineRef.current.setPreservesPitch(settings.pitchLock !== false)
  }, [settings.pitchLock])

  useEffect(() => {
    engineRef.current.setEq(settings.eq)
  }, [settings.eq])

  useEffect(() => {
    engineRef.current.setBassBoost(settings.bassBoost || 0)
  }, [settings.bassBoost])

  useEffect(() => {
    engineRef.current.setReverb(settings.reverb || 0)
  }, [settings.reverb])

  useEffect(() => {
    engineRef.current.setBalance(settings.balance || 0)
  }, [settings.balance])

  /* ------------------------------------------------------------ persistence */
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          liked,
          playlists,
          recents: recents.slice(0, 12),
          settings,
          volume,
          shuffle,
          repeat,
          history: history.slice(0, 600),
          downloaded: downloads,
        }),
      )
    } catch (e) {
      /* storage can be full or blocked: playback still works */
    }
  }, [liked, playlists, recents, settings, volume, shuffle, repeat, history, downloads])

  useEffect(() => {
    try {
      localStorage.setItem(INTEGRATIONS_KEY, JSON.stringify(integrations))
    } catch (e) {
      /* ignore */
    }
  }, [integrations])

  useEffect(() => {
    saveAddons(addons)
  }, [addons])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'midnight')
  }, [settings.theme])

  // Optional accent colour override (works with every theme).
  useEffect(() => {
    const root = document.documentElement
    if (settings.accent) {
      root.style.setProperty('--accent', settings.accent)
      root.style.setProperty('--accent-ink', '#0a0a0c')
    } else {
      root.style.removeProperty('--accent')
      root.style.removeProperty('--accent-ink')
    }
  }, [settings.accent])

  // Dynamic Artwork theme: the background follows the current album colour.
  useEffect(() => {
    if (settings.theme !== 'dynamic') return
    const root = document.documentElement
    const album = currentTrack ? albumOf(currentTrack) : null
    root.style.setProperty('--dyn-a', (album && album.color) || '#7c5cff')
    root.style.setProperty('--dyn-b', '#0b0b12')
  }, [settings.theme, currentId, currentTrack])

  // Spotify login redirect on the web: ?code=...&state=... lands back on this page.
  useEffect(() => {
    const url = window.location.href
    if (!parseSpotifyCallback(url)) return
    handleSpotifyCallback(url)
      .then((profile) => notify(profile ? `Logged in to Spotify as ${profile.name}` : 'Spotify login complete'))
      .catch((e) => notify((e && e.message) || 'Spotify login failed'))
      .finally(() => {
        try {
          window.history.replaceState({}, '', window.location.pathname)
        } catch (e) {
          /* ignore */
        }
      })
  }, [notify])

  /* ------------------------------------------------------------ scrobble queue */
  useEffect(() => {
    scrobble.configure(integrations)
    scrobble.flush()
    const onOnline = () => scrobble.flush()
    window.addEventListener('online', onOnline)
    const id = setInterval(() => scrobble.flush(), 25000)
    return () => {
      window.removeEventListener('online', onOnline)
      clearInterval(id)
    }
  }, [integrations])

  useEffect(() => {
    if (isPlaying && currentTrack && !currentTrack.isLocal) {
      scrobble.nowPlaying({
        title: currentTrack.title,
        artist: artistNameOf(currentTrack),
        album: (albumOf(currentTrack) || {}).title || '',
        duration: duration || currentTrack.duration || 0,
      })
    }
  }, [currentId, isPlaying, integrations, currentTrack, duration])

  /* ------------------------------------------------------------ Discord Rich Presence */
  useEffect(() => {
    const cfg = integrations.presence
    if (cfg.mode === 'token') return undefined
    const prev = presencePrevRef.current
    presencePrevRef.current = !!(cfg.enabled && cfg.clientId)
    if (!cfg.enabled || !cfg.clientId) {
      if (prev) {
        clearPresence(cfg.bridgeUrl, cfg.clientId).then((r) => {
          setPresenceState({ online: !r.offline, discord: !!r.discord, error: r.error })
        })
      }
      return undefined
    }
    let cancelled = false
    const run = () => {
      if (!currentTrack) {
        clearPresence(cfg.bridgeUrl, cfg.clientId).catch(() => {})
        return
      }
      const album = albumOf(currentTrack)
      const dur = durRef.current || currentTrack.duration || 0
      const cur = Math.min(timeRef.current, dur)
      let coverUrl = ''
      try {
        coverUrl = new URL(album && album.cover ? album.cover : '/icon.svg', window.location.origin).href
      } catch (e) {
        coverUrl = ''
      }
      const stateParts = [artistNameOf(currentTrack)]
      if (album) stateParts.push(album.title)
      if (cfg.showQuality) stateParts.push(currentTrack.isLocal ? 'Local file' : 'MP3 128 kbps')
      const activity = {
        details: currentTrack.title,
        state: stateParts.join(' · '),
        assets: { large_image: coverUrl, large_text: album ? album.title : 'Zoitify' },
      }
      if (isPlaying && dur > 0) {
        activity.timestamps = {
          start: Date.now() - cur * 1000,
          end: Date.now() + (dur - cur) * 1000,
        }
      }
      pushPresence(cfg.bridgeUrl, cfg.clientId, activity).then((r) => {
        if (cancelled) return
        setPresenceState({ online: !r.offline, discord: !!r.ok, error: r.error })
      })
    }
    const timer = setTimeout(run, 400)
    const poll = setInterval(() => {
      bridgeStatus(cfg.bridgeUrl).then((r) => {
        if (!cancelled) setPresenceState({ online: !r.offline, discord: !!r.discord, error: r.error })
      })
    }, 25000)
    return () => {
      cancelled = true
      clearTimeout(timer)
      clearInterval(poll)
    }
  }, [
    currentId,
    isPlaying,
    integrations.presence.enabled,
    integrations.presence.mode,
    integrations.presence.clientId,
    integrations.presence.bridgeUrl,
    integrations.presence.showQuality,
  ])

  /* ------------------------------------------------------------ Discord token RPC */
  useEffect(() => {
    const cfg = integrations.presence
    const tok = (integrations.discord && integrations.discord.token) || ''
    if (cfg.mode !== 'token' || !cfg.enabled || !tok) {
      disconnectDiscordRpc()
      return undefined
    }
    connectDiscordRpc(tok)
    return undefined
  }, [integrations.presence.mode, integrations.presence.enabled, integrations.discord && integrations.discord.token])

  useEffect(() => {
    const cfg = integrations.presence
    const tok = (integrations.discord && integrations.discord.token) || ''
    if (cfg.mode !== 'token' || !cfg.enabled || !tok) return
    if (!currentTrack) {
      clearDiscordActivity()
      return
    }
    const album = albumOf(currentTrack)
    const dur = durRef.current || currentTrack.duration || 0
    const coverBase = (album && album.cover) || currentTrack.cover || '/icon.svg'
    let coverUrl = ''
    try {
      coverUrl = new URL(coverBase, window.location.origin).href
    } catch (e) {
      coverUrl = ''
    }
    const qualityLine = cfg.showQuality
      ? currentTrack.isLocal
        ? 'Local file'
        : currentTrack.isAddon
          ? 'Add-on stream'
          : 'MP3 128 kbps'
      : ''
    const preset = activePreset(integrations.rpc)
    const act = buildCustomActivity(
      {
        title: currentTrack.title,
        artist: artistNameOf(currentTrack),
        album: album ? album.title : currentTrack.album || '',
        extra: qualityLine,
        qualityLine,
        coverUrl,
        isPlaying,
        duration: dur,
        position: Math.min(timeRef.current, dur),
      },
      preset,
    )
    setDiscordActivity(act)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentId,
    isPlaying,
    integrations.presence.mode,
    integrations.presence.enabled,
    integrations.presence.showQuality,
    integrations.discord && integrations.discord.token,
    integrations.rpc,
  ])

  /* ------------------------------------------------------------ Spotify ad notice (official API only) */
  const spotifyConnectedNow = isSpotifyConnected()
  useEffect(() => {
    if (!spotifyConnectedNow) {
      setSpotifyAd(null)
      return undefined
    }
    let stopped = false
    const check = async () => {
      try {
        const r = await getSpotifyCurrentlyPlaying()
        if (stopped) return
        if (r && r.isAd) {
          setSpotifyAd((prev) => {
            if (prev && prev.adId === r.adId) return prev
            setAdDismissed(false)
            return { adId: r.adId || String(Date.now()) }
          })
        } else {
          setSpotifyAd(null)
        }
      } catch (e) {
        /* offline or no Premium: no notice */
      }
    }
    check()
    const id = setInterval(check, 20000)
    return () => {
      stopped = true
      clearInterval(id)
    }
  }, [spotifyConnectedNow])

  /* ------------------------------------------------------------ sleep timer */
  useEffect(() => {
    if (sleepAt == null) {
      setSleepRemaining(null)
      return undefined
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((sleepAt - Date.now()) / 1000))
      setSleepRemaining(rem)
      if (rem <= 0) {
        setSleepAt(null)
        setSleepRemaining(null)
        const engine = engineRef.current
        engine.setGain(0, 0.8)
        setTimeout(() => {
          engine.pause()
          setIsPlaying(false)
          engine.setGain(1, 0)
        }, 850)
        notify('Sleep timer ended playback')
      }
    }
    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [sleepAt, notify])

  const setSleep = (minutes) => {
    if (minutes == null) {
      setSleepAt(null)
      setSleepRemaining(null)
      notify('Sleep timer cancelled')
    } else {
      setSleepAt(Date.now() + minutes * 60000)
      notify(`Sleep timer set for ${minutes} min`)
    }
  }

  /* ------------------------------------------------------------ playback core */
  const pushRecent = useCallback(
    (id) => {
      const t = byId[id]
      if (!t || t.isLocal) return
      setRecents((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 12))
    },
    [byId],
  )

  const pushListen = useCallback((track, dur) => {
    if (!track || track.isLocal) return
    const at = Date.now()
    const seconds = isFinite(dur) && dur > 0 ? dur : track.duration || 0
    const entry = { trackId: track.id, at, ms: Math.round(seconds * 1000) }
    setHistory((prev) => [entry, ...prev].slice(0, 600))
    const album = albumOf(track)
    scrobble.commitListen({
      trackId: track.id,
      title: track.title,
      artist: artistNameOf(track),
      album: album ? album.title : '',
      duration: seconds,
      at,
    })
    const sp = getSpotify()
    if (sp && sp.sendListens && isSpotifyConnected()) {
      sendListenToSpotify({ title: track.title, artist: artistNameOf(track) }).catch(() => {})
    }
  }, [])
  const pushListenRef = useRef(pushListen)
  pushListenRef.current = pushListen

  const sendCurrentToSpotify = useCallback(
    async (track) => {
      const t = track || (stateRef.current && stateRef.current.currentTrack)
      if (!t) {
        notify('Play a song first')
        return
      }
      try {
        const r = await sendListenToSpotify({ title: t.title, artist: artistNameOf(t) })
        notify(`Added “${r.name}” to Spotify playlist “Zoitify Listens”`)
      } catch (e) {
        notify((e && e.message) || 'Could not send this song to Spotify')
      }
    },
    [notify],
  )

  // Resolve a track through the source manager (local, InnerTubeX, add-on, catalog).
  // The result also tells the engine the real source name, headers and quality
  // for the native Media3 player and the "actual quality" display.
  const playableSrc = useCallback(async (t) => {
    if (!t) return ''
    const engine = engineRef.current
    let info
    try {
      info = await resolvePlayable(t)
    } catch (e) {
      info = {
        url: t.isLocal || t.isAddon ? t.src : await resolveSrc(t),
        headers: {},
        source: t.isLocal ? 'Local file' : t.isAddon ? 'Add-on' : 'Bundled catalog',
        quality: null,
      }
    }
    const album = albumOf(t)
    const coverBase = (album && album.cover) || t.cover || '/icon.svg'
    let artwork = ''
    try {
      artwork = new URL(coverBase, window.location.origin).href
    } catch (e) {
      artwork = ''
    }
    engine.setStreamInfo({
      ...info,
      meta: {
        id: t.id,
        title: t.title,
        artist: artistNameOf(t),
        album: album ? album.title : t.album || '',
        artwork,
      },
    })
    return info.url
  }, [])

  const startQueue = useCallback(
    async (ids, index = 0, label) => {
      const engine = engineRef.current
      const validIds = (ids || []).filter((id) => byId[id])
      if (!validIds.length) {
        notify('Nothing to play here yet')
        return
      }
      const idx = Math.max(0, Math.min(index, validIds.length - 1))
      const t = byId[validIds[idx]]
      setQueue({ ids: validIds, index: idx })
      if (label) setFromLabel(label)
      shuffleHistoryRef.current = []
      fadingRef.current = false
      listenRef.current = { trackId: t.id, done: false }
      setCurrentTime(0)
      setDuration(t.duration || 0)
      pushRecent(t.id)
      setIsPlaying(true)
      const fade = settings.crossfade > 0 ? Math.min(1.5, settings.crossfade) : 0
      const ok = await engine.startTrack(await playableSrc(t), fade)
      if (!ok) {
        setIsPlaying(false)
        notify('Tap play to start the audio')
      } else if (settings.automix && settings.crossfade > 0) {
        engine.releaseBass(Math.min(1.4, Math.max(0.3, settings.crossfade)))
      }
    },
    [byId, notify, pushRecent, playableSrc, settings.crossfade, settings.automix],
  )

  const playIndex = useCallback(
    async (idx) => {
      const engine = engineRef.current
      const { ids } = queue
      const t = byId[ids[idx]]
      if (!t) return
      setQueue((q) => ({ ...q, index: idx }))
      setCurrentTime(0)
      setDuration(t.duration || 0)
      pushRecent(t.id)
      listenRef.current = { trackId: t.id, done: false }
      fadingRef.current = false
      setIsPlaying(true)
      const fade = settings.crossfade > 0 ? Math.min(1.5, settings.crossfade) : 0
      const ok = await engine.startTrack(await playableSrc(t), fade)
      if (!ok) {
        setIsPlaying(false)
        notify('Tap play to start the audio')
      } else if (settings.automix && settings.crossfade > 0) {
        engine.releaseBass(Math.min(1.4, Math.max(0.3, settings.crossfade)))
      }
    },
    [queue, byId, notify, pushRecent, playableSrc, settings.crossfade, settings.automix],
  )

  const startQueueRef = useRef(() => {})
  startQueueRef.current = startQueue

  const nextIndex = useCallback(
    (dir, wrapOverride) => {
      const { ids, index } = queue
      const len = ids.length
      if (!len) return null
      const wrap = wrapOverride != null ? wrapOverride : repeat === 'all'
      if (shuffle && dir === 1) {
        if (len === 1) return wrap ? 0 : null
        let r = index
        for (let guard = 0; guard < 30 && r === index; guard++) r = Math.floor(Math.random() * len)
        return r === index ? (index + 1) % len : r
      }
      if (shuffle && dir === -1) return null
      const n = index + dir
      if (n < 0) return wrap ? len - 1 : null
      if (n >= len) return wrap ? 0 : null
      return n
    },
    [queue, shuffle, repeat],
  )

  const togglePlay = useCallback(async () => {
    const engine = engineRef.current
    if (!queue.ids.length || !currentTrack) {
      const ids = tracks.map((t) => t.id)
      await startQueue(ids, 0, 'Zoitify')
      return
    }
    if (isPlaying) {
      engine.pause()
      setIsPlaying(false)
      return
    }
    const ended = engine.audio.ended || (duration > 0 && currentTime >= duration - 0.15)
    if (ended || !engine.audio.src) {
      fadingRef.current = false
      engine.setGain(1, 0)
      setCurrentTime(0)
      listenRef.current = { trackId: currentTrack.id, done: false }
      setIsPlaying(true)
      const ok = await engine.startTrack(await playableSrc(currentTrack), 0)
      if (!ok) {
        setIsPlaying(false)
        notify('Tap play to start the audio')
      }
    } else {
      setIsPlaying(true)
      const ok = await engine.resume()
      if (!ok) {
        setIsPlaying(false)
        notify('Tap play to start the audio')
      }
    }
  }, [queue, currentTrack, isPlaying, duration, currentTime, startQueue, notify, playableSrc])

  const handleNext = () => {
    if (!queue.ids.length) {
      togglePlay()
      return
    }
    const n = nextIndex(1)
    if (n == null) {
      notify('End of queue')
      return
    }
    if (shuffle) shuffleHistoryRef.current.push(queue.index)
    playIndex(n)
  }

  const seek = (t) => {
    const dur = duration || (currentTrack && currentTrack.duration) || 0
    const clamped = Math.max(0, Math.min(t, dur || t))
    const engine = engineRef.current
    engine.seek(clamped)
    setCurrentTime(clamped)
    fadingRef.current = false
    engine.setGain(1, isPlaying ? 0.12 : 0)
  }

  const handlePrev = () => {
    if (!queue.ids.length) return
    if (currentTime > 3) {
      seek(0)
      return
    }
    if (shuffle && shuffleHistoryRef.current.length) {
      const prevIdx = shuffleHistoryRef.current.pop()
      playIndex(prevIdx)
      return
    }
    const n = nextIndex(-1)
    if (n == null) {
      seek(0)
      return
    }
    playIndex(n)
  }

  /* ------------------------------------------------------------ YouTube Music (InnerTubeX) */
  const rememberYtTracks = useCallback((list) => {
    const mapped = (list || [])
      .filter((r) => r && (r.videoId || r.previewUrl || (r.id && r.isReal)))
      .map((r) => {
        // Real web track (Deezer preview) keeps its own id and preview stream.
        if (!r.videoId && (r.previewUrl || r.id)) {
          return {
            ...r,
            id: r.id || `dz:${r.dzId || r.previewUrl}`,
            title: r.title || 'Song',
            artist: r.artist || r.artists || 'Unknown artist',
            album: r.album || '',
            cover: r.cover || r.thumbnail || '',
            duration: Number(r.duration) || 0,
            previewUrl: r.previewUrl || '',
            isReal: true,
            lyrics: r.lyrics || [],
          }
        }
        return {
          id: `yt:${r.videoId}`,
          videoId: r.videoId,
          title: r.title || 'YouTube Music track',
          artist: r.artists || r.artist || 'YouTube Music',
          album: r.album || '',
          duration: Number(r.duration) || 0,
          cover: r.thumbnail || r.art || '',
          albumId: null,
          artistId: null,
          isYt: true,
          lyrics: [],
        }
      })
    if (mapped.length) {
      setYtTracks((prev) => {
        const next = { ...prev }
        mapped.forEach((t) => {
          next[t.id] = t
        })
        return next
      })
    }
    return mapped
  }, [])

  // Search YouTube Music through native InnerTubeX (Android app only).
  const searchYouTube = useCallback(
    async (q, limit = 20) => {
      if (hasNativePlayback()) {
        const raw = await nativeSearch(q, limit)
        return rememberYtTracks(raw)
      }
      const raw = await searchRealSongs(q, limit)
      return rememberYtTracks(raw)
    },
    [rememberYtTracks],
  )

  const playYtList = useCallback(
    async (list, index = 0, label = 'YouTube Music') => {
      const mapped = rememberYtTracks(list)
      if (!mapped.length) {
        notify('No playable songs found')
        return
      }
      const ids = mapped.map((t) => t.id)
      startQueueRef.current(ids, index, label)
    },
    [rememberYtTracks, notify],
  )

  useEffect(() => {
    if (!hasNativePlayback()) return undefined
    let cancelled = false
    nativeAbiInfo()
      .then((r) => {
        if (!cancelled && r && r.abi) setNativeAbi(r.abi)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Home AI Picks: load real songs. Android asks YouTube Music through
  // InnerTubeX; the browser build uses the public Deezer catalog (30 s
  // previews). Demo catalog tracks are never shown as picks.
  useEffect(() => {
    let cancelled = false
    const native = hasNativePlayback()
    setHomeLoading(true)
    setRealSongsError('')
    const load = native ? nativeSearch('top hits', 12) : fetchRealChart(12)
    load
      .then((raw) => {
        if (cancelled) return
        const mapped = rememberYtTracks(raw)
        if (mapped.length) setYtHome(mapped)
        else setRealSongsError('No songs came back from the music service.')
      })
      .catch((e) => {
        if (cancelled) return
        setRealSongsError((e && e.message) || (native ? 'InnerTubeX could not load songs.' : 'Could not load real songs.'))
      })
      .finally(() => {
        if (!cancelled) setHomeLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [rememberYtTracks])

  // Synced lyrics for streamed tracks (YouTube Music / add-ons) from LRCLIB.
  useEffect(() => {
    if (!currentId) return undefined
    const t = byId[currentId]
    if (!t || t.isLocal || (t.lyrics && t.lyrics.length)) {
      setLyricsLoadingId(null)
      return undefined
    }
    let cancelled = false
    setLyricsLoadingId(currentId)
    fetchLyrics(t)
      .then((lines) => {
        if (!cancelled && lines && lines.length) {
          setLyricsMap((prev) => (prev[currentId] ? prev : { ...prev, [currentId]: lines }))
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoadingId((cur) => (cur === currentId ? null : cur))
      })
    return () => {
      cancelled = true
    }
    // Only the current track id drives the lookup; lyrics updates do not re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId])

  /* ------------------------------------------------------------ lock screen / notification player */
  useEffect(() => {
    actionsRef.current = {
      play: () => {
        if (!stateRef.current.isPlaying) togglePlay()
      },
      pause: () => {
        if (stateRef.current.isPlaying) {
          engineRef.current.pause()
          setIsPlaying(false)
        }
      },
      next: () => handleNext(),
      prev: () => handlePrev(),
      stop: () => {
        engineRef.current.pause()
        setIsPlaying(false)
      },
      seek: (t) => seek(t),
      seekBy: (d) => seek(Math.max(0, timeRef.current + d)),
    }
  })

  useEffect(() => {
    // On Android the Media3 MediaSessionService owns the notification and lock screen.
    if (engineRef.current.native) return undefined
    bindLockScreen({
      play: () => actionsRef.current.play && actionsRef.current.play(),
      pause: () => actionsRef.current.pause && actionsRef.current.pause(),
      next: () => actionsRef.current.next && actionsRef.current.next(),
      prev: () => actionsRef.current.prev && actionsRef.current.prev(),
      stop: () => actionsRef.current.stop && actionsRef.current.stop(),
      seekTo: (t) => actionsRef.current.seek && actionsRef.current.seek(t),
      seekBy: (d) => actionsRef.current.seekBy && actionsRef.current.seekBy(d),
    })
  }, [])

  useEffect(() => {
    if (engineRef.current.native) return
    if (!currentTrack) {
      updateLockPlayback(false, false)
      return
    }
    const album = albumOf(currentTrack)
    const coverBase = (album && album.cover) || currentTrack.cover || '/icon.svg'
    let cover = ''
    try {
      cover = new URL(coverBase, window.location.origin).href
    } catch (e) {
      cover = ''
    }
    updateLockMetadata({
      title: currentTrack.title,
      artist: artistNameOf(currentTrack),
      album: album ? album.title : currentTrack.album || 'Zoitify',
      cover,
    })
  }, [currentId, currentTrack])

  useEffect(() => {
    if (engineRef.current.native) return
    updateLockPlayback(isPlaying, !!currentTrack)
  }, [isPlaying, currentId, currentTrack])

  const wholeSecond = Math.floor(currentTime)
  useEffect(() => {
    if (engineRef.current.native) return
    if (!currentTrack) return
    const dur = duration || currentTrack.duration || 0
    updateLockPosition(wholeSecond, dur, settings.speed || 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wholeSecond, duration, currentId, settings.speed])

  // Latest next/prev handlers for the native media session callbacks.
  const nextRef = useRef(() => {})
  const prevRef = useRef(() => {})
  nextRef.current = handleNext
  prevRef.current = handlePrev

  const handleEnded = () => {
    const engine = engineRef.current
    const { ids, index } = queue
    const cur = byId[ids[index]]
    if (!cur) {
      setIsPlaying(false)
      return
    }
    if (!cur.isLocal && !listenRef.current.done) {
      listenRef.current.done = true
      pushListen(cur, stateRef.current.duration || cur.duration)
    }
    if (repeat === 'one') {
      fadingRef.current = false
      setCurrentTime(0)
      listenRef.current = { trackId: cur.id, done: false }
      playableSrc(cur)
        .then((src) => engine.startTrack(src, 0))
        .then((ok) => {
          if (!ok) setIsPlaying(false)
        })
      return
    }
    const n = nextIndex(1)
    if (n == null) {
      fadingRef.current = false
      engine.setGain(1, 0)
      setIsPlaying(false)
      return
    }
    if (shuffle) shuffleHistoryRef.current.push(index)
    playIndex(n)
  }

  const endedRef = useRef(() => {})
  endedRef.current = handleEnded

  useEffect(() => {
    const engine = engineRef.current
    engine.onTime = (t, d) => {
      setCurrentTime(t)
      const s = stateRef.current
      if (!s.isPlaying) return
      const cur = s.currentTrack
      if (cur && !cur.isLocal && !listenRef.current.done && listenRef.current.trackId === cur.id) {
        const dur = isFinite(d) && d > 0 ? d : cur.duration || 0
        if (dur > 0 && t >= listenThreshold(dur) - 0.05) {
          listenRef.current.done = true
          pushListenRef.current(cur, dur)
        }
      }
      if (isFinite(d) && d > 0) {
        const remaining = d - t
        if (
          s.settings.crossfade > 0 &&
          !fadingRef.current &&
          s.repeat !== 'one' &&
          remaining > 0.08 &&
          remaining <= s.settings.crossfade
        ) {
          const len = s.queue.ids.length
          const hasNext = s.shuffle
            ? len > 1 || s.repeat === 'all'
            : s.queue.index < len - 1 || s.repeat === 'all'
          if (len > 0 && hasNext) {
            fadingRef.current = true
            engine.setGain(0, Math.max(0.12, remaining))
            if (s.settings.automix) engine.duckBass(remaining)
          }
        }
      }
    }
    engine.onMeta = (d) => {
      if (isFinite(d) && d > 0) setDuration(d)
    }
    engine.onEnded = () => endedRef.current()
    engine.onError = () => {
      setIsPlaying(false)
      notify('Could not play this track')
    }
    // Notification / lock screen / headset next & previous (native Media3 session).
    engine.onNext = () => nextRef.current()
    engine.onPrev = () => prevRef.current()
    return () => {
      engine.pause()
    }
  }, [notify])

  /* ------------------------------------------------------------ library actions */
  const toggleLike = (id) => {
    setLiked((prev) => {
      const has = prev.includes(id)
      notify(has ? 'Removed from Liked Songs' : 'Added to Liked Songs')
      return has ? prev.filter((x) => x !== id) : [id, ...prev]
    })
  }

  const newPlaylistId = () => 'pl-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)

  const handleNewPlaylist = () => {
    const id = newPlaylistId()
    const name = `My Playlist #${playlists.length + 1}`
    setPlaylists((prev) => [...prev, { id, name, trackIds: [] }])
    go({ name: 'collection', id })
    notify(`Created "${name}"`)
    return id
  }

  const handleCreateAndAdd = (name) => {
    const trackId = addTrackId
    if (!trackId) return
    const id = newPlaylistId()
    const clean = (name || '').trim() || `My Playlist #${playlists.length + 1}`
    setPlaylists((prev) => [...prev, { id, name: clean, trackIds: [trackId] }])
    setAddTrackId(null)
    notify(`Added to "${clean}"`)
  }

  const addToPlaylist = (plId, trackId) => {
    const pl = playlists.find((p) => p.id === plId)
    if (!pl) return
    if (pl.trackIds.includes(trackId)) {
      notify(`Already in "${pl.name}"`)
      return
    }
    setPlaylists((prev) =>
      prev.map((p) => (p.id === plId ? { ...p, trackIds: [...p.trackIds, trackId] } : p)),
    )
    notify(`Added to "${pl.name}"`)
  }

  const removeFromPlaylist = (plId, trackId) => {
    setPlaylists((prev) =>
      prev.map((p) => (p.id === plId ? { ...p, trackIds: p.trackIds.filter((x) => x !== trackId) } : p)),
    )
    notify('Removed from playlist')
  }

  const deletePlaylist = (plId) => {
    const pl = playlists.find((p) => p.id === plId)
    setPlaylists((prev) => prev.filter((p) => p.id !== plId))
    go({ name: 'library' })
    notify(pl ? `Deleted "${pl.name}"` : 'Playlist deleted')
  }

  /* ------------------------------------------------------------ history */
  const removeHistory = useCallback(
    (index) => {
      setHistory((prev) => prev.filter((_, i) => i !== index))
      notify('Removed from history')
    },
    [notify],
  )

  const clearHistory = useCallback(() => {
    setHistory([])
    notify('History cleared')
  }, [notify])

  /* ------------------------------------------------------------ downloads */
  const handleDownload = useCallback(
    async (track) => {
      if (!track) return
      if (track.isLocal) {
        notify('Local files are already on this device')
        return
      }
      try {
        await downloadTrack(track)
        setDownloads((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]))
        notify(`Downloaded "${track.title}" for offline play`)
      } catch (e) {
        notify((e && e.message) || 'Could not download this track')
      }
    },
    [notify],
  )

  const handleRemoveDownload = useCallback(
    async (track) => {
      if (!track) return
      try {
        await removeDownload(track)
      } catch (e) {
        /* ignore */
      }
      setDownloads((prev) => prev.filter((id) => id !== track.id))
      notify('Download removed')
    },
    [notify],
  )

  const handleClearDownloads = useCallback(async () => {
    try {
      await clearOfflineCache()
    } catch (e) {
      /* ignore */
    }
    setDownloads([])
    notify('All downloads removed')
  }, [notify])

  // Drop download ids whose cached audio is gone (browser cleared storage, etc.).
  useEffect(() => {
    if (downloadsCheckedRef.current) return
    downloadsCheckedRef.current = true
    if (!downloads.length) return undefined
    let cancelled = false
    Promise.all(downloads.map(async (id) => [id, await isDownloaded(byId[id])])).then((pairs) => {
      if (cancelled) return
      const missing = pairs.filter(([, ok]) => !ok).map(([id]) => id)
      if (missing.length) setDownloads((prev) => prev.filter((id) => !missing.includes(id)))
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ------------------------------------------------------------ local files */
  const importFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(
      (f) => (f.type && f.type.startsWith('audio/')) || /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(f.name),
    )
    if (!files.length) {
      notify('Choose audio files (mp3, wav, ogg, m4a, flac)')
      return
    }
    setLocalBusy(true)
    const added = []
    for (const f of files) {
      const src = URL.createObjectURL(f)
      let d = 0
      // eslint-disable-next-line no-await-in-loop
      d = await new Promise((resolve) => {
        const probe = new Audio()
        probe.preload = 'metadata'
        const done = (v) => resolve(v)
        probe.onloadedmetadata = () => done(isFinite(probe.duration) ? probe.duration : 0)
        probe.onerror = () => done(0)
        probe.src = src
      })
      const base = f.name.replace(/\.[^.]+$/, '')
      let artist = 'Local file'
      let title = base
      if (base.includes(' - ')) {
        const parts = base.split(' - ')
        artist = parts[0].trim() || artist
        title = parts.slice(1).join(' - ').trim() || base
      }
      added.push({
        id: 'local-' + Date.now().toString(36) + '-' + added.length + '-' + Math.random().toString(36).slice(2, 5),
        title,
        artist,
        duration: d,
        src,
        albumId: null,
        artistId: null,
        isLocal: true,
        lyrics: [],
      })
    }
    setLocalTracks((prev) => [...prev, ...added])
    setLocalBusy(false)
    notify(added.length === 1 ? `Added "${added[0].title}"` : `Added ${added.length} local tracks`)
    go({ name: 'local' })
  }

  /* ------------------------------------------------------------ data backup */
  const exportData = useMemo(
    () => ({
      app: 'Zoitify',
      version: 2,
      exportedAt: new Date().toISOString(),
      liked,
      playlists,
      recents: recents.slice(0, 12),
      settings,
      volume,
      shuffle,
      repeat,
      history: history.slice(0, 600),
      downloaded: downloads,
    }),
    [liked, playlists, recents, settings, volume, shuffle, repeat, history, downloads],
  )

  const handleImportData = useCallback(
    (data) => {
      if (!data || typeof data !== 'object') {
        notify('That file is not a Zoitify backup')
        return
      }
      let applied = 0
      if (Array.isArray(data.liked)) {
        setLiked(data.liked.filter((id) => typeof id === 'string'))
        applied += 1
      }
      if (Array.isArray(data.playlists)) {
        setPlaylists(
          data.playlists
            .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.trackIds))
            .map((p) => ({
              id: p.id,
              name: String(p.name || 'Playlist').slice(0, 80),
              trackIds: p.trackIds.filter((x) => typeof x === 'string'),
            })),
        )
        applied += 1
      }
      if (Array.isArray(data.history)) {
        setHistory(
          data.history
            .filter((h) => h && typeof h.trackId === 'string' && Number.isFinite(h.at))
            .slice(0, 600),
        )
        applied += 1
      }
      if (data.settings && typeof data.settings === 'object') {
        setSettings((s) => ({
          ...s,
          ...data.settings,
          homeSections: { ...DEFAULT_HOME_SECTIONS, ...(data.settings.homeSections || {}) },
        }))
        applied += 1
      }
      if (Array.isArray(data.downloaded)) {
        setDownloads(data.downloaded.filter((id) => typeof id === 'string'))
        applied += 1
      }
      if (typeof data.volume === 'number') setVolume(Math.min(1, Math.max(0, data.volume)))
      if (typeof data.shuffle === 'boolean') setShuffle(data.shuffle)
      if (data.repeat === 'off' || data.repeat === 'all' || data.repeat === 'one') setRepeat(data.repeat)
      notify(applied ? 'Backup imported' : 'Nothing in that file could be imported')
    },
    [notify],
  )

  const exportListens = useCallback(() => {
    const date = new Date().toISOString().slice(0, 10)
    const listens = history.map((h) => {
      const t = byId[h.trackId]
      const album = t ? albumOf(t) : null
      return {
        playedAt: new Date(h.at).toISOString(),
        title: t ? t.title : h.trackId,
        artist: t ? artistNameOf(t) : '',
        album: album ? album.title : '',
        seconds: Math.round((h.ms || 0) / 1000),
      }
    })
    downloadJson(`zoitify-listens-${date}.json`, {
      app: 'Zoitify',
      kind: 'listens',
      exportedAt: new Date().toISOString(),
      note: 'Spotify does not accept listens from other apps. This file is your own record of plays in Zoitify.',
      listens,
    })
    notify(`Exported ${listens.length} ${listens.length === 1 ? 'listen' : 'listens'}`)
  }, [history, byId, notify])

  /* ------------------------------------------------------------ add-ons */
  const handleInstallAddon = useCallback((manifest) => {
    if (!manifest) return
    setAddons((prev) => addAddonTo(prev, manifest))
  }, [])

  const handleRemoveAddon = useCallback(
    (id) => {
      setAddons((prev) => {
        const target = prev.find((a) => a.id === id)
        if (target) notify(`Removed add-on "${target.name}"`)
        return prev.filter((a) => a.id !== id)
      })
    },
    [notify],
  )

  const handleToggleAddon = useCallback((id, on) => {
    setAddons((prev) => prev.map((a) => (a.id === id ? { ...a, enabled: !!on } : a)))
  }, [])

  /* ------------------------------------------------------------ navigation */
  function go(v) {
    const cur = viewRef.current
    if (!sameView(cur, v)) {
      viewHistoryRef.current.push(cur)
      if (viewHistoryRef.current.length > 30) viewHistoryRef.current.shift()
    }
    setView(v)
    if (mainRef.current) mainRef.current.scrollTop = 0
  }

  function goBack() {
    const prev = viewHistoryRef.current.pop()
    setView(prev || { name: 'home' })
    if (mainRef.current) mainRef.current.scrollTop = 0
  }
  goBackRef.current = goBack

  // Android: Spotify login returns through zoitify://callback, and the hardware
  // back button closes sheets first, then walks back through views.
  useEffect(() => {
    if (!isNative()) return undefined
    const subs = []
    try {
      CapApp.addListener('appUrlOpen', (event) => {
        const url = event && event.url
        if (!url) return
        if (/^zoitify:\/\/callback/i.test(url) || /[?&]code=/.test(url)) {
          try {
            Browser.close().catch(() => {})
          } catch (e) {
            /* browser tab may already be closed */
          }
          handleSpotifyCallback(url)
            .then((profile) => notify(profile ? `Logged in to Spotify as ${profile.name}` : 'Spotify login complete'))
            .catch((e) => notify((e && e.message) || 'Spotify login failed'))
        }
      }).then((h) => subs.push(h))
      CapApp.addListener('backButton', () => {
        if (showSettingsRef.current) {
          setShowSettings(false)
          return
        }
        if (fullPlayerRef.current) {
          setFullPlayer(false)
          return
        }
        if (viewRef.current && viewRef.current.name !== 'home') {
          goBackRef.current()
          return
        }
        CapApp.minimizeApp()
      }).then((h) => subs.push(h))
    } catch (e) {
      /* native plugins are not available on the web */
    }
    return () => {
      subs.forEach((h) => {
        try {
          h.remove()
        } catch (e) {
          /* ignore */
        }
      })
    }
  }, [notify])

  const playIds = (ids, index = 0, label) => startQueue(ids, index, label)

  const shufflePlay = (ids, label) => {
    const list = (ids || []).filter((id) => byId[id])
    if (!list.length) {
      notify('Nothing to play here yet')
      return
    }
    setShuffle(true)
    startQueue(list, Math.floor(Math.random() * list.length), label)
  }

  const onShowPanel = (tab) => {
    setPanel(tab)
    if (window.innerWidth < 1100) {
      setFpTab(tab)
      setFullPlayer(true)
    }
  }

  const openFullPlayer = (tab) => {
    if (tab) setFpTab(tab)
    setFullPlayer(true)
  }

  const jumpToQueueIndex = (index) => {
    startQueue(queue.ids, index, fromLabel)
  }

  const removeFromQueue = (index) => {
    setQueue((q) => {
      if (index <= q.index) return q
      return { ...q, ids: q.ids.filter((_, i) => i !== index) }
    })
  }

  const downloadedTracks = useMemo(
    () => downloads.map((id) => byId[id]).filter((t) => t && !t.isLocal),
    [downloads, byId],
  )

  const ctx = {
    go,
    view,
    liked,
    toggleLike,
    playlists,
    createPlaylist: handleNewPlaylist,
    deletePlaylist,
    removeFromPlaylist,
    recents,
    recentTracks,
    localTracks,
    localBusy,
    importFiles,
    openFilePicker: () => fileInputRef.current && fileInputRef.current.click(),
    addons,
    addonTracks,
    installAddon: handleInstallAddon,
    removeAddon: handleRemoveAddon,
    toggleAddon: handleToggleAddon,
    stopMain: () => {
      engineRef.current.pause()
      setIsPlaying(false)
    },
    search: { query, setQuery, results: searchResults },
    playIds,
    shufflePlay,
    ytHome,
    ytTracks,
    homeLoading,
    realSongsError,
    userName: identity.name,
    userSub: identity.sub,
    userAvatar: identity.avatar,
    identity,
    sendToSpotify: sendCurrentToSpotify,
    searchYouTube,
    playYtList,
    hasNative: hasNativePlayback(),
    currentId,
    isPlaying,
    setAddTrackId,
    byId,
    settings,
    history,
    topPicks,
    downloaded: downloads,
    downloadedTracks,
    removeHistory,
    clearHistory,
    onDownload: handleDownload,
    onRemoveDownload: handleRemoveDownload,
    openSettings: (tab) => {
      if (typeof tab === 'string') setSettingsTab(tab)
      setShowSettings(true)
    },
    notify,
  }

  const uiValue = useMemo(
    () => ({ onDownload: handleDownload, onRemoveDownload: handleRemoveDownload, downloadedIds: downloads }),
    [handleDownload, handleRemoveDownload, downloads],
  )

  let content
  switch (view.name) {
    case 'search':
      content = <SearchView app={ctx} />
      break
    case 'library':
      content = <LibraryView app={ctx} />
      break
    case 'local':
      content = <LocalView app={ctx} />
      break
    case 'addons':
      content = <AddonsView app={ctx} />
      break
    case 'spotify':
      content = <SpotifyView app={ctx} />
      break
    case 'ytmusic':
      content = <YtMusicView app={ctx} />
      break
    case 'replay':
      content = <ReplayView app={ctx} />
      break
    case 'history':
      content = <HistoryView app={ctx} />
      break
    case 'collection':
      content = <CollectionView app={ctx} id={view.id} />
      break
    case 'album':
      content = <AlbumView app={ctx} id={view.id} />
      break
    case 'artist':
      content = <ArtistView app={ctx} id={view.id} />
      break
    default:
      content = <HomeView app={ctx} />
  }

  const isLiked = currentTrack ? liked.includes(currentTrack.id) : false
  const addTrack = addTrackId ? byId[addTrackId] : null

  const playerProps = {
    track: currentTrack,
    liked: isLiked,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    volume,
    muted,
    panel,
    sleepRemaining,
    onToggleLike: () => currentTrack && toggleLike(currentTrack.id),
    onTogglePlay: togglePlay,
    onNext: handleNext,
    onPrev: handlePrev,
    onSeek: seek,
    onToggleShuffle: () => setShuffle((s) => !s),
    onToggleRepeat: () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
    onVolume: (v) => {
      setVolume(v)
      if (muted && v > 0) setMuted(false)
    },
    onToggleMute: () => setMuted((m) => !m),
    onShowPanel,
    onOpenSettings: () => {
      setSettingsTab('sound')
      setShowSettings(true)
    },
    onExpand: () => openFullPlayer(),
  }

  const openProfile = () => {
    setSettingsTab('profile')
    setShowSettings(true)
  }

  if (!settings.onboarded) {
    return (
      <Welcome
        initialName={settings.profileName || ''}
        initialImage={settings.profileImage || ''}
        onDone={({ profileName, profileImage }) => {
          setSettings((s) => ({ ...s, profileName, profileImage, onboarded: true }))
        }}
      />
    )
  }

  return (
    <UiContext.Provider value={uiValue}>
      <div className="z-app">
        <aside className="z-side" aria-label="Main navigation">
          <button className="z-brand" onClick={() => go({ name: 'home' })} aria-label="Zoitify home">
            Zoitify
          </button>
          <nav className="z-side-nav">
            <button className={`z-side-item ${view.name === 'home' ? 'active' : ''}`} onClick={() => go({ name: 'home' })}>
              <Icon name="home" size={20} /> Home
            </button>
            <button className={`z-side-item ${view.name === 'search' ? 'active' : ''}`} onClick={() => go({ name: 'search' })}>
              <Icon name="search" size={20} /> Search
            </button>
            <button className={`z-side-item ${view.name === 'library' || view.name === 'collection' || view.name === 'album' || view.name === 'artist' ? 'active' : ''}`} onClick={() => go({ name: 'library' })}>
              <Icon name="library" size={20} /> Your Library
            </button>
            <button className="z-side-item" onClick={openProfile}>
              <Icon name="sliders" size={20} /> Settings
            </button>
          </nav>
          <div className="z-side-head">Playlists</div>
          <div className="z-side-list">
            <button
              className={`z-side-item small ${view.name === 'collection' && view.id === 'liked' ? 'active' : ''}`}
              onClick={() => go({ name: 'collection', id: 'liked' })}
            >
              <span className="z-side-ic liked">
                <Icon name="heartFilled" size={12} />
              </span>
              Liked Songs
            </button>
            {playlists.map((pl) => (
              <button
                key={pl.id}
                className={`z-side-item small ${view.name === 'collection' && view.id === pl.id ? 'active' : ''}`}
                onClick={() => go({ name: 'collection', id: pl.id })}
                title={pl.name}
              >
                <span className="z-side-ic">
                  <Icon name="note" size={12} />
                </span>
                <span className="z-side-label">{pl.name}</span>
              </button>
            ))}
            <button className="z-side-item small" onClick={() => { setShowSettings(false); handleNewPlaylist() }}>
              <span className="z-side-ic plain">
                <Icon name="plus" size={14} />
              </span>
              Create playlist
            </button>
          </div>
        </aside>

        <main className="z-main" ref={mainRef} id="main">
          {content}
        </main>

        <PlayerBar {...playerProps} />

        <nav className="z-tabbar" aria-label="Mobile navigation">
          <button className={view.name === 'home' ? 'active' : ''} onClick={() => go({ name: 'home' })}>
            <Icon name="home" size={22} />
            <span>Home</span>
          </button>
          <button className={view.name === 'search' ? 'active' : ''} onClick={() => go({ name: 'search' })}>
            <Icon name="search" size={22} />
            <span>Search</span>
          </button>
          <button
            className={['library', 'collection', 'album', 'artist', 'local', 'addons'].includes(view.name) ? 'active' : ''}
            onClick={() => go({ name: 'library' })}
          >
            <Icon name="library" size={22} />
            <span>Your Library</span>
          </button>
          <button className={showSettings && settingsTab === 'profile' ? 'active' : ''} onClick={openProfile}>
            <Icon name="sliders" size={22} />
            <span>Profile</span>
          </button>
        </nav>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus"
          multiple
          hidden
          onChange={(e) => {
            importFiles(e.target.files)
            e.target.value = ''
          }}
        />

        {showSettings && (
          <SettingsSheet
            settings={settings}
            setSettings={setSettings}
            sleepRemaining={sleepRemaining}
            onSetSleep={setSleep}
            onClose={() => setShowSettings(false)}
            engine={engineRef.current}
            integrations={integrations}
            setIntegrations={setIntegrations}
            presenceState={presenceState}
            notify={notify}
            exportData={exportData}
            onImportData={handleImportData}
            onExportListens={exportListens}
            downloadedCount={downloadedTracks.length}
            onClearDownloads={handleClearDownloads}
            initialTab={settingsTab}
            addons={addons}
            onInstallAddon={handleInstallAddon}
            onRemoveAddon={handleRemoveAddon}
            onToggleAddon={handleToggleAddon}
            onOpenView={(name) => {
              setShowSettings(false)
              go({ name })
            }}
            hasNative={hasNativePlayback()}
            nativeAbi={nativeAbi}
            nowPlaying={
              currentTrack
                ? (() => {
                    const al = albumOf(currentTrack)
                    const rawCover = (al && al.cover) || currentTrack.cover || ''
                    let cu = ''
                    try {
                      cu = rawCover ? (/^(https?:|data:)/i.test(rawCover) ? rawCover : new URL(rawCover, window.location.origin).href) : ''
                    } catch (e) {
                      cu = ''
                    }
                    return {
                      title: currentTrack.title,
                      artist: artistNameOf(currentTrack),
                      album: (al && al.title) || currentTrack.album || '',
                      coverUrl: cu,
                      duration: duration || currentTrack.duration || 0,
                      position: currentTime,
                      isPlaying,
                    }
                  })()
                : null
            }
          />
        )}

        {addTrack && (
          <AddToPlaylistModal
            track={addTrack}
            playlists={playlists}
            onClose={() => setAddTrackId(null)}
            onAdd={addToPlaylist}
            onCreate={handleCreateAndAdd}
          />
        )}

        {fullPlayer && (
          <FullPlayer
            engine={engineRef.current}
            fromLabel={fromLabel}
            track={currentTrack}
            liked={isLiked}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            shuffle={shuffle}
            repeat={repeat}
            sleepRemaining={sleepRemaining}
            queue={queue}
            byId={byId}
            tab={fpTab}
            settings={settings}
            setSettings={setSettings}
            onSetSleep={setSleep}
            notify={notify}
            onClose={() => setFullPlayer(false)}
            onOpenSettings={playerProps.onOpenSettings}
            onToggleLike={playerProps.onToggleLike}
            onAdd={(t) => setAddTrackId(t.id)}
            onTogglePlay={togglePlay}
            onNext={handleNext}
            onPrev={handlePrev}
            onSeek={seek}
            onToggleShuffle={playerProps.onToggleShuffle}
            onToggleRepeat={playerProps.onToggleRepeat}
            onJump={jumpToQueueIndex}
            onRemove={removeFromQueue}
            go={go}
            lyricsLoading={lyricsLoadingId === currentId}
            spotifyConnected={isSpotifyConnected()}
            onSendSpotify={() => sendCurrentToSpotify(currentTrack)}
          />
        )}

        {spotifyAd && !adDismissed && (
          <div className="z-ad-notice" role="status">
            <Icon name="spotify" size={15} />
            <span>An advertisement is currently playing in Spotify.</span>
            <button type="button" className="z-ad-dismiss" onClick={() => setAdDismissed(true)} aria-label="Dismiss advertisement notice">
              Dismiss
            </button>
          </div>
        )}

        {toast && (
          <div className="z-toast" role="status" key={toast.id}>
            {toast.msg}
          </div>
        )}
      </div>
    </UiContext.Provider>
  )
}
