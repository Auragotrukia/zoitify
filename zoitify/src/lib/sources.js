// Source manager: resolves a track to a playable stream through an ordered list
// of providers. Each provider returns { url, headers, source, quality } or throws.
// Providers are tried by priority until one works, so a failed source retries
// automatically with the next eligible one.

import { resolveSrc } from './offline'
import { hasNativePlayback, nativeResolve } from './nativePlayer'

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0)

export function isLosslessQuality(q) {
  if (!q) return false
  if (q.lossless === true) return true
  return /flac|alac|wav|pcm|ape|dsd/i.test(`${q.codec || ''} ${q.mimeType || ''} ${q.container || ''}`)
}

export function formatQuality(q) {
  if (!q) return ''
  const parts = []
  if (q.codec) parts.push(String(q.codec).toUpperCase())
  if (q.bitDepth) parts.push(`${q.bitDepth}-bit`)
  if (q.bitrate) parts.push(`${Math.round(q.bitrate / 1000)} kbps`)
  if (q.sampleRate) parts.push(`${(q.sampleRate / 1000).toFixed(q.sampleRate % 1000 ? 1 : 0)} kHz`)
  if (q.channels) parts.push(q.channels === 2 ? 'stereo' : `${q.channels} ch`)
  if (q.client) parts.push(q.client)
  return parts.join(' · ')
}

// Short badge for the player: uses only facts from the stream or add-on.
// Hi-Res = lossless above CD quality; Lossless = CD or better; otherwise Standard.
export function qualityBadge(q) {
  if (!q) return null
  const lossless = isLosslessQuality(q)
  const hires = q.hires === true || (lossless && (Number(q.sampleRate) > 48000 || Number(q.bitDepth) > 16))
  if (q.dolbyAtmos) return 'Dolby Atmos'
  if (hires) return 'Hi-Res Lossless'
  if (lossless) return 'Lossless'
  return null
}

export function bitrateLabel(bitrate) {
  const b = num(bitrate)
  if (!b) return ''
  return b >= 1000000 ? `${(b / 1000000).toFixed(1)} Mbps` : `${Math.round(b / 1000)} kbps`
}

// Built-in providers, highest priority first.
const PROVIDERS = [
  {
    id: 'local',
    label: 'Local file',
    match: (t) => !!(t && t.isLocal),
    resolve: async (t) => ({ url: t.src, headers: {}, source: 'Local file', quality: null }),
  },
  {
    id: 'innertubex',
    label: 'InnerTubeX',
    match: (t) => !!(t && (t.videoId || t.ytVideoId) && hasNativePlayback()),
    resolve: async (t) => {
      const s = await nativeResolve(t.videoId || t.ytVideoId)
      if (!s || !s.url) throw new Error('InnerTubeX returned no stream')
      return {
        url: s.url,
        headers: s.headers || {},
        source: 'InnerTubeX',
        quality: { codec: s.codecs || s.mimeType, bitrate: s.bitrate, sampleRate: s.sampleRate, client: s.client },
      }
    },
  },
  {
    id: 'addon',
    label: 'Add-on',
    match: (t) => !!(t && t.isAddon && /^https?:\/\//i.test(t.src || '')),
    resolve: async (t) => ({
      url: t.src,
      headers: {},
      source: t.addonName ? `Add-on: ${t.addonName}` : 'Add-on',
      quality: t.quality || null,
    }),
  },
  {
    id: 'deezer',
    label: 'Real song preview',
    match: (t) => !!(t && t.previewUrl),
    resolve: async (t) => ({
      url: t.previewUrl,
      headers: {},
      source: 'Real song · 30 s preview',
      quality: { codec: 'mp3', bitrate: 128000 },
    }),
  },
  {
    id: 'catalog',
    label: 'Zoitify catalog',
    match: () => true,
    resolve: async (t) => {
      const url = await resolveSrc(t)
      const cached = /^blob:/i.test(url)
      return { url, headers: {}, source: cached ? 'Offline copy' : 'Bundled catalog', quality: { codec: 'mp3', bitrate: 128000 } }
    },
  },
]

export function providerIds() {
  return PROVIDERS.map((p) => p.id)
}

// Resolve a track through the provider list. `exclude` holds provider ids that
// already failed for this track.
export async function resolvePlayable(track, opts = {}) {
  const exclude = new Set(opts.exclude || [])
  const errors = []
  for (const provider of PROVIDERS) {
    if (exclude.has(provider.id)) continue
    try {
      if (!provider.match(track)) continue
      // eslint-disable-next-line no-await-in-loop
      const res = await provider.resolve(track)
      if (res && res.url) return { ...res, provider: provider.id, headers: res.headers || {} }
      errors.push(`${provider.label}: no stream`)
    } catch (e) {
      errors.push(`${provider.label}: ${(e && e.message) || 'failed'}`)
    }
  }
  const err = new Error(errors.join(' | ') || 'No source could play this track')
  err.attempts = errors
  throw err
}

// Match key for "same song" checks: normalised title + first artist + rough duration bucket.
export function matchKey(track) {
  const clean = (v) =>
    String(v || '')
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const title = clean(track && track.title)
  const artist = clean(track && (track.artist || track.artists)).split(' ').slice(0, 3).join(' ')
  const dur = num(track && track.duration)
  const bucket = dur ? Math.round(dur / 10) : 0
  return `${title}|${artist}${bucket ? `|${bucket}` : ''}`
}

// Remove duplicates by id, videoId or match key. Keeps the first occurrence.
export function dedupeTracks(list) {
  const seenIds = new Set()
  const seenKeys = new Set()
  const out = []
  for (const t of list || []) {
    if (!t) continue
    const id = t.videoId || t.id
    const key = matchKey(t)
    if ((id && seenIds.has(id)) || seenKeys.has(key)) continue
    if (id) seenIds.add(id)
    seenKeys.add(key)
    out.push(t)
  }
  return out
}
