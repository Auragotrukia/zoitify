// Spotify login (Authorization Code + PKCE) and Web API calls.
// Users bring their own Spotify Developer app (Client ID + redirect URI), so
// no shared secret exists in this app. Playback tries the Web Playback SDK
// (Spotify Premium + a browser with DRM); when that is not available, tracks
// open in the Spotify app, where they play through the user's own account.

import { httpJson, isNative } from './http'

const KEY = 'zoitify:spotify:v1'
const PKCE_KEY = 'zoitify:spotify:pkce:v1'
const AUTH_URL = 'https://accounts.spotify.com/authorize'
const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API = 'https://api.spotify.com/v1'
const SCOPES = [
  'user-read-private',
  'user-read-email',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
  'user-read-playback-state',
  'user-read-currently-playing',
  'user-modify-playback-state',
  'playlist-modify-private',
  'playlist-modify-public',
  'streaming',
].join(' ')

const listeners = new Set()
let session = loadSession()

function emptySession() {
  return { clientId: '', redirectUri: '', accessToken: '', refreshToken: '', expiresAt: 0, profile: null, sendListens: false, listenPlaylistId: '' }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(KEY)
    const saved = raw ? JSON.parse(raw) : null
    if (saved && typeof saved === 'object') return { ...emptySession(), ...saved }
  } catch (e) {
    /* ignore */
  }
  return emptySession()
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch (e) {
    /* ignore */
  }
}

function emit() {
  listeners.forEach((fn) => {
    try {
      fn()
    } catch (e) {
      /* ignore */
    }
  })
}

function patch(p) {
  session = { ...session, ...p }
  persist()
  emit()
}

export function subscribeSpotify(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getSpotify() {
  return session
}

export function isSpotifyConnected() {
  return !!(session.accessToken || session.refreshToken)
}

export function defaultSpotifyRedirectUri() {
  if (typeof window === 'undefined') return 'zoitify://callback'
  if (isNative()) return 'zoitify://callback'
  return window.location.origin + window.location.pathname
}

function randomString(len) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
  const bytes = new Uint8Array(len)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length]
  return out
}

async function sha256Base64Url(text) {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  let binary = ''
  new Uint8Array(digest).forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function saveSpotifyConfig(clientId, redirectUri) {
  patch({
    clientId: String(clientId || '').trim(),
    redirectUri: String(redirectUri || '').trim() || defaultSpotifyRedirectUri(),
  })
}

export async function beginSpotifyAuth(clientIdInput, redirectUriInput) {
  const clientId = String(clientIdInput || session.clientId || '').trim()
  if (!clientId) throw new Error('Enter your Spotify app Client ID first')
  const redirectUri = String(redirectUriInput || session.redirectUri || defaultSpotifyRedirectUri()).trim()
  if (!redirectUri) throw new Error('Enter the Redirect URI from your Spotify app settings')
  const verifier = randomString(96)
  const state = randomString(24)
  const challenge = await sha256Base64Url(verifier)
  localStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, redirectUri, clientId, at: Date.now() }))
  patch({ clientId, redirectUri })
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  })
  return `${AUTH_URL}?${params.toString()}`
}

export async function completeSpotifyAuth(code, state) {
  let pending = null
  try {
    pending = JSON.parse(localStorage.getItem(PKCE_KEY) || 'null')
  } catch (e) {
    pending = null
  }
  if (!pending || !pending.verifier) throw new Error('No Spotify login is in progress. Press “Log in with Spotify” again.')
  if (state && pending.state && state !== pending.state) throw new Error('Spotify login did not match. Try again.')
  const r = await httpJson(TOKEN_URL, {
    method: 'POST',
    form: {
      grant_type: 'authorization_code',
      code,
      redirect_uri: pending.redirectUri,
      client_id: pending.clientId,
      code_verifier: pending.verifier,
    },
  })
  if (!r.ok || !r.data || !r.data.access_token) {
    const reason = r.data && (r.data.error_description || r.data.error)
    throw new Error(reason || r.error || 'Spotify did not accept the login code')
  }
  localStorage.removeItem(PKCE_KEY)
  patch({
    clientId: pending.clientId,
    redirectUri: pending.redirectUri,
    accessToken: r.data.access_token,
    refreshToken: r.data.refresh_token || '',
    expiresAt: Date.now() + (Number(r.data.expires_in) || 3600) * 1000,
  })
  await refreshSpotifyProfile()
  return session.profile
}

// Read code/state from a redirect URL (web query string or zoitify://callback?...).
export function parseSpotifyCallback(url) {
  try {
    const s = String(url || '')
    const q = s.indexOf('?')
    if (q === -1) return null
    const params = new URLSearchParams(s.slice(q + 1).split('#')[0])
    const code = params.get('code')
    const state = params.get('state')
    const error = params.get('error')
    if (!code && !error) return null
    return { code: code || '', state: state || '', error: error || '' }
  } catch (e) {
    return null
  }
}

