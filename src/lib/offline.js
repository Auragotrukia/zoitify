// Offline downloads: audio files are kept in Cache Storage, so they play
// without a network connection. The list of downloaded track ids lives in
// the app state; this module only touches the cache.

const MEDIA_CACHE = 'zoitify-media-v1'
const blobUrls = new Map()

const cacheAvailable = () => typeof window !== 'undefined' && 'caches' in window

export async function downloadTrack(track) {
  if (!track || track.isLocal) return false
  if (!cacheAvailable()) throw new Error('This browser does not support downloads')
  const cache = await caches.open(MEDIA_CACHE)
  const res = await fetch(track.src)
  if (!res.ok) throw new Error(`Download failed (${res.status})`)
  await cache.put(track.src, res)
  return true
}

export async function removeDownload(track) {
  if (!track || track.isLocal || !cacheAvailable()) return false
  const cache = await caches.open(MEDIA_CACHE)
  const url = blobUrls.get(track.src)
  if (url) {
    URL.revokeObjectURL(url)
    blobUrls.delete(track.src)
  }
  return cache.delete(track.src)
}

export async function isDownloaded(track) {
  if (!track || track.isLocal || !cacheAvailable()) return false
  try {
    const cache = await caches.open(MEDIA_CACHE)
    return !!(await cache.match(track.src))
  } catch (e) {
    return false
  }
}

// Returns a playable source: a local blob URL made from the cached copy when
// the track is downloaded, otherwise the normal network path.
export async function resolveSrc(track) {
  if (!track || track.isLocal || !cacheAvailable()) return track ? track.src : ''
  try {
    if (blobUrls.has(track.src)) return blobUrls.get(track.src)
    const cache = await caches.open(MEDIA_CACHE)
    const hit = await cache.match(track.src)
    if (!hit) return track.src
    const blob = await hit.blob()
    if (!blob.size) return track.src
    const url = URL.createObjectURL(blob)
    blobUrls.set(track.src, url)
    return url
  } catch (e) {
    return track.src
  }
}

export async function clearDownloads() {
  if (!cacheAvailable()) return
  blobUrls.forEach((url) => URL.revokeObjectURL(url))
  blobUrls.clear()
  await caches.delete(MEDIA_CACHE)
}

export async function storageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate()
      return { usage: e.usage || 0, quota: e.quota || 0 }
    }
  } catch (e) {
    /* ignore */
  }
  return null
}

export function formatBytes(n) {
  if (!n || !isFinite(n)) return '0 MB'
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}
