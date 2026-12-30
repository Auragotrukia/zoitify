// Zoitify service worker: keeps the app shell and downloaded media available
// when the network is down. Registered in production builds only.

const SHELL_CACHE = 'zoitify-shell-v1'
const SHELL_FILES = ['/', '/index.html', '/icon.svg', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => Promise.all(SHELL_FILES.map((url) => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
      .catch(() => {}),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('zoitify-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim())
      .catch(() => {}),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  let url
  try {
    url = new URL(req.url)
  } catch (e) {
    return
  }
  if (url.origin !== self.location.origin) return

  // Pages: network first, cached shell as the offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => {})
          }
          return res
        })
        .catch(() => caches.match('/index.html').then((hit) => hit || caches.match('/'))),
    )
    return
  }

  // Built assets: cache first, they are content-hashed.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res && res.ok) {
              const copy = res.clone()
              caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy)).catch(() => {})
            }
            return res
          }),
      ),
    )
    return
  }

  // Music and covers: network first; downloaded tracks live in the media cache.
  if (url.pathname.startsWith('/music/') || url.pathname.startsWith('/covers/')) {
    event.respondWith(
      fetch(req)
        .then((res) => res)
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((hit) => hit || Response.error()),
        ),
    )
  }
})
