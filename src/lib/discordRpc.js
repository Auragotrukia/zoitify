// Token-based Discord Rich Presence, like BitChord.
//
// Discord has no official API that lets a third-party app set a user's
// presence. This connects to Discord's user gateway with the account's own
// bearer token and announces itself as "Discord Android". That is the same
// approach BitChord uses. It is unofficial, it can break at any time, and
// Discord may treat it as a Terms of Service violation. The token stays on the
// device and is sent only to Discord.

import { httpJson } from './http'

const GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json'
const listeners = new Set()

let state = { status: 'offline', user: null, error: '' }
let socket = null
let token = ''
let seq = null
let heartbeat = null
let reconnectTimer = null
let generation = 0
let manualClose = false
let activity = null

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

export async function validateDiscordToken(raw) {
  const tok = String(raw || '').trim().replace(/^Bot\s+/i, '')
  if (!tok) throw new Error('Paste your Discord token first')
  const r = await httpJson('https://discord.com/api/v9/users/@me', { headers: { Authorization: tok } })
  const d = r.data
  if (r.status === 200 && d && d.id) {
    return {
      id: d.id,
      username: d.username || '',
      globalName: d.global_name || d.username || 'Discord user',
      avatar: d.avatar || '',
    }
  }
  if (r.status === 401) throw new Error('Discord rejected this token. Copy a fresh token and try again.')
  throw new Error(r.error || 'Could not reach Discord')
}

function send(payload) {
  if (socket && socket.readyState === 1) {
    try {
      socket.send(JSON.stringify(payload))
    } catch (e) {
      /* socket went away */
    }
  }
}

function presenceData() {
  return { since: 0, activities: activity ? [activity] : [], status: 'online', afk: false }
}

function sendPresence() {
  if (!socket || socket.readyState !== 1) return
  send({ op: 3, d: presenceData() })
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
      heartbeat = setInterval(() => send({ op: 1, d: seq }), interval)
      send({
        op: 2,
        d: {
          token,
          capabilities: 0,
          properties: { os: 'Android', browser: 'Discord Android', device: 'Discord Android' },
          compress: false,
          large_threshold: 250,
          presence: presenceData(),
        },
      })
    } else if (msg.op === 1) {
      send({ op: 1, d: seq })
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
      emit({
        status: 'connected',
        error: '',
        user: {
          id: u.id || '',
          username: u.username || '',
          globalName: u.global_name || u.username || 'Discord user',
        },
      })
      sendPresence()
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
    if (manualClose || !token) return
    if (ev && ev.code === 4004) {
      emit({ status: 'error', error: 'Discord rejected the token. Copy a new token and try again.' })
      return
    }
    emit({ status: 'reconnecting', error: '' })
    clearTimeout(reconnectTimer)
    reconnectTimer = setTimeout(() => {
      if (token) openSocket()
    }, 4000)
  }
}

export function connectDiscordRpc(rawToken) {
  const tok = String(rawToken || '').trim().replace(/^Bot\s+/i, '')
  if (!tok) return
  if (socket && token === tok && (state.status === 'connected' || state.status === 'connecting')) return
  disconnectDiscordRpc()
  token = tok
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
  emit({ status: 'offline', user: null, error: '' })
}

export function setDiscordActivity(next) {
  activity = next || null
  if (state.status === 'connected') sendPresence()
}

export function clearDiscordActivity() {
  activity = null
  if (state.status === 'connected') sendPresence()
}

// Build a "Listening" activity from the current track.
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
