// Discord Rich Presence, Kizzy/BitChord style.
//
// Discord has no official API that lets a third-party app set a user's
// presence. Like Kizzy (dead8309/Kizzy) and BitChord's port of KizzyRPC, this
// connects to Discord's user gateway with the account's own bearer token. The
// token comes from the Discord web client (discord.com in a browser), so the
// session identifies itself as that web client in Android Chrome, not as the
// Discord Android app. A web token presented as the Android app can be
// revoked. Artwork is mirrored with Discord's external-assets endpoint
// (needs a Discord Application ID), and buttons are sent as labels plus
// metadata.button_urls. This is unofficial, can break at any time, and
// Discord may treat it as a terms violation. The token stays on the device.

import { httpJson } from './http'

const API = 'https://discord.com/api/v9'
const GATEWAY_URL = 'wss://gateway.discord.gg/?v=9&encoding=json'
const CLIENT_BUILD_NUMBER = 352675
const listeners = new Set()

let state = { status: 'offline', user: null, error: '' }
let socket = null
let token = ''
let seq = null
let heartbeat = null
let awaitingAck = false
let reconnectTimer = null
let reconnectDelay = 4000
let generation = 0
let pushGeneration = 0
let manualClose = false
let activity = null
let lastPresenceKey = ''
const assetCache = new Map()

function emit(patch) {
  state = { ...state, ...patch }
  listeners.forEach((fn) => {
    try {
      fn()
    } catch (e) {
      /* ignore listener errors */
    }
  })
}

export function subscribeDiscord(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getDiscordState() {
  return state
}

// User agent of this WebView / browser, with the WebView markers removed, so
// the session matches where a web token came from. Same idea as BitChord.
function browserUserAgent() {
  let ua = ''
  try {
    ua = navigator.userAgent || ''
  } catch (e) {
    ua = ''
  }
  return ua
    .replace(/;\s*wv\)/i, ')')
    .replace(/\s*Version\/[\d.]+/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim() || 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
}

function base64Json(obj) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(obj))
    let bin = ''
    bytes.forEach((b) => {
      bin += String.fromCharCode(b)
    })
    return btoa(bin)
  } catch (e) {
    return ''
  }
}

function superProperties() {
  const ua = browserUserAgent()
  const version = (ua.match(/Chrome\/([\d.]+)/) || [])[1] || ''
  let locale = 'en-US'
  try {
    locale = navigator.language || 'en-US'
  } catch (e) {
    /* ignore */
  }
  return base64Json({
    os: 'Android',
    browser: 'Android Chrome',
    device: '',
    system_locale: locale,
    browser_user_agent: ua,
    browser_version: version,
    os_version: '14',
    referrer: '',
    referring_domain: '',
    release_channel: 'stable',
    client_build_number: CLIENT_BUILD_NUMBER,
    client_event_source: null,
  })
}

function discordHeaders(tok) {
  const headers = { Authorization: tok, 'User-Agent': browserUserAgent() }
  const sp = superProperties()
  if (sp) headers['X-Super-Properties'] = sp
  return headers
}

export async function validateDiscordToken(raw) {
  const tok = String(raw || '').trim().replace(/^Bot\s+/i, '')
  if (!tok) throw new Error('Paste your Discord token first')
  const r = await httpJson(`${API}/users/@me`, { headers: discordHeaders(tok) })
  const d = r.data
  if (r.status === 200 && d && d.id) {
    return {
      id: d.id,
      username: d.username || '',
      globalName: d.global_name || d.username || 'Discord user',
      avatar: d.avatar || '',
    }
  }
  if (r.status === 401) throw new Error('Discord rejected this token. Copy a fresh token from discord.com and try again.')
  throw new Error(r.error || 'Could not reach Discord')
}

