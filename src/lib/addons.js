// Add-ons add extra playable songs from stream URLs (for example public
// domain music on the Internet Archive, or lossless / hi-res streams from a
// provider you trust). An add-on is a small JSON manifest. Streams must allow
// cross-origin playback (CORS) on the web, because the player runs the audio
// through its equalizer graph. On Android, remote streams play in Media3.

import { httpJson } from './http'

const KEY = 'zoitify:addons:v1'

// Add-on interface version supported by this app. See docs/ADDONS.md.
export const ADDON_API_VERSION = 2

// Add-on categories. "module" says what part of the app an add-on feeds.
// Only the "tracks" capability plays audio today; the other modules are
// reserved names in the SDK (docs/ADDONS.md) and are shown as declared only.
export const ADDON_CATEGORIES = ['streaming', 'metadata', 'lyrics', 'artwork', 'discovery', 'scrobbling', 'playback', 'other']
export const APP_VERSION = '3.4.0'

// Compare dotted versions ("1.2.0" > "1.10.0" is false): returns -1, 0 or 1.
export function compareVersions(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const pb = String(b || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0
    const y = pb[i] || 0
    if (x > y) return 1
    if (x < y) return -1
  }
  return 0
}

export const SAMPLE_ADDON = {
  id: 'archive-gems',
  name: 'Archive Gems',
  version: '1.0.0',
  developer: 'Zoitify',
  category: 'streaming',
  description: 'Public music from the Internet Archive. Free Culture audio, streamed straight from archive.org.',
  capabilities: ['tracks'],
  permissions: ['network:archive.org'],
  tracks: [
    {
      title: 'Indian ghost train (for Maurice Blanchot)',
      artist: 'Harps of Fuschia Kalmia / Delphine Dora',
      album: 'Le Devenir Animal',
      duration: 192,
      src: 'https://archive.org/download/Le_Devenir-Animal-5522/Harps_of_Fuschia_Kalmia__Delphine_Dora_-_02_-_Indian_ghost_train_for_Maurice_Blanchot.mp3',
    },
    {
      title: 'I, garbageland',
      artist: 'U Can Unlearn Guitar',
      album: 'garbagland',
      duration: 151,
      src: 'https://archive.org/download/garbagland-5039/U_Can_Unlearn_Guitar_-_09_-_I_garbageland.mp3',
    },
  ],
}

export const ADDON_EXAMPLE = JSON.stringify(
  {
    id: 'my-addon',
    name: 'My Add-on',
    version: '1.0.0',
    description: 'My own stream list',
    tracks: [
      {
        title: 'Song name',
        artist: 'Artist',
        album: 'Album',
        duration: 180,
        src: 'https://example.com/song.flac',
        codec: 'FLAC',
        bitDepth: 24,
        sampleRate: 96000,
        channels: 2,
        lossless: true,
      },
    ],
  },
  null,
  2,
)

