// Scrobbling: sends finished listens to Last.fm and ListenBrainz.
// Plays wait in a queue when the network or the service is down, and go out
// once it is back. Spotify has no public endpoint that accepts listens from
// other apps, so it is not a scrobble target.

import { md5 } from './md5'
import { canScrobble } from './listens'

const QUEUE_KEY = 'zoitify:scrobbles:v1'
const LASTFM_URL = 'https://ws.audioscrobbler.com/2.0/'
const LISTENBRAINZ_URL = 'https://api.listenbrainz.org/1/submit-listens'
const MAX_ATTEMPTS = 8

function loadQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch (e) {
    return []
  }
}

function persistQueue(queue) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
  } catch (e) {
    /* storage can be full or blocked: the queue still lives in memory */
  }
}

let snapshot = {
  queue: loadQueue(),
  config: null,
  busy: false,
  lastSentAt: null,
  lastError: null,
  lastResult: null,
}
const listeners = new Set()

function set(patch) {
  snapshot = { ...snapshot, ...patch }
  listeners.forEach((fn) => {
    try {
      fn()
    } catch (e) {
      /* ignore listener errors */
    }
  })
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getSnapshot() {
  return snapshot
}

export function configure(config) {
  snapshot = { ...snapshot, config }
}

/* ------------------------------------------------------------ helpers */

const clean = (v) => (v == null ? '' : String(v).trim())

export function lastfmSignature(params, secret) {
  const keys = Object.keys(params)
    .filter((k) => k !== 'format' && k !== 'callback' && k !== 'api_sig' && params[k] != null && params[k] !== '')
    .sort()
  const base = keys.map((k) => `${k}${params[k]}`).join('')
  return md5(base + secret)
}

export function enabledTargets(config) {
  const targets = []
  const lf = config && config.lastfm
  if (lf && clean(lf.apiKey) && clean(lf.secret) && clean(lf.sessionKey)) targets.push('lastfm')
  const lb = config && config.listenbrainz
  if (lb && clean(lb.token)) targets.push('listenbrainz')
  return targets
}

async function lastfmRead(params, secret, timeoutMs = 12000) {
  const withSig = { ...params, api_sig: lastfmSignature(params, secret), format: 'json' }
  const qs = new URLSearchParams(withSig).toString()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${LASTFM_URL}?${qs}`, { signal: ctrl.signal })
    const json = await res.json().catch(() => null)
    if (json && json.error) throw new Error(json.message || `Last.fm error ${json.error}`)
    if (!res.ok) throw new Error(`Last.fm HTTP ${res.status}`)
    if (!json) throw new Error('Last.fm sent an empty reply')
    return json
  } finally {
    clearTimeout(timer)
  }
}

async function lastfmWrite(params, secret, timeoutMs = 12000) {
  const body = new URLSearchParams({ ...params, api_sig: lastfmSignature(params, secret), format: 'json' }).toString()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }
  try {
    let res
    try {
      res = await fetch(LASTFM_URL, { method: 'POST', headers, body, signal: ctrl.signal })
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Last.fm timed out')
      // A CORS block shows up as a network error. The POST itself is a simple
      // form request, so resend it without reading the reply.
      await fetch(LASTFM_URL, { method: 'POST', mode: 'no-cors', headers, body })
      return { ok: true }
    }
    const json = await res.json().catch(() => null)
    if (json && json.error) throw new Error(json.message || `Last.fm error ${json.error}`)
    if (!res.ok) throw new Error(`Last.fm HTTP ${res.status}`)
    return json || { ok: true }
  } finally {
    clearTimeout(timer)
  }
}

/* ------------------------------------------------------------ Last.fm auth */

export async function lastfmBeginAuth(apiKey, secret) {
  const key = clean(apiKey)
  const sec = clean(secret)
  if (!key || !sec) throw new Error('Enter your Last.fm API key and shared secret first')
  const json = await lastfmRead({ method: 'auth.getToken', api_key: key }, sec)
  const token = json && json.token
  if (!token) throw new Error('Last.fm did not return a token')
  const url = `https://www.last.fm/api/auth/?api_key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}`
  return { token, url }
}

export async function lastfmFinishAuth(apiKey, secret, token) {
  const key = clean(apiKey)
  const sec = clean(secret)
  const tok = clean(token)
  if (!tok) throw new Error('Approve Zoitify on Last.fm first, then press Finish')
  const json = await lastfmRead({ method: 'auth.getSession', api_key: key, token: tok }, sec)
  const session = json && json.session
  if (!session || !session.key) throw new Error('Last.fm has not approved this token yet')
  return { sessionKey: session.key, username: session.name || '' }
}

/* ------------------------------------------------------------ senders */

async function sendListenBrainz(token, item, type) {
  const payload =
    type === 'playing_now'
      ? [
          {
            track_metadata: {
              artist_name: item.artist,
              track_name: item.title,
              release_name: item.album || undefined,
              additional_info: { media_player: 'Zoitify', submission_client: 'Zoitify' },
            },
          },
        ]
      : [
          {
            listened_at: item.timestamp || Math.floor((item.at || Date.now()) / 1000),
            track_metadata: {
              artist_name: item.artist,
              track_name: item.title,
              release_name: item.album || undefined,
              additional_info: { media_player: 'Zoitify', submission_client: 'Zoitify' },
            },
          },
        ]
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const res = await fetch(LISTENBRAINZ_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Token ${token}` },
      body: JSON.stringify({ listen_type: type, payload }),
      signal: ctrl.signal,
    })
    const json = await res.json().catch(() => null)
    if (!res.ok) {
      const reason = json && json.error ? json.error : `HTTP ${res.status}`
      throw new Error(`ListenBrainz: ${reason}`)
    }
    return json || { ok: true }
  } finally {
    clearTimeout(timer)
  }
}

async function sendLastfmListen(lf, item) {
  return lastfmWrite(
    {
      method: 'track.scrobble',
      api_key: clean(lf.apiKey),
      sk: clean(lf.sessionKey),
      artist: item.artist,
      track: item.title,
      album: item.album || '',
      timestamp: String(item.timestamp || Math.floor((item.at || Date.now()) / 1000)),
    },
    clean(lf.secret),
  )
}

async function sendTarget(target, config, item, type) {
  if (target === 'lastfm') {
    const lf = config.lastfm
    if (type === 'playing_now') {
      return lastfmWrite(
        {
          method: 'track.updateNowPlaying',
          api_key: clean(lf.apiKey),
          sk: clean(lf.sessionKey),
          artist: item.artist,
          track: item.title,
          album: item.album || '',
          duration: String(Math.round(item.duration || 0)),
        },
        clean(lf.secret),
      )
    }
    return sendLastfmListen(lf, item)
  }
  if (target === 'listenbrainz') {
    return sendListenBrainz(clean(config.listenbrainz.token), item, type === 'playing_now' ? 'playing_now' : 'single')
  }
  throw new Error(`Unknown scrobble service: ${target}`)
}

/* ------------------------------------------------------------ public API */

export function commitListen(entry) {
  const config = snapshot.config
  if (!config || !entry || !canScrobble(entry.duration)) return
  const targets = enabledTargets(config)
  if (!targets.length) return
  const item = {
    id: `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    trackId: entry.trackId,
    title: entry.title,
    artist: entry.artist,
    album: entry.album || '',
    duration: entry.duration || 0,
    at: entry.at || Date.now(),
    timestamp: Math.floor((entry.at || Date.now()) / 1000),
    targets,
    attempts: 0,
  }
  set({ queue: [...snapshot.queue, item].slice(-400) })
  persistQueue(snapshot.queue)
  flush()
}

export async function nowPlaying(entry) {
  const config = snapshot.config
  if (!config || !entry) return
  const targets = enabledTargets(config)
  const item = {
    title: entry.title,
    artist: entry.artist,
    album: entry.album || '',
    duration: entry.duration || 0,
    timestamp: Math.floor(Date.now() / 1000),
    at: Date.now(),
  }
  targets.forEach((target) => {
    sendTarget(target, config, item, 'playing_now').catch(() => {})
  })
}

export async function flush() {
  if (snapshot.busy) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  const config = snapshot.config
  if (!config) return
  const active = enabledTargets(config)
  if (!active.length) return
  const queue = snapshot.queue
  if (!queue.length) return

  set({ busy: true })
  const remaining = []
  let sentAny = false
  let lastError = null
  let networkDown = false

  for (const item of queue) {
    if (networkDown) {
      remaining.push(item)
      continue
    }
    const targets = (item.targets || []).filter((t) => active.includes(t))
    const nextTargets = []
    for (const target of targets) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await sendTarget(target, config, item, 'listen')
        sentAny = true
      } catch (e) {
        const msg = (e && e.message) || 'Scrobble failed'
        lastError = msg
        if (e && e.name === 'TypeError') networkDown = true
        nextTargets.push(target)
      }
    }
    if (nextTargets.length) {
      const attempts = (item.attempts || 0) + 1
      if (attempts < MAX_ATTEMPTS) remaining.push({ ...item, targets: nextTargets, attempts })
      else lastError = `${lastError || 'Scrobble failed'} (gave up after ${MAX_ATTEMPTS} tries)`
    }
  }

  persistQueue(remaining)
  set({
    queue: remaining,
    busy: false,
    lastError: remaining.length ? lastError : null,
    lastSentAt: sentAny ? Date.now() : snapshot.lastSentAt,
  })
}

export function removeQueued(id) {
  const queue = snapshot.queue.filter((q) => q.id !== id)
  persistQueue(queue)
  set({ queue })
}

export function clearQueue() {
  persistQueue([])
  set({ queue: [], lastError: null })
}