// Mirror an http(s) artwork URL to a Discord external asset key ("mp:...").
// Same endpoint Kizzy/BitChord use. Needs the user's own Discord Application ID.
async function mirrorAsset(appId, imageUrl) {
  if (!appId || !/^https?:\/\//i.test(imageUrl || '')) return null
  const cacheKey = `${appId}|${imageUrl}`
  if (assetCache.has(cacheKey)) return assetCache.get(cacheKey)
  try {
    const r = await httpJson(`${API}/applications/${appId}/external-assets`, {
      method: 'POST',
      headers: discordHeaders(token),
      body: { urls: [imageUrl] },
    })
    const list = r.data
    const first = Array.isArray(list) ? list[0] : null
    const path = first && (first.external_asset_path || first.path)
    const out = path ? `mp:${path}` : null
    if (out) assetCache.set(cacheKey, out)
    return out
  } catch (e) {
    return null
  }
}

async function resolveActivity(act) {
  if (!act) return null
  const appId = act.application_id || ''
  if (!act.assets || !appId) return act
  const assets = { ...act.assets }
  let changed = false
  for (const key of ['large_image', 'small_image']) {
    const v = assets[key]
    if (v && /^https?:\/\//i.test(v)) {
      const mirrored = await mirrorAsset(appId, v)
      if (mirrored) assets[key] = mirrored
      else delete assets[key]
      changed = true
    }
  }
  return changed ? { ...act, assets } : act
}

function send(payload) {
  if (socket && socket.readyState === 1) {
    try {
      socket.send(JSON.stringify(payload))
      return true
    } catch (e) {
      /* socket went away */
    }
  }
  return false
}

function presenceData(act) {
  return { since: 0, activities: act ? [act] : [], status: 'online', afk: false }
}

function sendPresenceNow(act) {
  if (!socket || socket.readyState !== 1) return
  send({ op: 3, d: presenceData(act) })
}

// Resolve artwork (external assets) and push the activity. Updates that happen
// while an older resolve is in flight are dropped in favour of the newest one.
async function pushActivity() {
  const gen = ++pushGeneration
  const current = activity
  if (!current) {
    lastPresenceKey = ''
    if (state.status === 'connected') sendPresenceNow(null)
    return
  }
  if (state.status !== 'connected') return
  const resolved = await resolveActivity(current)
  if (gen !== pushGeneration) return
  if (state.status !== 'connected') return
  const key = JSON.stringify({ a: resolved, playing: current.__playing, pos: current.__bucket })
  if (key === lastPresenceKey) return
  lastPresenceKey = key
  sendPresenceNow(resolved)
}

function openSocket() {
  manualClose = false
  const gen = ++generation
  emit({ status: 'connecting', error: '' })
  let ws
  try {
    ws = new WebSocket(GATEWAY_URL)
  } catch (e) {
    emit({ status: 'error', error: 'Could not open a connection to Discord.' })
    return
  }
  socket = ws

  ws.onmessage = (ev) => {
    if (gen !== generation) return
    let msg
    try {
      msg = JSON.parse(ev.data)
    } catch (e) {
      return
    }
    if (msg.s !== null && msg.s !== undefined) seq = msg.s
    if (msg.op === 10) {
      const interval = Number(msg.d && msg.d.heartbeat_interval) || 41250
      clearInterval(heartbeat)
      awaitingAck = false
      heartbeat = setInterval(() => {
        // A heartbeat with no ACK before the next one means a dead socket.
        if (awaitingAck) {
          try {
            ws.close()
          } catch (e) {
            /* onclose reconnects */
          }
          return
        }
        awaitingAck = true
        send({ op: 1, d: seq })
      }, interval)
      send({
        op: 2,
        d: {
          token,
          capabilities: 0,
          properties: { os: 'Android', browser: 'Android Chrome', device: '' },
          compress: false,
          large_threshold: 250,
          presence: presenceData(null),
        },
      })
    } else if (msg.op === 1) {
      send({ op: 1, d: seq })
    } else if (msg.op === 11) {
      awaitingAck = false
    } else if (msg.op === 7) {
      try {
        ws.close()
      } catch (e) {
        /* ignore */
      }
    } else if (msg.op === 9) {
      manualClose = true
      clearInterval(heartbeat)
      emit({ status: 'error', error: 'Discord rejected the session. The token may be expired.' })
      try {
        ws.close()
      } catch (e) {
        /* ignore */
      }
    } else if (msg.t === 'READY') {
      const u = (msg.d && msg.d.user) || {}
      reconnectDelay = 4000
      lastPresenceKey = ''
      emit({
        status: 'connected',
        error: '',
        user: {
          id: u.id || '',
          username: u.username || '',
          globalName: u.global_name || u.username || 'Discord user',
        },
      })
      pushActivity()
    }
  }

  ws.onerror = () => {
    /* onclose runs next and reports the state */
  }

  ws.onclose = (ev) => {
    if (gen !== generation) return
    clearInterval(heartbeat)
    heartbeat = null
    socket = null
    awaitingAck = false
    lastPresenceKey = ''
    if (manualClose || !token) return
    if (ev && ev.code === 4004) {
      emit({ status: 'error', error: 'Discord rejected the token. Copy a new token from discord.com and try again.' })
      return
    }
    emit({ status: 'reconnecting', error: '' })
    clearTimeout(reconnectTimer)
    const delay = reconnectDelay
    reconnectDelay = Math.min(30000, reconnectDelay * 2)
    reconnectTimer = setTimeout(() => {
      if (token) openSocket()
    }, delay)
  }
}

export function connectDiscordRpc(rawToken) {
  const tok = String(rawToken || '').trim().replace(/^Bot\s+/i, '')
  if (!tok) return
  if (socket && token === tok && (state.status === 'connected' || state.status === 'connecting')) return
  disconnectDiscordRpc()
  token = tok
  reconnectDelay = 4000
  openSocket()
}

export function disconnectDiscordRpc() {
  generation += 1
  manualClose = true
  clearInterval(heartbeat)
  heartbeat = null
  clearTimeout(reconnectTimer)
  reconnectTimer = null
  const s = socket
  socket = null
  if (s) {
    try {
      s.close()
    } catch (e) {
      /* ignore */
    }
  }
  token = ''
  seq = null
  assetCache.clear()
  lastPresenceKey = ''
  emit({ status: 'offline', user: null, error: '' })
}

// Set the current activity. Pass the object from buildCustomActivity. The app
// marks it with __playing/__bucket so progress-only moves do not resend the
// same presence every second; timestamps are absolute, so Discord counts on
// its own clock.
export function setDiscordActivity(next) {
  activity = next || null
  pushActivity()
}

export function clearDiscordActivity() {
  activity = null
  pushActivity()
}

// Plain activity builder kept for older callers. New code should use
// buildCustomActivity from rpcCustom.js so presets and buttons apply.
export function buildDiscordActivity(t) {
  if (!t || !t.title) return null
  const stateParts = [t.artist, t.album].filter(Boolean)
  if (t.extra) stateParts.push(t.extra)
  const act = {
    name: t.appName || 'Zoitify',
    type: 2,
    details: String(t.title).slice(0, 128),
    state: stateParts.join(' · ').slice(0, 128) || 'Ad-free music',
  }
  if (t.coverUrl) {
    act.assets = {
      large_image: t.coverUrl,
      large_text: String(t.album || t.title || 'Zoitify').slice(0, 128),
    }
  }
  if (t.isPlaying && t.duration > 0) {
    const pos = Math.max(0, Math.min(t.position || 0, t.duration))
    act.timestamps = {
      start: Math.round(Date.now() - pos * 1000),
      end: Math.round(Date.now() + (t.duration - pos) * 1000),
    }
  }
  return act
}