export async function handleSpotifyCallback(url) {
  const parsed = parseSpotifyCallback(url)
  if (!parsed) return null
  if (parsed.error) throw new Error(parsed.error === 'access_denied' ? 'Spotify login was cancelled' : `Spotify login failed: ${parsed.error}`)
  return completeSpotifyAuth(parsed.code, parsed.state)
}

export async function ensureSpotifyToken(force = false) {
  if (!session.accessToken && !session.refreshToken) throw new Error('Log in with Spotify first')
  if (!force && session.accessToken && Date.now() < session.expiresAt - 60000) return session.accessToken
  if (!session.refreshToken) throw new Error('Spotify session expired. Log in again.')
  const r = await httpJson(TOKEN_URL, {
    method: 'POST',
    form: { grant_type: 'refresh_token', refresh_token: session.refreshToken, client_id: session.clientId },
  })
  if (!r.ok || !r.data || !r.data.access_token) throw new Error('Spotify session expired. Log in again.')
  patch({
    accessToken: r.data.access_token,
    refreshToken: r.data.refresh_token || session.refreshToken,
    expiresAt: Date.now() + (Number(r.data.expires_in) || 3600) * 1000,
  })
  return session.accessToken
}

export function logoutSpotify() {
  localStorage.removeItem(PKCE_KEY)
  session = { ...emptySession(), clientId: session.clientId, redirectUri: session.redirectUri }
  persist()
  emit()
}

export async function spotifyApi(path, opts = {}) {
  const { method = 'GET', body, retried = false } = opts
  const token = await ensureSpotifyToken(retried)
  const url = /^https?:/i.test(path) ? path : `${API}${path}`
  const r = await httpJson(url, { method, headers: { Authorization: `Bearer ${token}` }, body })
  if (r.status === 401 && !retried) return spotifyApi(path, { ...opts, retried: true })
  if (!r.ok) {
    const msg = r.data && r.data.error && (r.data.error.message || r.data.error)
    throw new Error(msg || r.error || 'Spotify request failed')
  }
  return r.data
}

export async function refreshSpotifyProfile() {
  const me = await spotifyApi('/me')
  const profile = {
    id: me.id || '',
    name: me.display_name || me.id || 'Spotify user',
    email: me.email || '',
    image: (me.images && me.images[0] && me.images[0].url) || '',
    product: me.product || '',
    country: me.country || '',
  }
  patch({ profile })
  return profile
}

function mapTrack(t) {
  if (!t || !t.uri || t.type === 'episode') return null
  return {
    id: t.id || t.uri,
    uri: t.uri,
    title: t.name || 'Unknown track',
    artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown artist',
    album: (t.album && t.album.name) || '',
    art: (t.album && t.album.images && t.album.images.length && (t.album.images[t.album.images.length - 1].url || t.album.images[0].url)) || '',
    duration: Number(t.duration_ms) ? Number(t.duration_ms) / 1000 : 0,
  }
}

export async function getSpotifyLiked() {
  const data = await spotifyApi('/me/tracks?limit=50')
  return ((data && data.items) || []).map((it) => mapTrack(it && (it.track || it.item))).filter(Boolean)
}

export async function getSpotifyPlaylists() {
  const data = await spotifyApi('/me/playlists?limit=50')
  return ((data && data.items) || []).filter(Boolean).map((p) => ({
    id: p.id,
    uri: p.uri,
    title: p.name || 'Playlist',
    owner: (p.owner && (p.owner.display_name || p.owner.id)) || '',
    count: (p.tracks && p.tracks.total) || 0,
    art: (p.images && p.images.length && (p.images[p.images.length - 1].url || p.images[0].url)) || '',
  }))
}

export async function getSpotifyPlaylistTracks(playlistId) {
  const data = await spotifyApi(`/playlists/${encodeURIComponent(playlistId)}/tracks?limit=100`)
  return ((data && data.items) || []).map((it) => mapTrack(it && (it.track || it.item))).filter(Boolean)
}

export async function transferSpotifyPlayback(deviceId, play = false) {
  const token = await ensureSpotifyToken()
  const r = await httpJson(`${API}/me/player`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: { device_ids: [deviceId], play },
  })
  return r
}

