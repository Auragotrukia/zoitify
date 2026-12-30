// Real songs for the browser build.
//
// In the Android app, real songs come from YouTube Music through InnerTubeX.
// In a normal browser, YouTube's InnerTube endpoint refuses direct calls, so
// the web build uses the public Deezer catalog (JSONP, no key) for real song
// titles, artists, covers and 30-second preview streams. Android does not use
// this file.

const API = 'https://api.deezer.com'
let seq = 0

function jsonp(path, params) {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      reject(new Error('No browser'))
      return
    }
    const cb = `__zoitify_dz_${Date.now().toString(36)}_${++seq}`
    const q = new URLSearchParams({ ...params, output: 'jsonp', callback: cb })
    const script = document.createElement('script')
    let done = false
    const finish = (fn, value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        delete window[cb]
      } catch (e) {
        window[cb] = undefined
      }
      script.remove()
      fn(value)
    }
    const timer = setTimeout(() => finish(reject, new Error('Real songs took too long to load')), 10000)
    window[cb] = (data) => {
      if (data && data.error) finish(reject, new Error(data.error.message || 'Music catalog refused the request'))
      else finish(resolve, data)
    }
    script.onerror = () => finish(reject, new Error('Could not reach the music catalog'))
    script.src = `${API}${path}?${q.toString()}`
    document.head.appendChild(script)
  })
}

function mapReal(t) {
  if (!t || !t.title) return null
  const album = t.album || {}
  return {
    id: `dz:${t.id}`,
    dzId: t.id,
    title: t.title,
    artist: (t.artist && t.artist.name) || 'Unknown artist',
    album: album.title || '',
    cover: album.cover_medium || album.cover_big || album.cover || (t.artist && t.artist.picture_medium) || '',
    duration: Number(t.duration) || 0,
    previewUrl: t.preview || '',
    isReal: true,
    realSource: 'Deezer',
    albumId: null,
    artistId: null,
    lyrics: [],
  }
}

export async function fetchRealChart(limit = 12) {
  const data = await jsonp('/chart/0/tracks', { limit })
  return ((data && data.data) || []).map(mapReal).filter(Boolean)
}

export async function searchRealSongs(query, limit = 20) {
  const q = String(query || '').trim()
  if (!q) return []
  const data = await jsonp('/search', { q, limit })
  return ((data && data.data) || []).map(mapReal).filter(Boolean)
}
