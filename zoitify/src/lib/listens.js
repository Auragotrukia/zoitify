// Listening history helpers: when a play counts, and how to turn listens into stats.

import { tracks } from '../data/catalog'

export const HISTORY_LIMIT = 600

// A play counts as a listen when it reaches half the track (or 4 minutes),
// like Last.fm and ListenBrainz ask. Very short clips use 60% instead.
export function listenThreshold(duration) {
  if (!duration || !isFinite(duration) || duration <= 0) return 15
  if (duration <= 30) return duration * 0.6
  return Math.min(duration * 0.5, 240)
}

export function canScrobble(duration) {
  return !!duration && duration > 30
}

const startOfDay = (ts) => {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function periodStart(period, now = Date.now()) {
  if (period === 'month') return now - 28 * 86400000
  if (period === 'year') {
    const d = new Date(now)
    return new Date(d.getFullYear(), 0, 1).getTime()
  }
  return 0
}

function rank(map, keyOf) {
  return Array.from(map.entries())
    .sort((a, b) => b[1].plays - a[1].plays || b[1].ms - a[1].ms)
    .map(([id, v]) => ({ id, plays: v.plays, ms: v.ms }))
}

export function buildStats(history, byId, period = 'all', now = Date.now()) {
  const from = periodStart(period, now)
  const listens = (history || []).filter((h) => h && h.at >= from)
  const byTrack = new Map()
  const byArtist = new Map()
  const byAlbum = new Map()
  let ms = 0
  let plays = 0
  let firstAt = null

  for (const h of listens) {
    const t = byId[h.trackId]
    if (!t) continue
    const dur = isFinite(h.ms) && h.ms > 0 ? h.ms : (t.duration || 0) * 1000
    plays += 1
    ms += dur
    if (firstAt == null || h.at < firstAt) firstAt = h.at

    const tt = byTrack.get(t.id) || { plays: 0, ms: 0 }
    tt.plays += 1
    tt.ms += dur
    byTrack.set(t.id, tt)

    if (t.artistId) {
      const aa = byArtist.get(t.artistId) || { plays: 0, ms: 0 }
      aa.plays += 1
      aa.ms += dur
      byArtist.set(t.artistId, aa)
    }
    if (t.albumId) {
      const al = byAlbum.get(t.albumId) || { plays: 0, ms: 0 }
      al.plays += 1
      al.ms += dur
      byAlbum.set(t.albumId, al)
    }
  }

  return {
    plays,
    ms,
    minutes: Math.round(ms / 60000),
    uniqueTracks: byTrack.size,
    uniqueArtists: byArtist.size,
    firstAt,
    topTracks: rank(byTrack),
    topArtists: rank(byArtist),
    topAlbums: rank(byAlbum),
  }
}

// Plays per day for the last `days` days, oldest first.
export function dailyActivity(history, days = 14, now = Date.now()) {
  const today = startOfDay(now)
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const dayStart = today - i * 86400000
    const dayEnd = dayStart + 86400000
    const count = (history || []).filter((h) => h.at >= dayStart && h.at < dayEnd).length
    out.push({ day: dayStart, count })
  }
  return out
}

// Top Picks: tracks from the artists you play and like most, rotated each day.
export function topPicks(history, liked, byId, limit = 8, now = Date.now()) {
  const scores = new Map()
  for (const h of history || []) {
    const t = byId[h.trackId]
    if (t && t.artistId) scores.set(t.artistId, (scores.get(t.artistId) || 0) + 3)
  }
  for (const id of liked || []) {
    const t = byId[id]
    if (t && t.artistId) scores.set(t.artistId, (scores.get(t.artistId) || 0) + 2)
  }
  const daySeed = Math.floor(now / 86400000)
  const heard = new Map()
  for (const h of (history || []).slice(0, 40)) heard.set(h.trackId, (heard.get(h.trackId) || 0) + 1)

  const scored = tracks
    .filter((t) => !t.isLocal)
    .map((t) => {
      const artistScore = scores.get(t.artistId) || 0
      const likeScore = (liked || []).includes(t.id) ? 1 : 0
      // Small stable rotation key so the shelf changes from day to day.
      const rotate = ((t.id.charCodeAt(0) * 31 + t.id.charCodeAt(t.id.length - 1) * 17 + daySeed * 13) % 97) / 97
      const fatigue = (heard.get(t.id) || 0) * 0.35
      return { t, score: artistScore + likeScore * 1.5 + rotate - fatigue }
    })
    .sort((a, b) => b.score - a.score)

  if (!scores.size) {
    // No taste data yet: start with liked songs, then fill from the catalog.
    const first = (liked || []).map((id) => byId[id]).filter((t) => t && !t.isLocal)
    const rest = tracks.filter((t) => !first.some((f) => f.id === t.id))
    return [...first, ...rest].slice(0, limit).map((t) => t.id)
  }
  return scored.slice(0, limit).map((x) => x.t.id)
}

export function mostPlayed(history, byId, limit = 6) {
  return buildStats(history, byId, 'all').topTracks.slice(0, limit).map((x) => byId[x.id]).filter(Boolean)
}
