// YouTube Music token login.
//
// There is no official YouTube Music API for apps like this. This uses the
// same internal (InnerTube) endpoints the web player uses, with the account's
// own cookie and a SAPISIDHASH authorization header. The cookie stays on the
// device and is sent only to YouTube.
//
// Reading the library (liked songs, playlists) is the reliable part. Direct
// stream URLs are best-effort: YouTube often requires a PoToken, so when no
// playable stream comes back the track opens in the YouTube Music app.

import { httpJson, openExternal } from './http'
import { hasNativePlayback, nativeResolve } from './nativePlayer'

const KEY = 'zoitify:ytmusic:v1'
const INNERTUBE = 'https://music.youtube.com/youtubei/v1/'
const WEB_REMIX = { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'US' }
const ANDROID_MUSIC = {
  clientName: 'ANDROID_MUSIC',
  clientVersion: '7.33.51',
  androidSdkVersion: 34,
  osName: 'Android',
  osVersion: '14',
  hl: 'en',
  gl: 'US',
}

const listeners = new Set()
let session = loadSession()

function loadSession() {
  try {
    const raw = localStorage.getItem(KEY)
    const saved = raw ? JSON.parse(raw) : null
    if (saved && typeof saved === 'object') return { cookie: '', name: '', avatar: '', ...saved }
  } catch (e) {
    /* ignore */
  }
  return { cookie: '', name: '', avatar: '' }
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

export function subscribeYtMusic(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getYtMusic() {
  return session
}

export function isYtMusicConnected() {
  return !!session.cookie
}

function setSession(next) {
  session = next
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch (e) {
    /* ignore */
  }
  emit()
}

export function logoutYtMusic() {
  setSession({ cookie: '', name: '', avatar: '' })
}

function parseCookie(cookie) {
  const jar = {}
  String(cookie || '')
    .split(';')
    .forEach((part) => {
      const i = part.indexOf('=')
      if (i > 0) jar[part.slice(0, i).trim()] = part.slice(i + 1).trim()
    })
  return jar
}

async function sha1Hex(text) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function ytHeaders(cookie) {
  const jar = parseCookie(cookie)
  const sapisid = jar.SAPISID || jar['__Secure-3PAPISID'] || ''
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Origin: 'https://music.youtube.com',
    Referer: 'https://music.youtube.com/',
    'X-Origin': 'https://music.youtube.com',
    'X-Goog-AuthUser': '0',
    'X-YouTube-Client-Name': '67',
    'X-YouTube-Client-Version': WEB_REMIX.clientVersion,
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  }
  if (sapisid) {
    const ts = Math.floor(Date.now() / 1000)
    headers.Authorization = `SAPISIDHASH ${ts}_${await sha1Hex(`${ts} ${sapisid} https://music.youtube.com`)}`
  }
  if (cookie) headers.Cookie = cookie
  return headers
}

async function innertube(endpoint, body, cookie, client = WEB_REMIX) {
  const headers = await ytHeaders(cookie)
  return httpJson(`${INNERTUBE}${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: { context: { client }, ...body },
  })
}

const runsText = (o) => {
  if (!o) return ''
  if (typeof o === 'string') return o
  if (o.simpleText) return o.simpleText
  if (Array.isArray(o.runs)) return o.runs.map((r) => (r && r.text) || '').join('')
  return ''
}

function findRenderers(obj, key, out = [], depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 16) return out
  if (Array.isArray(obj)) {
    obj.forEach((x) => findRenderers(x, key, out, depth + 1))
    return out
  }
  Object.keys(obj).forEach((k) => {
    if (k === key) {
      if (obj[k]) out.push(obj[k])
    } else if (obj[k] && typeof obj[k] === 'object') {
      findRenderers(obj[k], key, out, depth + 1)
    }
  })
  return out
}

function parseDuration(text) {
  const m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(String(text || '').trim())
  if (!m) return 0
  if (m[3] != null) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  return Number(m[1]) * 60 + Number(m[2])
}

function lastThumb(thumbs) {
  return Array.isArray(thumbs) && thumbs.length ? thumbs[thumbs.length - 1].url || '' : ''
}

function parseResponsive(item) {
  if (!item || typeof item !== 'object') return null
  const cols = item.flexColumns || []
  const colText = (i) => runsText(cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer && cols[i].musicResponsiveListItemFlexColumnRenderer.text)
  const title = colText(0).trim()
  const artistParts = colText(1).split(' • ')
  const artist = (artistParts[0] || '').trim() || 'YouTube Music'
  const albumParts = colText(2).split(' • ')
  const album = (albumParts[0] || '').trim()
  const fixed = item.fixedColumns && item.fixedColumns[0] && item.fixedColumns[0].musicResponsiveListItemFixedColumnRenderer
  const duration = parseDuration(runsText(fixed && fixed.text))
  let videoId = (item.playlistItemData && item.playlistItemData.videoId) || ''
  if (!videoId) {
    const runs =
      (cols[0] &&
        cols[0].musicResponsiveListItemFlexColumnRenderer &&
        cols[0].musicResponsiveListItemFlexColumnRenderer.text &&
        cols[0].musicResponsiveListItemFlexColumnRenderer.text.runs) ||
      []
    for (const run of runs) {
      const ep = run && run.navigationEndpoint
      const vid = ep && ep.watchEndpoint && ep.watchEndpoint.videoId
      if (vid) {
        videoId = vid
        break
      }
    }
  }
  if (!videoId || !title) return null
  const thumbRuns = (item.thumbnail && item.thumbnail.musicThumbnailRenderer && item.thumbnail.musicThumbnailRenderer.thumbnail && item.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails) || []
  return {
    id: videoId,
    videoId,
    title,
    artist,
    album,
    duration,
    art: lastThumb(thumbRuns),
  }
}

function parseTwoRow(item) {
  if (!item || typeof item !== 'object') return null
  const nav = item.navigationEndpoint || {}
  const browseId = nav.browseEndpoint && nav.browseEndpoint.browseId
  if (!browseId || !browseId.startsWith('VL')) return null
  const thumbs = item.thumbnailRenderer && item.thumbnailRenderer.musicThumbnailRenderer && item.thumbnailRenderer.musicThumbnailRenderer.thumbnail && item.thumbnailRenderer.musicThumbnailRenderer.thumbnail.thumbnails
  return {
    id: browseId,
    title: runsText(item.title).trim() || 'Playlist',
    subtitle: runsText(item.subtitle).split(' • ')[0] || '',
    art: lastThumb(thumbs),
  }
}

function uniqueById(list) {
  const seen = new Set()
  return list.filter((x) => {
    if (!x || seen.has(x.id)) return false
    seen.add(x.id)
    return true
  })
}

export async function validateYtCookie(raw) {
  const cookie = String(raw || '').trim().replace(/^cookie:\s*/i, '')
  if (!cookie) throw new Error('Paste your YouTube Music cookie first')
  if (!/SAPISID|__Secure-3PAPISID/.test(cookie)) {
    throw new Error('The cookie must include SAPISID or __Secure-3PAPISID. Log in at music.youtube.com and copy the full Cookie header.')
  }
  const r = await innertube('account/account_menu', {}, cookie)
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) throw new Error('YouTube rejected this cookie. Log in again and copy a new one.')
    throw new Error(r.error || `YouTube answered HTTP ${r.status}`)
  }
  const header = (r.data && r.data.response && r.data.response.header) || {}
  const name =
    runsText(header.activeAccountName) ||
    runsText(header.accountName) ||
    (r.data && r.data.response && r.data.response.actions && 'YouTube Music user') ||
    'YouTube Music user'
  const avatar =
    (header.accountPhoto && header.accountPhoto.thumbnails && lastThumb(header.accountPhoto.thumbnails)) || ''
  return { name, avatar }
}

export async function connectYtMusic(raw) {
  const cookie = String(raw || '').trim().replace(/^cookie:\s*/i, '')
  const info = await validateYtCookie(cookie)
  setSession({ cookie, name: info.name, avatar: info.avatar })
  return info
}

export async function getYtLiked(cookie) {
  const r = await innertube('browse', { browseId: 'VLLM' }, cookie)
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'YouTube rejected the cookie. Log in again.' : r.error || 'Could not load liked songs')
  const items = findRenderers(r.data, 'musicResponsiveListItemRenderer')
    .map(parseResponsive)
    .filter(Boolean)
  return uniqueById(items)
}

export async function getYtPlaylists(cookie) {
  const r = await innertube('browse', { browseId: 'FEmusic_liked_playlists' }, cookie)
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'YouTube rejected the cookie. Log in again.' : r.error || 'Could not load playlists')
  const items = findRenderers(r.data, 'musicTwoRowItemRenderer')
    .map(parseTwoRow)
    .filter(Boolean)
  return uniqueById(items)
}

export async function getYtPlaylistTracks(cookie, browseId) {
  const r = await innertube('browse', { browseId }, cookie)
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'YouTube rejected the cookie. Log in again.' : r.error || 'Could not load this playlist')
  const items = findRenderers(r.data, 'musicResponsiveListItemRenderer')
    .map(parseResponsive)
    .filter(Boolean)
  return uniqueById(items)
}

export async function getYtHome(cookie) {
  const r = await innertube('browse', { browseId: 'FEmusic_home' }, cookie)
  if (!r.ok) return []
  return uniqueById(
    findRenderers(r.data, 'musicResponsiveListItemRenderer')
      .map(parseResponsive)
      .filter(Boolean),
  )
}

// Best-effort direct audio URL. Returns '' when YouTube does not give one.
// On Android, InnerTubeX (native Kotlin, PO tokens + client fallback) is tried
// first; if it cannot resolve the track the plain InnerTube player call is used.
export async function resolveYtStream(cookie, videoId) {
  if (hasNativePlayback()) {
    try {
      const s = await nativeResolve(videoId)
      if (s && s.url) return s.url
    } catch (e) {
      /* fall through to the JS InnerTube call */
    }
  }
  try {
    const r = await innertube(
      'player',
      { videoId, contentCheckOk: true, racyCheckOk: true, playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS' } } },
      cookie,
      ANDROID_MUSIC,
    )
    if (!r.ok || !r.data) return ''
    const sd = r.data.streamingData || {}
    const all = [...(sd.adaptiveFormats || []), ...(sd.formats || [])].filter(
      (f) => f && f.url && /^audio\//.test(String(f.mimeType || '')),
    )
    if (!all.length) return ''
    const m4a = all.filter((f) => /mp4/i.test(String(f.mimeType || '')))
    const pool = m4a.length ? m4a : all
    pool.sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0))
    return pool[0].url || ''
  } catch (e) {
    return ''
  }
}

export function openInYtMusic(videoId) {
  if (!videoId) return
  openExternal(`https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`)
}

export function openYtMusicHome() {
  openExternal('https://music.youtube.com/')
}
