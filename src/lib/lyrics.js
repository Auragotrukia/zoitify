// Synced lyrics lookup for streams that do not bring their own lyrics
// (YouTube Music / add-on tracks), using the public LRCLIB database
// (https://lrclib.net). The request sends only the song title and artist.
// Lyrics are cached in memory and in localStorage. If nothing is found the
// player simply shows "No lyrics for this track".

const CACHE_KEY = 'zoitify:lyrics:v1'
const mem = new Map()
let stored = null

function loadStored() {
  if (stored) return stored
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    stored = raw ? JSON.parse(raw) || {} : {}
  } catch (e) {
    stored = {}
  }
  return stored
}

function saveStored() {
  try {
    const entries = Object.entries(loadStored())
    // Keep the cache small: newest 60 tracks only.
    const trimmed = entries.slice(-60)
    stored = Object.fromEntries(trimmed)
    localStorage.setItem(CACHE_KEY, JSON.stringify(stored))
  } catch (e) {
    /* storage is optional */
  }
}

const cleanTitle = (s) =>
  String(s || '')
    .replace(/\((?:official|lyric|lyrics|audio|video|visualizer|music video|mv|hd|4k)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const cleanArtist = (s) =>
  String(s || '')
    .split(/,|&|feat\.|ft\./i)[0]
    .replace(/\s+/g, ' ')
    .trim()

// [mm:ss.xx] lines -> [{ at, text }] where "at" is a fraction of the track.
// The app's lyric view (and the bundled catalog) uses fractions, so seconds
// from LRC are divided by the track duration.
export function parseLrc(text, duration) {
  const rows = []
  const lines = String(text || '').split(/\r?\n/)
  for (const line of lines) {
    const stamps = []
    const re = /\[(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g
    let m
    while ((m = re.exec(line))) {
      stamps.push(Number(m[1]) * 60 + Number(m[2]))
    }
    const words = line.replace(/\[[^\]]*\]/g, '').replace(/<[^>]*>/g, '').trim()
    if (!words || !stamps.length) continue
    stamps.forEach((sec) => rows.push({ sec, text: words }))
  }
  rows.sort((a, b) => a.sec - b.sec)
  if (!rows.length) return []
  const total = Number(duration) > 0 ? Number(duration) : rows[rows.length - 1].sec + 4
  return rows.map((r) => ({ at: Math.min(0.995, Math.max(0, r.sec / total)), text: r.text }))
}

function parsePlain(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!lines.length) return []
  const n = lines.length
  return lines.map((text, i) => ({ at: 0.06 + (0.84 * i) / Math.max(1, n - 1), text }))
}

function pickBest(list, duration) {
  const arr = (Array.isArray(list) ? list : []).filter((x) => x && x.syncedLyrics)
  if (!arr.length) return null
  const dur = Number(duration) || 0
  if (dur > 0) {
    arr.sort((a, b) => Math.abs((a.duration || 0) - dur) - Math.abs((b.duration || 0) - dur))
  }
  return arr[0]
}

export async function fetchLyrics(track) {
  if (!track || !track.title) return []
  const id = track.id || `${track.videoId || ''}:${track.title}`
  if (mem.has(id)) return mem.get(id)
  const saved = loadStored()
  if (Array.isArray(saved[id])) {
    mem.set(id, saved[id])
    return saved[id]
  }
  const title = cleanTitle(track.title)
  const artist = cleanArtist(track.artist || '')
  const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`
  let lines = []
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null
    const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: 'application/json' } })
    if (timer) clearTimeout(timer)
    if (res.ok) {
      const data = await res.json()
      const best = pickBest(data, track.duration)
      if (best) {
        lines = parseLrc(best.syncedLyrics, track.duration || best.duration)
        if (!lines.length) lines = parsePlain(best.plainLyrics)
      }
    }
  } catch (e) {
    lines = []
  }
  if (lines.length) {
    mem.set(id, lines)
    const cur = loadStored()
    cur[id] = lines
    stored = cur
    saveStored()
  }
  return lines
}
