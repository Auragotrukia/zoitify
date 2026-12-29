// Small HTTP helper. On Android (Capacitor) requests go through the native
// HTTP bridge so third-party APIs without CORS headers still work. On the web
// it uses normal fetch and is limited by CORS.

import { Capacitor, CapacitorHttp } from '@capacitor/core'

export function isNative() {
  try {
    return Capacitor.isNativePlatform()
  } catch (e) {
    return false
  }
}

// Open a link outside the app. On Android the system browser (or the matching
// native app, such as Spotify) handles it.
export function openExternal(url) {
  try {
    if (isNative()) {
      // Capacitor sends any non-app URL to Android's system browser / matching app.
      window.location.href = url
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  } catch (e) {
    try {
      window.location.href = url
    } catch (err) {
      /* ignore */
    }
  }
}

export async function httpJson(url, opts = {}) {
  const { method = 'GET', headers = {}, body, form, timeout = 15000 } = opts

  if (isNative()) {
    const finalHeaders = { ...headers }
    let data
    if (form) {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/x-www-form-urlencoded'
      data = new URLSearchParams(form).toString()
    } else if (body !== undefined) {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json'
      data = body
    }
    try {
      const res = await CapacitorHttp.request({
        url,
        method,
        headers: finalHeaders,
        data,
        connectTimeout: timeout,
        readTimeout: timeout,
      })
      let parsed = res.data
      if (typeof parsed === 'string') {
        try {
          parsed = parsed ? JSON.parse(parsed) : null
        } catch (e) {
          /* keep the text */
        }
      }
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status || 0,
        data: parsed,
        error: res.status >= 400 ? `HTTP ${res.status}` : '',
        native: true,
      }
    } catch (e) {
      return { ok: false, status: 0, data: null, error: (e && e.message) || 'Network request failed', native: true }
    }
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeout)
  try {
    const finalHeaders = { ...headers }
    let payload
    if (form) {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/x-www-form-urlencoded'
      payload = new URLSearchParams(form).toString()
    } else if (body !== undefined) {
      finalHeaders['Content-Type'] = finalHeaders['Content-Type'] || 'application/json'
      payload = JSON.stringify(body)
    }
    const res = await fetch(url, { method, headers: finalHeaders, body: payload, signal: ctrl.signal })
    const text = await res.text()
    let data = text
    try {
      data = text ? JSON.parse(text) : null
    } catch (e) {
      /* keep the text */
    }
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: res.ok ? '' : `HTTP ${res.status}`,
      native: false,
    }
  } catch (e) {
    const aborted = e && e.name === 'AbortError'
    return {
      ok: false,
      status: 0,
      data: null,
      error: aborted ? 'Request timed out' : 'Network request failed (blocked by CORS or offline)',
      native: false,
    }
  } finally {
    clearTimeout(timer)
  }
}
