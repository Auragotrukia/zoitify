// Client for the local Discord Rich Presence bridge (bridge/presence-bridge.mjs).
// The bridge talks to the Discord desktop app over its local socket; the web
// app can only reach that socket through the bridge.

const trim = (url) => String(url || 'http://127.0.0.1:8765').replace(/\/+$/, '')

async function request(url, path, options = {}, ms = 2500) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(`${trim(url)}${path}`, { ...options, signal: ctrl.signal })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, status: res.status, ...data }
  } catch (e) {
    return { ok: false, offline: true, error: 'Presence bridge is not running' }
  } finally {
    clearTimeout(timer)
  }
}

export function bridgeStatus(url) {
  return request(url, '/status', { method: 'GET' }, 2200)
}

export function pushPresence(url, clientId, activity) {
  return request(url, '/presence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, activity }),
  })
}

export function clearPresence(url, clientId) {
  return request(url, '/clear', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId }),
  })
}
