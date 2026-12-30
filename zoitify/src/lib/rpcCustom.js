// Kizzy-style RPC customization for Zoitify's Discord connection.
//
// BitChord ports KizzyRPC (dead8309/Kizzy) and sends: web-session identity,
// artwork mirrored through Discord external assets, activity type, details and
// state, large/small images and text, timestamps, a "Listening to" name, and up
// to two buttons (labels + metadata.button_urls + application_id).
//
// Zoitify reimplements that same protocol in JavaScript. It does not copy
// Kizzy or BitChord code. Artwork mirroring and buttons need a Discord
// Application ID (free to make at discord.com/developers/applications). Without
// one, the activity is still sent with text, timestamps and any asset keys.

export const RPC_PLACEHOLDERS = [
  '{title}', '{artist}', '{album}', '{quality}',
  '{song_name}', '{artist_name}', '{album_name}',
]

const TYPES = { listening: 2, playing: 0, watching: 3, competing: 5 }
const DISPLAY = { name: 0, state: 1, details: 2 }

export function defaultPreset(overrides = {}) {
  return {
    id: 'default',
    name: 'Default',
    appName: 'Zoitify',
    applicationId: '',
    activityType: 'listening',
    displayOn: 'details',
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
const isDigits = (v) => /^\d{17,20}$/.test(String(v || ''))

export function normalizePreset(raw, index = 0) {
  const p = raw && typeof raw === 'object' ? raw : {}
  const appId = str(p.applicationId, 32).replace(/\D/g, '')
  return defaultPreset({
    id: str(p.id, 40) || `preset-${index + 1}`,
    name: str(p.name, 40) || `Preset ${index + 1}`,
    appName: str(p.appName, 60) || 'Zoitify',
    applicationId: isDigits(appId) ? appId : '',
    activityType: TYPES[p.activityType] != null ? p.activityType : 'listening',
    displayOn: DISPLAY[p.displayOn] != null ? p.displayOn : 'details',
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
    button1Label: str(p.button1Label, 64),
    button1Url: str(p.button1Url, 512),
    button2Label: str(p.button2Label, 64),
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

// Replace placeholders. Both Zoitify names ({title}) and BitChord/Kizzy names
// ({song_name}, {artist_name}, {album_name}) work.
export function applyTemplate(tpl, data = {}) {
  const title = data.title || ''
  const artist = data.artist || ''
  const album = data.album || ''
  const map = {
    '{title}': title,
    '{artist}': artist,
    '{album}': album,
    '{song_name}': title,
    '{artist_name}': artist,
    '{album_name}': album,
    '{quality}': data.quality || '',
    '{app}': data.appName || 'Zoitify',
  }
  return String(tpl == null ? '' : tpl).replace(
    /\{(title|artist|album|song_name|artist_name|album_name|quality|app)\}/g,
    (m) => map[m] ?? m,
  )
}

const hasArtistToken = (t) => /\{(artist|artist_name)\}/.test(t)
const hasAlbumToken = (t) => /\{(album|album_name)\}/.test(t)

// Compose details/state from the preset and the current track.
export function composeRpcText(track = {}, presetInput) {
  const p = normalizePreset(presetInput || defaultPreset())
  const all = { title: track.title || '', artist: track.artist || '', album: track.album || '', quality: track.qualityLine || track.extra || '', appName: p.appName }
  const shown = {
    ...all,
    artist: p.showArtist ? all.artist : '',
    album: p.showAlbum ? all.album : '',
  }
  const detailsTpl = p.details || '{title}'
  let details = applyTemplate(detailsTpl, hasArtistToken(detailsTpl) || hasAlbumToken(detailsTpl) ? shown : all)
  const stateTpl = p.state
  let state
  if (!stateTpl || stateTpl === '{artist} · {album}') {
    // Default template respects the switches and drops empty parts.
    state = [p.showArtist ? all.artist : '', p.showAlbum ? all.album : ''].filter(Boolean).join(' · ')
  } else {
    state = applyTemplate(stateTpl, shown)
  }
  details = details.replace(/\s{2,}/g, ' ').trim().slice(0, 128)
  state = state.replace(/\s{2,}/g, ' ').trim().slice(0, 128)
  return { details, state }
}

// Discord drops an activity when a button label is not 1..32 characters, so
// labels are cut to 32 code points with an ellipsis (as Kizzy/BitChord do).
function buttonLabel(text, fallback, data) {
  const raw = applyTemplate(String(text || fallback || ''), data).trim() || fallback || ''
  const label = raw.trim()
  if (!label) return ''
  const points = Array.from(label)
  if (points.length <= 32) return label
  return points.slice(0, 31).join('').trimEnd() + '…'
}

function validUrl(u) {
  return /^https?:\/\/[^\s]+$/i.test(String(u || '').trim())
}

// Build the gateway activity for a track and a preset.
export function buildCustomActivity(track, presetInput) {
  if (!track || !track.title) return null
  const p = normalizePreset(presetInput || defaultPreset())
  const { details, state } = composeRpcText(track, p)
  const act = {
    name: p.appName || 'Zoitify',
    type: TYPES[p.activityType] != null ? TYPES[p.activityType] : 2,
    status_display_type: DISPLAY[p.displayOn] != null ? DISPLAY[p.displayOn] : 2,
    details,
    state: state || 'Listening on Zoitify',
  }
  const appId = isDigits(p.applicationId) ? p.applicationId : ''
  if (appId) act.application_id = appId

  const data = { title: track.title || '', artist: track.artist || '', album: track.album || '', appName: p.appName }
  const large = p.useTrackArt && track.coverUrl ? track.coverUrl : p.largeImage || ''
  const largeText = applyTemplate(p.largeText || '{album}', data).trim()
  const smallText = applyTemplate(p.smallText || '', data).trim()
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

  // Buttons: same shape as KizzyRPC. Requires the application id for Discord to
  // draw them. Invalid links are skipped so one bad button never drops the card.
  if (appId) {
    const buttons = []
    const urls = []
    const add = (label, fallback, url) => {
      const u = String(url || '').trim()
      if (!validUrl(u)) return
      const l = buttonLabel(label, fallback, data)
      if (!l || l.length > 32) return
      buttons.push(l)
      urls.push(u)
    }
    add(p.button1Label, '', p.button1Url)
    add(p.button2Label, '', p.button2Url)
    if (buttons.length) {
      act.buttons = buttons
      act.metadata = { button_urls: urls }
    }
  }
  return act
}

export function presetHasButtons(presetInput) {
  const p = normalizePreset(presetInput)
  return (clean(p.button1Label) && validUrl(p.button1Url)) || (clean(p.button2Label) && validUrl(p.button2Url))
}

export function presetNeedsAppId(presetInput) {
  const p = normalizePreset(presetInput)
  if (isDigits(p.applicationId)) return false
  return presetHasButtons(p) || (p.useTrackArt && true) || /^https?:\/\//i.test(p.largeImage) || /^https?:\/\//i.test(p.smallImage)
}

export function isValidApplicationId(v) {
  return isDigits(v)
}
