// Bridge to the Android native layer (Kotlin):
//  - ZoitifyNative.playback: Media3 / ExoPlayer background playback
//  - ZoitifyNative.innertube*: InnerTubeX search and stream resolution
// On the web these functions are unavailable and the app falls back to HTML audio.

import { Capacitor, registerPlugin } from '@capacitor/core'

export const ZoitifyNative = registerPlugin('ZoitifyNative')

export function hasNativePlayback() {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch (e) {
    return false
  }
}

const handlers = { state: null, ended: null, error: null, next: null, prev: null }
let bound = false

// handlers: { state(s), ended(), error(e), next(), prev() }
export async function bindNativeEvents(next) {
  Object.assign(handlers, next || {})
  if (bound || !hasNativePlayback()) return
  bound = true
  for (const name of Object.keys(handlers)) {
    try {
      const p = ZoitifyNative.addListener(name, (data) => {
        const fn = handlers[name]
        if (fn) fn(data || {})
      })
      if (p && p.catch) p.catch(() => {})
    } catch (e) {
      /* listener not available */
    }
  }
}

// InnerTubeX: YouTube Music search. Returns [{ videoId, title, artists, album, duration, thumbnail }]
export async function nativeSearch(query, limit = 20) {
  if (!hasNativePlayback()) throw new Error('YouTube Music search needs the Android app (InnerTubeX)')
  const res = await ZoitifyNative.innertubeSearch({ query, limit })
  return (res && res.results) || []
}

// InnerTubeX: resolve a YouTube video id to a playable audio stream.
// Returns { url, headers, kind, mimeType, codecs, bitrate, sampleRate, client, source }
export async function nativeResolve(videoId) {
  if (!hasNativePlayback()) throw new Error('InnerTubeX stream resolution needs the Android app')
  return ZoitifyNative.innertubeResolve({ videoId })
}

// ABI of the installed APK, read from the small native library.
export async function nativeAbiInfo() {
  if (!hasNativePlayback()) return { abi: 'web' }
  try {
    return await ZoitifyNative.nativeAbi()
  } catch (e) {
    return { abi: 'unknown' }
  }
}

// In-app Discord sign-in (Android only). Opens the real discord.com/login page in
// a native WebView, watches the page until sign-in finishes, and returns the
// account token. Same method BitChord uses. The token is returned to this app
// only and is never sent anywhere except Discord.
export async function discordInAppLogin() {
  if (!hasNativePlayback()) {
    const err = new Error('In-app Discord sign-in needs the Android app. On the web, paste a token instead.')
    err.unsupported = true
    throw err
  }
  try {
    const res = await ZoitifyNative.discordLogin()
    const token = (res && res.token) || ''
    if (!token) throw new Error('Discord did not return a token. Try again.')
    return token
  } catch (e) {
    const msg = (e && e.message) || ''
    if (/cancel/i.test(msg)) {
      const err = new Error('Discord sign-in cancelled')
      err.cancelled = true
      throw err
    }
    throw new Error(msg || 'Discord sign-in failed')
  }
}

// Forgets the Discord cookies and web storage kept by the in-app login WebView.
export async function clearDiscordWebSession() {
  if (!hasNativePlayback()) return
  try {
    await ZoitifyNative.discordClearWebSession()
  } catch (e) {
    /* nothing to clear */
  }
}
