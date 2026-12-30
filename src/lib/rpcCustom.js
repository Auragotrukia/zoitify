// Kizzy-style RPC customization for Zoitify's own Discord connection.
//
// Kizzy (github.com/dead8309/Kizzy) is a separate Kotlin app. It has no public
// API, service, content provider or broadcast that another app can call, so
// Zoitify cannot "connect to Kizzy". It does use the same kind of Discord
// gateway presence and the same customization fields Kizzy offers: app name,
// details, state, large/small artwork, artwork text, timestamps and presets.
//
// Discord does not show buttons on account (user token) connections. The
// button fields are kept in a preset for compatibility, but the app says they
// are not sent and does not show them in the live preview.

export const RPC_PLACEHOLDERS = ['{title}', '{artist}', '{album}', '{quality}', '{app}']

export function defaultPreset(overrides = {}) {
  return {
    id: 'default',
    name: 'Default',
    appName: 'Zoitify',
    details: '{title}',
    state: '{artist} · {album}',
    largeImage: '',
    largeText: '{album}',
    smallImage: '',
    smallText: '',
    showArtist: true,
    showAlbum: true,
    showElapsed: true,
    showRemaining: false,
    useTrackArt: true,
    button1Label: '',
    button1Url: '',
    button2Label: '',
    button2Url: '',
    ...overrides,
  }
}

export function defaultRpcConfig() {
  return { activePresetId: 'default', presets: [defaultPreset()] }
}

const str = (v, max = 128) => (v == null ? '' : String(v).trim().slice(0, max))
const clean = (v) => Boolean(v)

export function normalizePreset(raw, index = 0) {
  const p = raw && typeof raw === 'object' ? raw : {}
  return defaultPreset({
    id: str(p.id, 40) || `preset-${index + 1}`,
    name: str(p.name, 40) || `Preset ${index + 1}`,
    appName: str(p.appName, 60) || 'Zoitify',
    details: str(p.details, 128),
    state: str(p.state, 128),
    largeImage: str(p.largeImage, 600),
    largeText: str(p.largeText, 128),
    smallImage: str(p.smallImage, 600),
    smallText: str(p.smallText, 128),
    showArtist: p.showArtist !== false,
    showAlbum: p.showAlbum !== false,
    showElapsed: p.showElapsed !== false,
    showRemaining: !!p.showRemaining,
    useTrackArt: p.useTrackArt !== false,
    button1Label: str(p.button1Label, 32),
    button1Url: str(p.button1Url, 512),
    button2Label: str(p.button2Label, 32),
    button2Url: str(p.button2Url, 512),
  })
}

export function normalizeRpcConfig(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  let presets = Array.isArray(r.presets) ? r.presets.map(normalizePreset) : []
  if (!presets.length) presets = [defaultPreset()]
  const ids = new Set()
  presets = presets.map((p, i) => {
    if (ids.has(p.id)) return { ...p, id: `${p.id}-${i + 1}` }
    ids.add(p.id)
    return p
  })
  const activePresetId = presets.some((p) => p.id === r.activePresetId) ? r.activePresetId : presets[0].id
  return { activePresetId, presets }
}

export function activePreset(rpc) {
  const cfg = normalizeRpcConfig(rpc)
  return cfg.presets.find((p) => p.id === cfg.activePresetId) || cfg.presets[0]
}

// Replace {title}, {artist}, {album}, {quality}, {app}. Unknown tokens stay.
export function applyTemplate(tpl, data = {}) {
  const map = {
    '{title}': data.title || '',
    '{artist}': data.artist || '',
    '{album}': data.album || '',
    '{quality}': data.quality || '',
    '{app}': data.appName || 'Zoitify',
  }
  return String(tpl == null ? '' : tpl).replace(/\{(title|artist|album|quality|app)\}/g, (m) => map[m] ?? m)
}

// Compose details/state from the preset and the current track.
export function composeRpcText(track = {}, presetInput) {
  const p = normalizePreset(presetInput || defaultPreset())
  const data = {
    title: track.title || '',
    artist: p.showArtist ? track.artist || '' : '',
    album: p.showAlbum ? track.album || '' : '',
    quality: p.showArtist || p.showAlbum ? track.extra || '' : track.extra || '',
    appName: p.appName,
  }
  const dataForTemplate = { ...data, artist: track.artist || '', album: track.album || '' }
  let details = applyTemplate(p.details || '{title}', dataForTemplate)
  let state = applyTemplate(p.state || '{artist} · {album}', dataForTemplate)
  if (p.state === '{artist} · {album}' || p.state === '') {
    // Default template respects the show/hide switches and drops empty parts.
    state = [data.artist, data.album, track.qualityLine ? track.qualityLine : ''].filter(Boolean).join(' · ')
  }
  if (!p.showArtist && p.state.includes('{artist}')) state = state.replace(track.artist || '', '').replace(/^ · | · $/g, '').replace(' ·  · ', ' · ')
  if (!p.showAlbum && p.state.includes('{album}')) state = state.replace(track.album || '', '').replace(/^ · | · $/g, '').replace(' ·  · ', ' · ')
  details = details.trim().slice(0, 128)
  state = state.trim().slice(0, 128)
  return { details, state }
}

// Build a Discord gateway activity from a track and a preset.
export function buildCustomActivity(track, presetInput) {
  if (!track || !track.title) return null
  const p = normalizePreset(presetInput || defaultPreset())
  const { details, state } = composeRpcText(track, p)
  const act = {
    name: p.appName || 'Zoitify',
    type: 2,
    details,
    state: state || 'Listening on Zoitify',
  }
  const large = p.useTrackArt && track.coverUrl ? track.coverUrl : p.largeImage || ''
  const largeText = applyTemplate(p.largeText || '{album}', { title: track.title, artist: track.artist, album: track.album || track.title }).trim()
  const smallText = applyTemplate(p.smallText || '', { title: track.title, artist: track.artist, album: track.album || '' }).trim()
  if (large || p.smallImage) {
    act.assets = {}
    if (large) act.assets.large_image = large
    if (largeText) act.assets.large_text = largeText.slice(0, 128)
    if (p.smallImage) act.assets.small_image = p.smallImage
    if (smallText) act.assets.small_text = smallText.slice(0, 128)
  }
  const dur = Number(track.duration) || 0
  const pos = Math.max(0, Math.min(Number(track.position) || 0, dur || Number.MAX_SAFE_INTEGER))
  if (dur > 0 && track.isPlaying && (p.showElapsed || p.showRemaining)) {
    const now = Date.now()
    act.timestamps = {}
    if (p.showElapsed) act.timestamps.start = Math.round(now - pos * 1000)
    if (p.showRemaining) act.timestamps.end = Math.round(now + (dur - pos) * 1000)
  }
  // Buttons are not rendered by Discord for account connections. Not sent.
  return act
}

export function presetHasButtons(presetInput) {
  const p = normalizePreset(presetInput)
  return clean(p.button1Label) || clean(p.button2Label)
}