const positive = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0)
const str = (v, max = 200) => (v == null ? '' : String(v).trim().slice(0, max))
const slug = (v) =>
  str(v, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'addon'

export function normalizeManifest(input) {
  let data = input
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch (e) {
      throw new Error('That is not valid JSON')
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('An add-on must be a JSON object')
  const name = str(data.name, 60)
  if (!name) throw new Error('The add-on needs a "name"')
  // Compatibility checks: an add-on must not be newer than the interface we support.
  const apiVersion = Number.isFinite(Number(data.apiVersion)) ? Math.max(1, Math.trunc(Number(data.apiVersion))) : 1
  if (apiVersion > ADDON_API_VERSION) {
    throw new Error(`This add-on needs add-on API v${apiVersion}, but this app supports v${ADDON_API_VERSION}. Update Zoitify to install it.`)
  }
  const minAppVersion = str(data.minAppVersion, 20)
  if (minAppVersion && compareVersions(APP_VERSION, minAppVersion) < 0) {
    throw new Error(`This add-on needs Zoitify ${minAppVersion} or newer. Update Zoitify to install it.`)
  }
  if (!Array.isArray(data.tracks) || !data.tracks.length) throw new Error('The add-on needs a non-empty "tracks" list')
  if (data.tracks.length > 500) throw new Error('An add-on can hold at most 500 tracks')
  const tracks = []
  data.tracks.forEach((t, i) => {
    if (!t || typeof t !== 'object') return
    const src = str(t.src, 2000)
    if (!/^https?:\/\//i.test(src)) return
    const title = str(t.title, 160) || `Track ${i + 1}`
    const artist = str(t.artist, 120) || 'Add-on'
    // Audio quality is declared by the add-on. The app shows these values as
    // declared metadata and never upgrades a stream to a better label by itself.
    const codec = str(t.codec || t.aCodec, 24)
    const container = str(t.container, 12)
    const bitrate = positive(t.bitrate)
    const sampleRate = positive(t.sampleRate)
    const bitDepth = positive(t.bitDepth)
    const channels = positive(t.channels)
    const lossless = t.lossless === true || /flac|alac|wav|pcm|ape|dsd/i.test(`${codec} ${container}`)
    const hires = t.hires === true || sampleRate > 48000 || bitDepth > 16
    const dolbyAtmos = t.dolbyAtmos === true
    const hasQuality = !!(codec || container || bitrate || sampleRate || bitDepth || channels || lossless || dolbyAtmos)
    tracks.push({
      title,
      artist,
      album: str(t.album, 120),
      src,
      duration: Number.isFinite(Number(t.duration)) && Number(t.duration) > 0 ? Number(t.duration) : 0,
      cover: /^https?:\/\//i.test(str(t.cover, 1000)) ? str(t.cover, 1000) : '',
      quality: hasQuality
        ? { codec, container, bitrate, sampleRate, bitDepth, channels, lossless, hires, dolbyAtmos, declared: true }
        : null,
    })
  })
  if (!tracks.length) throw new Error('No playable tracks found. Each track needs an http(s) "src".')
  const list = (v, max = 8) => (Array.isArray(v) ? v.map((x) => str(x, 40)).filter(Boolean).slice(0, max) : [])
  return {
    id: slug(data.id || name),
    name,
    version: str(data.version, 20) || '1.0.0',
    description: str(data.description, 300),
    apiVersion,
    minAppVersion,
    developer: str(data.developer || data.author, 60),
    category: ADDON_CATEGORIES.includes(str(data.category, 20)) ? str(data.category, 20) : 'other',
    // What the add-on provides. "tracks" is the only capability implemented today.
    capabilities: list(data.capabilities, 8) .length ? list(data.capabilities, 8) : ['tracks'],
    // What the add-on asks for. Declarative add-ons cannot run code, so this is informational.
    permissions: list(data.permissions, 8),
    homepage: /^https?:\/\//i.test(str(data.homepage, 500)) ? str(data.homepage, 500) : '',
    // Optional link to a newer add-on JSON. Updates are only installed after the user confirms.
    updateUrl: /^https?:\/\//i.test(str(data.updateUrl, 500)) ? str(data.updateUrl, 500) : '',
    tracks,
  }
}

// Fetch an add-on's update link and compare versions. Does not install anything.
export async function checkAddonUpdate(addon) {
  const url = str(addon && addon.updateUrl, 500)
  if (!/^https?:\/\//i.test(url)) throw new Error('This add-on has no update link')
  const manifest = await fetchManifest(url)
  if (manifest.id !== addon.id) throw new Error('The update link points to a different add-on')
  const available = compareVersions(manifest.version, addon.version) > 0
  return { available, manifest }
}

export async function fetchManifest(url) {
  const clean = str(url, 2000)
  if (!/^https?:\/\//i.test(clean)) throw new Error('Enter a full http(s) link to an add-on JSON file')
  const r = await httpJson(clean)
  if (!r.ok) throw new Error(r.error || 'Could not download that add-on')
  return normalizeManifest(r.data)
}

export function loadAddons() {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? JSON.parse(raw) : []
    if (!Array.isArray(list)) return []
    return list
      .filter((a) => a && typeof a.id === 'string' && Array.isArray(a.tracks))
      .map((a) => ({ ...a, enabled: a.enabled !== false }))
  } catch (e) {
    return []
  }
}

export function saveAddons(addons) {
  try {
    localStorage.setItem(KEY, JSON.stringify(addons))
  } catch (e) {
    /* storage can be full: add-ons still work in memory */
  }
}

// Install or replace an add-on by id. Returns the new list.
export function installAddon(list, manifest) {
  const next = { ...manifest, enabled: true, installedAt: Date.now() }
  return [...list.filter((a) => a.id !== next.id), next]
}

export function enabledAddonTracks(addons) {
  const out = []
  ;(addons || []).forEach((a) => {
    if (!a || a.enabled === false) return
    ;(a.tracks || []).forEach((t, i) => {
      out.push({
        id: `addon:${a.id}:${i}`,
        title: t.title,
        artist: t.artist,
        album: t.album || a.name,
        duration: t.duration || 0,
        src: t.src,
        cover: t.cover || '',
        quality: t.quality || null,
        albumId: null,
        artistId: null,
        isAddon: true,
        addonId: a.id,
        addonName: a.name,
        lyrics: [],
      })
    })
  })
  return out
}