export async function playSpotifyUri(deviceId, uri) {
  const token = await ensureSpotifyToken()
  const r = await httpJson(`${API}/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: { uris: [uri] },
  })
  if (!r.ok) {
    const msg = r.data && r.data.error && (r.data.error.message || r.data.error.reason)
    return { ok: false, error: msg || r.error || 'Spotify did not start playback' }
  }
  return { ok: true }
}

export function setSendListens(on) {
  patch({ sendListens: !!on })
}

// Send the song that plays in Zoitify to the user's Spotify account by adding
// it to a private playlist named "Zoitify Listens". Spotify's public API has no
// endpoint for scrobbles or history, so a playlist is the honest way to move a
// listen into Spotify. When that playlist plays in Spotify with Discord's
// Spotify connection on, Discord shows "Listening to Spotify".
export async function sendListenToSpotify(track) {
  if (!track || !track.title) throw new Error('Nothing is playing')
  if (!isSpotifyConnected()) throw new Error('Log in with Spotify first')
  const q = `track:${track.title} artist:${track.artist || ''}`.trim()
  const found = await spotifyApi(`/search?type=track&limit=1&q=${encodeURIComponent(q)}`)
  const hit = found && found.tracks && found.tracks.items && found.tracks.items[0]
  if (!hit || !hit.uri) throw new Error(`Spotify did not find “${track.title}”`)
  let pid = session.listenPlaylistId
  if (!pid) {
    try {
      const lists = await spotifyApi('/me/playlists?limit=50')
      const mineId = session.profile && session.profile.id
      const match = ((lists && lists.items) || []).find(
        (p) => p && p.name === 'Zoitify Listens' && p.owner && (!mineId || p.owner.id === mineId),
      )
      if (match) pid = match.id
    } catch (e) {
      /* creating a new playlist below still works */
    }
  }
  if (!pid) {
    const me = session.profile || (await refreshSpotifyProfile())
    if (!me || !me.id) throw new Error('Spotify profile did not load')
    const created = await spotifyApi(`/users/${encodeURIComponent(me.id)}/playlists`, {
      method: 'POST',
      body: { name: 'Zoitify Listens', description: 'Songs sent from Zoitify', public: false },
    })
    pid = created && created.id
  }
  if (!pid) throw new Error('Could not open the Zoitify Listens playlist')
  await spotifyApi(`/playlists/${encodeURIComponent(pid)}/tracks`, { method: 'POST', body: { uris: [hit.uri] } })
  patch({ listenPlaylistId: pid })
  return {
    name: hit.name,
    artist: (hit.artists || []).map((a) => a.name).filter(Boolean).join(', '),
    uri: hit.uri,
    playlistId: pid,
    url: `https://open.spotify.com/playlist/${pid}`,
  }
}

/* ------------------------------------------------------------ Web Playback SDK */

let sdkPromise = null

export function loadSpotifySdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser'))
  if (window.Spotify && window.Spotify.Player) return Promise.resolve(window.Spotify)
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise((resolve, reject) => {
    let settled = false
    const done = (fn, value) => {
      if (settled) return
      settled = true
      fn(value)
    }
    const timer = setTimeout(() => done(reject, new Error('Spotify player did not load')), 14000)
    window.onSpotifyWebPlaybackSDKReady = () => {
      clearTimeout(timer)
      done(resolve, window.Spotify)
    }
    if (!document.querySelector('script[data-spotify-sdk]')) {
      const s = document.createElement('script')
      s.src = 'https://sdk.scdn.co/spotify-player.js'
      s.async = true
      s.dataset.spotifySdk = 'true'
      s.onerror = () => {
        clearTimeout(timer)
        done(reject, new Error('Could not load the Spotify player. Check your connection.'))
      }
      document.body.appendChild(s)
    }
  })
  return sdkPromise
}

// handlers: { onReady(deviceId, player), onNotReady(), onState(state), onError(message) }
export async function createSpotifyPlayer(handlers = {}) {
  const Spotify = await loadSpotifySdk()
  if (!Spotify || !Spotify.Player) throw new Error('Spotify player is not available')
  const player = new Spotify.Player({
    name: 'Zoitify',
    volume: 0.8,
    getOAuthToken: async (cb) => {
      try {
        cb(await ensureSpotifyToken())
      } catch (e) {
        handlers.onError && handlers.onError((e && e.message) || 'Spotify login expired')
      }
    },
  })
  player.addListener('ready', ({ device_id }) => handlers.onReady && handlers.onReady(device_id, player))
  player.addListener('not_ready', () => handlers.onNotReady && handlers.onNotReady())
  player.addListener('player_state_changed', (state) => handlers.onState && handlers.onState(state))
  ;['initialization_error', 'authentication_error', 'account_error', 'playback_error'].forEach((name) => {
    player.addListener(name, (payload) => {
      handlers.onError && handlers.onError((payload && payload.message) || name)
    })
  })
  const ok = await player.connect()
  if (!ok) throw new Error('Spotify player could not connect')
  return player
}

// Official currently-playing state from Spotify. Only a real API answer of
// currently_playing_type === "ad" (with no track or episode item) counts as an
// advertisement. A missing title or a normal song never counts as an ad.
export async function getSpotifyCurrentlyPlaying() {
  // spotifyApi returns response data, or null for 204/202 empty replies.
  const d = await spotifyApi('/me/player/currently-playing?additional_types=track,episode')
  if (!d || typeof d !== 'object') return { playing: false, type: '', isAd: false, adId: '', trackName: '' }
  const type = String(d.currently_playing_type || (d.item && d.item.type) || '').toLowerCase()
  const isAd = type === 'ad' && !d.item && !d.track
  return {
    playing: !!d.is_playing,
    type: isAd ? 'ad' : type,
    isAd,
    adId: isAd ? String(d.timestamp || 'ad') : '',
    trackName: (d.item && d.item.name) || '',
  }
}
