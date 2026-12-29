// Lock screen and notification player controls.
// On Android this uses a native media session service (foreground service,
// notification with play/pause/next/previous/seek, lock screen artwork).
// On the web it uses the browser Media Session API when present.

import { MediaSession } from '@capgo/capacitor-media-session'
import { isNative } from './http'

const hasWeb = typeof navigator !== 'undefined' && 'mediaSession' in navigator
const artCache = new Map()
let bound = false
let handlersRef = { current: {} }
let lastMetaKey = ''

function nativeAvailable() {
  return isNative()
}

export function isLockScreenAvailable() {
  return nativeAvailable() || hasWeb
}

async function coverToDataUrl(src) {
  if (!src) return ''
  if (/^data:image\//i.test(src)) return src
  if (artCache.has(src)) return artCache.get(src)
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const loaded = new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = () => reject(new Error('artwork failed'))
    })
    img.src = src
    await loaded
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#0b0b0d'
    ctx.fillRect(0, 0, size, size)
    const ratio = Math.min(img.naturalWidth || size, img.naturalHeight || size) ? size / Math.max(img.naturalWidth || size, img.naturalHeight || size) : 1
    const w = (img.naturalWidth || size) * ratio
    const h = (img.naturalHeight || size) * ratio
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
    const data = canvas.toDataURL('image/png')
    artCache.set(src, data)
    if (artCache.size > 24) artCache.delete(artCache.keys().next().value)
    return data
  } catch (e) {
    artCache.set(src, '')
    return ''
  }
}

// handlers: { play, pause, next, prev, stop, seekTo(seconds), seekBy(deltaSeconds) }
export async function bindLockScreen(handlers) {
  handlersRef.current = handlers || {}
  if (bound) return
  if (!nativeAvailable() && !hasWeb) return
  bound = true

  const actions = ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto', 'seekforward', 'seekbackward', 'stop']
  for (const action of actions) {
    const handler = (details) => {
      const h = handlersRef.current || {}
      try {
        if (action === 'play') h.play && h.play()
        else if (action === 'pause') h.pause && h.pause()
        else if (action === 'nexttrack') h.next && h.next()
        else if (action === 'previoustrack') h.prev && h.prev()
        else if (action === 'stop') h.stop && h.stop()
        else if (action === 'seekto') h.seekTo && h.seekTo(Math.max(0, Number(details && details.seekTime) || 0))
        else if (action === 'seekforward') h.seekBy && h.seekBy(10)
        else if (action === 'seekbackward') h.seekBy && h.seekBy(-10)
      } catch (e) {
        /* ignore handler errors */
      }
    }
    try {
      if (nativeAvailable()) {
        // eslint-disable-next-line no-await-in-loop
        await MediaSession.setActionHandler({ action }, handler)
      } else if (hasWeb) {
        navigator.mediaSession.setActionHandler(action, handler)
      }
    } catch (e) {
      /* action not supported on this device */
    }
  }
}

export async function updateLockMetadata(meta) {
  if (!nativeAvailable() && !hasWeb) return
  const key = `${meta.title || ''}|${meta.artist || ''}|${meta.album || ''}|${meta.cover || ''}`
  if (key === lastMetaKey) return
  lastMetaKey = key
  let artwork = ''
  if (meta.cover) artwork = (await coverToDataUrl(meta.cover)) || meta.cover
  const payload = {
    title: meta.title || 'Zoitify',
    artist: meta.artist || '',
    album: meta.album || '',
    artwork: artwork ? [{ src: artwork, sizes: '512x512', type: 'image/png' }] : [],
  }
  try {
    if (nativeAvailable()) {
      // setMetadata reads artwork before text on some versions; set text first.
      await MediaSession.setMetadata({ title: payload.title, artist: payload.artist, album: payload.album })
      if (payload.artwork.length) await MediaSession.setMetadata(payload)
    } else if (hasWeb) {
      const Ctor = window.MediaMetadata
      const art = payload.artwork.length ? payload.artwork : undefined
      navigator.mediaSession.metadata = Ctor
        ? new Ctor({ title: payload.title, artist: payload.artist, album: payload.album, artwork: art })
        : payload
    }
  } catch (e) {
    /* ignore */
  }
}

export async function updateLockPlayback(isPlaying, hasTrack) {
  if (!nativeAvailable() && !hasWeb) return
  const playbackState = !hasTrack ? 'none' : isPlaying ? 'playing' : 'paused'
  try {
    if (nativeAvailable()) await MediaSession.setPlaybackState({ playbackState })
    else if (hasWeb) navigator.mediaSession.playbackState = playbackState
  } catch (e) {
    /* ignore */
  }
}

export async function updateLockPosition(position, duration, rate = 1) {
  if (!nativeAvailable() && !hasWeb) return
  if (!isFinite(duration) || duration <= 0) return
  const pos = Math.max(0, Math.min(Number(position) || 0, duration))
  try {
    if (nativeAvailable()) {
      await MediaSession.setPositionState({ duration, position: pos, playbackRate: rate || 1 })
    } else if (hasWeb) {
      navigator.mediaSession.setPositionState({ duration, position: pos, playbackRate: rate || 1 })
    }
  } catch (e) {
    /* ignore */
  }
}
