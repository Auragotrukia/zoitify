import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Icon from './Icons'
import IntegrationsPanel from './IntegrationsPanel'
import AddonsPanel from './AddonsPanel'
import { DiscordAuthPage, SpotifyAuthPage, YouTubeMusicAuthPage } from './AccountAuth'
import RpcCustomizePage from './RpcCustomize'
import { getSpotify, subscribeSpotify } from '../lib/spotify'
import { getUserIdentity, resizeImageFile } from '../lib/identity'
import { EQ_BANDS, EQ_PRESETS } from '../lib/audio'
import { formatTime } from '../data/catalog'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]
const SLEEP_CHOICES = [5, 15, 30, 45, 60]
const TABS = [
  { id: 'profile', label: 'Profile', icon: 'sliders' },
  { id: 'sound', label: 'Playback', icon: 'note' },
  { id: 'look', label: 'Appearance', icon: 'palette' },
  { id: 'connect', label: 'Integrations', icon: 'link' },
  { id: 'addons', label: 'Add-ons', icon: 'puzzle' },
  { id: 'data', label: 'Privacy', icon: 'lock' },
  { id: 'about', label: 'About', icon: 'note' },
  { id: 'discord', label: 'Discord RPC', icon: 'discord' },
  { id: 'spotify', label: 'Spotify', icon: 'note' },
  { id: 'player', label: 'Player', icon: 'note' },
  { id: 'rpc', label: 'RPC customization', icon: 'discord' },
  { id: 'youtube', label: 'YouTube Music', icon: 'note' },
]
const HUB_ROWS = [
  { tab: 'look', label: 'Appearance', sub: 'Theme, accent, player style', icon: 'palette', tone: 'violet' },
  { tab: 'player', label: 'Player', sub: 'Layout, artwork size, speed', icon: 'note', tone: 'green' },
  { tab: 'sound', label: 'Playback & audio', sub: 'Equalizer, crossfade, quality', icon: 'sliders', tone: 'blue' },
  { tab: 'connect', label: 'Integrations', sub: 'Discord, Spotify, Last.fm, ListenBrainz', icon: 'link', tone: 'blue' },
  { tab: 'discord', label: 'Discord RPC', sub: 'Connection and presence', icon: 'discord', tone: 'violet' },
  { tab: 'spotify', label: 'Spotify', sub: 'Login, library, send listens', icon: 'note', tone: 'green' },
  { tab: 'youtube', label: 'YouTube Music', sub: 'InnerTubeX status and limits', icon: 'note', tone: 'pink' },
  { tab: 'addons', label: 'Add-ons', sub: 'Installed add-ons, install, update', icon: 'puzzle', tone: 'pink' },
  { tab: 'data', label: 'Privacy & storage', sub: 'Backup, downloads, data', icon: 'lock', tone: 'amber' },
  { tab: 'about', label: 'About', sub: 'App info, version', icon: 'note', tone: 'blue' },
]
const ACCENTS = [
  { id: '', name: 'Theme default', color: 'transparent' },
  { id: '#b6f34a', name: 'Lime', color: '#b6f34a' },
  { id: '#6ff2c4', name: 'Mint', color: '#6ff2c4' },
  { id: '#fa2d48', name: 'Red', color: '#fa2d48' },
  { id: '#7fc8ff', name: 'Sky', color: '#7fc8ff' },
  { id: '#ff9a4d', name: 'Orange', color: '#ff9a4d' },
  { id: '#c79bff', name: 'Violet', color: '#c79bff' },
  { id: '#ff7ad1', name: 'Pink', color: '#ff7ad1' },
]
const THEMES = [
  {
    id: 'midnight',
    name: 'Midnight',
    hint: 'The original dark look',
    bg: '#060607',
    a: '#b6f34a',
    b: '#222229',
  },
  {
    id: 'classic',
    name: 'Classic Dark',
    hint: 'Neutral dark with a red accent',
    bg: '#111113',
    a: '#fa2d48',
    b: '#26262c',
  },
  {
    id: 'frost',
    name: 'Frost',
    hint: 'Cool frosted ice-blue glass',
    bg: 'linear-gradient(160deg, #0a1826, #1d4566 60%, #0e2233)',
    a: '#7fc8ff',
    b: 'rgba(225,242,255,0.4)',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    hint: 'Flat, quiet and monochrome',
    bg: '#0d0d0d',
    a: '#ffffff',
    b: '#232323',
  },
  {
    id: 'dynamic',
    name: 'Dynamic Artwork',
    hint: 'Background follows the album colour',
    bg: 'linear-gradient(135deg, #2a1e5c, #7c5cff 55%, #0b0b12)',
    a: '#7c5cff',
    b: 'rgba(255,255,255,0.25)',
  },
  {
    id: 'light',
    name: 'Light',
    hint: 'Bright paper look for daytime',
    bg: '#f4f5f7',
    a: '#157a52',
    b: '#dfe3ea',
  },
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    hint: 'Optional glossy theme · not the default',
    bg: 'linear-gradient(135deg, #0e1b33, #3a2f7a 55%, #0d4a44)',
    a: '#6ff2c4',
    b: 'rgba(255,255,255,0.4)',
  },
  {
    id: 'amoled',
    name: 'AMOLED Black',
    hint: 'True black, easy on battery',
    bg: '#000000',
    a: '#b6f34a',
    b: '#18181d',
  },
  {
    id: 'aurora',
    name: 'Aurora',
    hint: 'Teal and violet glow',
    bg: '#061019',
    a: '#58f0d2',
    b: '#5c2bd9',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    hint: 'Deep blue and sky',
    bg: '#050f1c',
    a: '#5cc8ff',
    b: '#1a2f4a',
  },
  {
    id: 'ember',
    name: 'Ember',
    hint: 'Warm orange on charcoal',
    bg: '#130b08',
    a: '#ff9a4d',
    b: '#332017',
  },
]
const LAYOUTS = [
  { id: 'stack', label: 'Studio', hint: 'Cover on the left, controls and lyrics on the right' },
  { id: 'classic', label: 'Classic', hint: 'One centered column, like a phone player' },
  { id: 'lyric', label: 'Lyrics', hint: 'Lyrics take the stage, cover steps aside' },
]
const BLURS = [
  { id: 'full', label: 'Full' },
  { id: 'lite', label: 'Lite' },
  { id: 'off', label: 'Off' },
]
const HOME_SECTIONS = [
  { id: 'topPicks', label: 'Top Picks' },
  { id: 'gacha', label: 'Gacha card' },
  { id: 'mixes', label: 'Mixes' },
  { id: 'recent', label: 'Recently played' },
  { id: 'newReleases', label: 'New releases' },
  { id: 'artists', label: 'Artists' },
]

function NerdRow({ label, value }) {
  return (
    <div className="nerd-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2500)
}

export default function SettingsSheet(p) {
  const { settings, setSettings } = p
  const [tab, setTab] = useState(p.initialTab || 'profile')
  useEffect(() => {
    if (p.initialTab) setTab(p.initialTab)
  }, [p.initialTab])
  const [nerdTick, setNerdTick] = useState(0)
  const fileRef = useRef(null)
  const integrations = p.integrations || {}
  const spSnap = useSyncExternalStore(subscribeSpotify, getSpotify)
  const identity = getUserIdentity({ settings, integrations, spotify: spSnap })
  const dc = integrations.discord || {}
  const spProfile = spSnap.profile || {}
  const discordOn = !!(dc.userId && dc.token)
  const spotifyOn = !!(spSnap.accessToken || spSnap.refreshToken)

  useEffect(() => {
    if (tab !== 'sound') return undefined
    const id = setInterval(() => setNerdTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [tab])

  const setPreset = (name) => {
    setSettings((s) => ({ ...s, eqPreset: name, eq: EQ_PRESETS[name].slice() }))
  }
  const setBand = (idx, value) => {
    setSettings((s) => ({ ...s, eqPreset: 'Custom', eq: s.eq.map((v, i) => (i === idx ? value : v)) }))
  }
  const setCrossfade = (v) => setSettings((s) => ({ ...s, crossfade: v }))
  const profilePhotoRef = useRef(null)
  const onPickProfilePhoto = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const dataUrl = await resizeImageFile(file, 320)
      setSettings((prev) => ({ ...prev, profileImage: dataUrl }))
      if (p.notify) p.notify('Profile picture updated')
    } catch (err) {
      if (p.notify) p.notify((err && err.message) || 'Could not read that picture')
    }
  }
  const setHomeSection = (id, on) =>
    setSettings((s) => ({ ...s, homeSections: { ...(s.homeSections || {}), [id]: on } }))

  const homeSections = settings.homeSections || {}
  const stats = p.engine ? p.engine.getStats() : null
  const date = new Date().toISOString().slice(0, 10)

  const onImportFile = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      if (p.onImportData) p.onImportData(data)
    } catch (err) {
      p.notify('Could not read that file. Pick a Zoitify JSON backup.')
    }
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && p.onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Settings">
        <header className="sheet-head z-sheet-head">
          {tab !== 'profile' && (
            <button className="icon-btn z-sheet-back" onClick={() => setTab('profile')} aria-label="Back to settings">
              <Icon name="chevronDown" size={24} className="flip" />
            </button>
          )}
          <h2>{(TABS.find((t) => t.id === tab) || {}).label || 'Settings'}</h2>
          <button className="icon-btn z-sheet-close" onClick={p.onClose} aria-label="Close settings">
            <Icon name="close" size={22} />
          </button>
        </header>

        <div className="sheet-body">
          {tab === 'profile' && (
            <div className="z-hub">
              <div className="z-profile-card">
                <span className="z-profile-avatar">
                  {identity.avatar ? (
                    <img src={identity.avatar} alt="" />
                  ) : (
                    <span className="z-avatar-letter big">{identity.name.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
                <span className="z-profile-text">
                  <strong>{identity.name}</strong>
                  <span>{identity.sub}</span>
                </span>
              </div>

              <div className="z-name-edit">
                <label>
                  <span>Display name</span>
                  <input
                    className="text-input"
                    type="text"
                    maxLength={40}
                    placeholder={identity.discordName || identity.spotifyName || 'Your name'}
                    value={settings.profileName || ''}
                    onChange={(e) => setSettings((s) => ({ ...s, profileName: e.target.value }))}
                    aria-label="Display name"
                  />
                </label>
                <p>Shown on Home in the greeting. Leave it empty to use your Discord or Spotify name.</p>
                <div className="z-photo-row">
                  <button type="button" className="chip" onClick={() => profilePhotoRef.current && profilePhotoRef.current.click()}>
                    {settings.profileImage ? 'Change photo' : 'Add photo'}
                  </button>
                  {settings.profileImage ? (
                    <button type="button" className="chip" onClick={() => setSettings((prev) => ({ ...prev, profileImage: '' }))}>
                      Remove photo
                    </button>
                  ) : null}
                  <input ref={profilePhotoRef} type="file" accept="image/*" hidden onChange={onPickProfilePhoto} />
                </div>
              </div>

              <div className="z-account-strip">
                <button
                  type="button"
                  className={`z-account-chip discord ${discordOn ? 'on' : ''}`}
                  onClick={() => setTab('discord')}
                >
                  <span className="z-account-ic discord">
                    <Icon name="discord" size={19} />
                  </span>
                  <span className="z-account-chip-text">
                    <strong>Discord</strong>
                    <em>{discordOn ? dc.globalName || dc.username || 'Connected' : 'Token sign-in · Rich Presence'}</em>
                  </span>
                  <span className="z-hub-arrow" aria-hidden="true">›</span>
                </button>
                <button
                  type="button"
                  className={`z-account-chip spotify ${spotifyOn ? 'on' : ''}`}
                  onClick={() => setTab('spotify')}
                >
                  <span className="z-account-ic spotify">
                    <Icon name="spotify" size={19} />
                  </span>
                  <span className="z-account-chip-text">
                    <strong>Spotify</strong>
                    <em>{spotifyOn ? spProfile.name || 'Connected' : 'Log in · send listens'}</em>
                  </span>
                  <span className="z-hub-arrow" aria-hidden="true">›</span>
                </button>
              </div>

              <div className="z-hub-list">
                {HUB_ROWS.map((r) => (
                  <button key={r.tab} type="button" className="z-hub-row" onClick={() => setTab(r.tab)}>
                    <span className={`z-hub-ic ${r.tone}`}>
                      <Icon name={r.icon} size={19} />
                    </span>
                    <span className="z-hub-text">
                      <strong>{r.label}</strong>
                      <span>{r.sub}</span>
                    </span>
                    <span className="z-hub-arrow" aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
              <p className="z-hub-note">
                YouTube Music search and stream playback use InnerTubeX. It is built in and always on. On Android,
                streams play with Media3 in the background.
              </p>
            </div>
          )}

          {tab === 'discord' && (
            <DiscordAuthPage
              integrations={p.integrations}
              setIntegrations={p.setIntegrations}
              notify={p.notify}
              onOpenRpc={() => setTab('rpc')}
            />
          )}

          {tab === 'rpc' && (
            <RpcCustomizePage
              integrations={p.integrations}
              setIntegrations={p.setIntegrations}
              notify={p.notify}
              track={p.nowPlaying || null}
            />
          )}

          {tab === 'youtube' && (
            <YouTubeMusicAuthPage hasNative={!!p.hasNative} onOpenView={p.onOpenView} />
          )}

          {tab === 'player' && (
            <>
              <section className="sheet-section">
                <h3>Player layout</h3>
                <p className="muted small">Pick how the full player sits on the screen. All layouts keep the same controls, queue, lyrics and audio info.</p>
                <div className="style-grid">
                  {LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className={`style-card ${(settings.playerLayout || 'stack') === l.id ? 'active' : ''}`}
                      onClick={() => setSettings((prev) => ({ ...prev, playerLayout: l.id }))}
                      aria-pressed={(settings.playerLayout || 'stack') === l.id}
                    >
                      <span className={`style-preview ${l.id}`} aria-hidden="true"><i /><i /></span>
                      <strong>{l.label}</strong>
                      <span>{l.hint}</span>
                    </button>
                  ))}
                </div>
              </section>
              <section className="sheet-section">
                <h3>Artwork and background</h3>
                <div className="setting-row">
                  <div className="setting-label"><strong>Artwork size</strong><span>Size of the cover in the full player.</span></div>
                  <div className="chip-row">
                    {[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']].map(([id, label]) => (
                      <button key={id} type="button" className={`chip ${(settings.artSize || 'large') === id ? 'active' : ''}`} onClick={() => setSettings((prev) => ({ ...prev, artSize: id }))} aria-pressed={(settings.artSize || 'large') === id}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-label"><strong>Background</strong><span>Follow the song cover, or use a flat dark background.</span></div>
                  <div className="chip-row">
                    {[['artwork', 'Artwork'], ['solid', 'Solid']].map(([id, label]) => (
                      <button key={id} type="button" className={`chip ${(settings.playerBg || 'artwork') === id ? 'active' : ''}`} onClick={() => setSettings((prev) => ({ ...prev, playerBg: id }))} aria-pressed={(settings.playerBg || 'artwork') === id}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-label"><strong>Dynamic artwork background</strong><span>Blur the cover behind the player. Turn off if your phone is slow.</span></div>
                  <div className="chip-row">
                    <button type="button" className={`chip ${settings.dynArtBg !== false ? 'active' : ''}`} onClick={() => setSettings((prev) => ({ ...prev, dynArtBg: !(prev.dynArtBg !== false) }))} aria-pressed={settings.dynArtBg !== false}>
                      {settings.dynArtBg !== false ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              </section>
              <section className="sheet-section">
                <h3>Playback speed and sleep</h3>
                <div className="setting-row">
                  <div className="setting-label"><strong>Speed</strong><span>Changes the playback rate. Pitch stays locked when Pitch lock is on.</span></div>
                  <div className="chip-row">
                    {SPEEDS.map((v) => (
                      <button key={v} type="button" className={`chip ${Number(settings.speed || 1) === v ? 'active' : ''}`} onClick={() => setSettings((prev) => ({ ...prev, speed: v }))} aria-pressed={Number(settings.speed || 1) === v}>{v}x</button>
                    ))}
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-label"><strong>Sleep timer</strong><span>{p.sleepRemaining != null ? `Ends in ${formatTime(p.sleepRemaining)}` : 'Fade out and pause after a set time.'}</span></div>
                  <div className="chip-row">
                    {SLEEP_CHOICES.map((min) => (
                      <button key={min} type="button" className="chip" onClick={() => p.onSetSleep && p.onSetSleep(min)}>{min}m</button>
                    ))}
                    {p.sleepRemaining != null ? (
                      <button type="button" className="chip active" onClick={() => p.onSetSleep && p.onSetSleep(null)}>Cancel</button>
                    ) : null}
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'spotify' && (
            <SpotifyAuthPage notify={p.notify} onOpenView={p.onOpenView} />
          )}

          {tab === 'sound' && (
            <>
              <div className="adfree-banner">
                <div className="adfree-icon">
                  <Icon name="bolt" size={18} />
                </div>
                <div>
                  <strong>Ad-free by design</strong>
                  <p>No ads, no account and no subscription. Nothing here is locked or needs an upgrade.</p>
                </div>
              </div>

              <section className="sheet-section">
                <h3>Playback</h3>

                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Crossfade</strong>
                    <span>Fade the end of a track into the start of the next one.</span>
                  </div>
                  <div className="setting-control">
                    <span className="setting-value">{Number(settings.crossfade).toFixed(1)}s</span>
                    <input
                      className="range"
                      type="range"
                      min="0"
                      max="12"
                      step="0.5"
                      value={settings.crossfade}
                      style={{ '--p': `${(settings.crossfade / 12) * 100}%` }}
                      onChange={(e) => setCrossfade(Number(e.target.value))}
                      aria-label="Crossfade seconds"
                    />
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Automix</strong>
                    <span>Cut the bass while a track fades out, like a DJ handing over to the next song. Works with crossfade.</span>
                  </div>
                  <div className="chip-row">
                    <button
                      className={`chip ${settings.automix ? 'active' : ''}`}
                      onClick={() => setSettings((s) => ({ ...s, automix: !s.automix }))}
                      aria-pressed={!!settings.automix}
                    >
                      {settings.automix ? 'Automix on' : 'Automix off'}
                    </button>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Playback speed</strong>
                    <span>“Lock pitch” keeps voices natural. Turn it off for a nightcore-style effect.</span>
                  </div>
                  <div className="chip-row">
                    {SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        className={`chip ${settings.speed === sp ? 'active' : ''}`}
                        onClick={() => setSettings((s) => ({ ...s, speed: sp }))}
                        aria-pressed={settings.speed === sp}
                      >
                        {sp}x
                      </button>
                    ))}
                    <button
                      className={`chip ${settings.pitchLock !== false ? 'active' : ''}`}
                      onClick={() => setSettings((s) => ({ ...s, pitchLock: !(s.pitchLock !== false) }))}
                      aria-pressed={settings.pitchLock !== false}
                      title="Keep the original pitch when the speed changes"
                    >
                      Lock pitch {settings.pitchLock !== false ? 'on' : 'off'}
                    </button>
                  </div>
                </div>

                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Sleep timer</strong>
                    <span>Fade the music out and pause playback after a set time.</span>
                  </div>
                  <div className="chip-row">
                    {SLEEP_CHOICES.map((m) => (
                      <button key={m} className="chip" onClick={() => p.onSetSleep(m)}>
                        {m} min
                      </button>
                    ))}
                    {p.sleepRemaining != null ? (
                      <button className="chip active" onClick={() => p.onSetSleep(null)} title="Cancel sleep timer">
                        <Icon name="timer" size={14} /> {formatTime(p.sleepRemaining)} · Cancel
                      </button>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="sheet-section">
                <div className="section-head-row">
                  <h3>Equalizer</h3>
                  <span className="muted small">{settings.eqPreset}</span>
                </div>
                <div className="chip-row eq-presets">
                  {Object.keys(EQ_PRESETS).map((name) => (
                    <button
                      key={name}
                      className={`chip ${settings.eqPreset === name ? 'active' : ''}`}
                      onClick={() => setPreset(name)}
                      aria-pressed={settings.eqPreset === name}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <div className="eq-box">
                  {EQ_BANDS.map((b, i) => (
                    <div className="eq-band" key={b.label}>
                      <span className="eq-val">{settings.eq[i] > 0 ? `+${settings.eq[i]}` : settings.eq[i]} dB</span>
                      <input
                        className="eq-slider"
                        type="range"
                        min="-12"
                        max="12"
                        step="1"
                        value={settings.eq[i]}
                        onChange={(e) => setBand(i, Number(e.target.value))}
                        aria-label={`Equalizer ${b.label} hertz`}
                      />
                      <span className="eq-label">{b.label}</span>
                    </div>
                  ))}
                </div>
                <div className="eq-foot">
                  <span className="muted small">Bands: 60 Hz to 10 kHz. Changes apply live.</span>
                  <button className="btn ghost small" onClick={() => setPreset('Flat')}>
                    Reset
                  </button>
                </div>
              </section>

              <section className="sheet-section">
                <h3>Audio Lab</h3>
                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Bass boost</strong>
                    <span>Extra low shelf under the equalizer. Adds body, not mud.</span>
                  </div>
                  <div className="setting-control">
                    <span className="setting-value">+{Number(settings.bassBoost || 0).toFixed(0)} dB</span>
                    <input
                      className="range"
                      type="range"
                      min="0"
                      max="12"
                      step="1"
                      value={settings.bassBoost || 0}
                      style={{ '--p': `${((settings.bassBoost || 0) / 12) * 100}%` }}
                      onChange={(e) => setSettings((s) => ({ ...s, bassBoost: Number(e.target.value) }))}
                      aria-label="Bass boost"
                    />
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Room reverb</strong>
                    <span>Soft room tail mixed under the dry sound. Zero turns it off.</span>
                  </div>
                  <div className="setting-control">
                    <span className="setting-value">{Math.round((settings.reverb || 0) * 100)}%</span>
                    <input
                      className="range"
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={settings.reverb || 0}
                      style={{ '--p': `${(settings.reverb || 0) * 100}%` }}
                      onChange={(e) => setSettings((s) => ({ ...s, reverb: Number(e.target.value) }))}
                      aria-label="Room reverb"
                    />
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Left / right balance</strong>
                    <span>Shift the sound toward one side.</span>
                  </div>
                  <div className="setting-control">
                    <span className="setting-value">
                      {settings.balance > 0 ? `R ${Math.round(settings.balance * 100)}` : settings.balance < 0 ? `L ${Math.round(-settings.balance * 100)}` : 'Center'}
                    </span>
                    <input
                      className="range"
                      type="range"
                      min="-1"
                      max="1"
                      step="0.05"
                      value={settings.balance || 0}
                      style={{ '--p': `${((settings.balance || 0) + 1) * 50}%` }}
                      onChange={(e) => setSettings((s) => ({ ...s, balance: Number(e.target.value) }))}
                      aria-label="Stereo balance"
                    />
                  </div>
                </div>
              </section>

              <section className="sheet-section">
                <div className="section-head-row">
                  <h3>Stats for nerds</h3>
                  <span className="muted small">live</span>
                </div>
                {stats ? (
                  <div className="nerd-grid" key={nerdTick}>
                    <NerdRow label="Stream" value={stats.format} />
                    <NerdRow label="Source" value={stats.source || 'Zoitify catalog'} />
                    <NerdRow label="Audio engine" value={stats.engine || (stats.webAudio ? `Web Audio · ${stats.ctxState}` : 'WebView audio element')} />
                    <NerdRow label="Sample rate" value={stats.sampleRate ? `${stats.sampleRate} Hz` : 'n/a'} />
                    <NerdRow label="Output latency" value={stats.outputLatency != null ? `${stats.outputLatency.toFixed(1)} ms` : 'n/a'} />
                    <NerdRow label="Buffer ahead" value={`${stats.bufferAhead.toFixed(1)} s`} />
                    <NerdRow label="Playback rate" value={`${stats.rate.toFixed(2)}x · pitch ${stats.pitchLock ? 'locked' : 'free'}`} />
                    <NerdRow label="Audio Lab" value={`reverb ${Math.round(stats.reverb * 100)}% · bass +${stats.bassBoost} dB · pan ${stats.balance.toFixed(2)}`} />
                    <NerdRow label="Volume" value={`${Math.round(stats.volume * 100)}%`} />
                  </div>
                ) : (
                  <p className="muted small">Play a track to see live values.</p>
                )}
              </section>
            </>
          )}

          {tab === 'look' && (
            <>
              <section className="sheet-section">
                <h3>Theme</h3>
                <p className="muted small">Midnight is the clean default. Liquid Glass and Frost are optional glass themes.</p>
                <div className="theme-grid" role="radiogroup" aria-label="App theme">
                  {THEMES.map((t) => {
                    const active = (settings.theme || 'midnight') === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`theme-card ${active ? 'active' : ''}`}
                        onClick={() => setSettings((s) => ({ ...s, theme: t.id }))}
                      >
                        <span className="theme-swatch" style={{ background: t.bg }} aria-hidden="true">
                          <i className="sw-a" style={{ background: t.a }} />
                          <i className="sw-b" style={{ background: t.b }} />
                        </span>
                        <strong>{t.name}</strong>
                        <span className="muted">{t.hint}</span>
                      </button>
                    )
                  })}
                </div>
              </section>

              <section className="sheet-section">
                <h3>Accent colour</h3>
                <p className="muted small">Use one accent colour on top of any theme.</p>
                <div className="accent-row" role="radiogroup" aria-label="Accent colour">
                  {ACCENTS.map((a) => {
                    const active = (settings.accent || '') === a.id
                    return (
                      <button
                        key={a.id || 'default'}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={a.name}
                        title={a.name}
                        className={`accent-swatch ${active ? 'active' : ''}`}
                        style={{ background: a.id ? a.color : 'conic-gradient(#b6f34a, #7fc8ff, #c79bff, #ff9a4d, #b6f34a)' }}
                        onClick={() => setSettings((s) => ({ ...s, accent: a.id }))}
                      />
                    )
                  })}
                </div>
              </section>

              <section className="sheet-section">
                <h3>Full player style</h3>
                <p className="muted small">Pick how the full-screen player looks on wide screens.</p>
                <div className="style-grid">
                  {LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      className={`style-card ${(settings.playerLayout || 'stack') === l.id ? 'active' : ''}`}
                      onClick={() => setSettings((s) => ({ ...s, playerLayout: l.id }))}
                      aria-pressed={(settings.playerLayout || 'stack') === l.id}
                    >
                      <span className={`style-preview ${l.id}`} aria-hidden="true">
                        <i />
                        <i />
                      </span>
                      <strong>{l.label}</strong>
                      <span>{l.hint}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="sheet-section">
                <h3>Glass and blur</h3>
                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Blur on the full player panel</strong>
                    <span>Lite and Off help on slower phones and laptops.</span>
                  </div>
                  <div className="chip-row">
                    {BLURS.map((b) => (
                      <button
                        key={b.id}
                        className={`chip ${(settings.blur || 'full') === b.id ? 'active' : ''}`}
                        onClick={() => setSettings((s) => ({ ...s, blur: b.id }))}
                        aria-pressed={(settings.blur || 'full') === b.id}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="sheet-section">
                <h3>Lyrics</h3>
                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Word-by-word highlight</strong>
                    <span>Light up each word of the current line as it plays.</span>
                  </div>
                  <div className="chip-row">
                    <button
                      className={`chip ${settings.wordLyrics !== false ? 'active' : ''}`}
                      onClick={() => setSettings((s) => ({ ...s, wordLyrics: !(s.wordLyrics !== false) }))}
                      aria-pressed={settings.wordLyrics !== false}
                    >
                      {settings.wordLyrics !== false ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
                <div className="setting-row">
                  <div className="setting-label">
                    <strong>Lyrics timing offset</strong>
                    <span>Positive values show the words sooner. Negative holds them back.</span>
                  </div>
                  <div className="setting-control">
                    <span className="setting-value">
                      {(settings.lyricOffset || 0) > 0 ? '+' : ''}
                      {Number(settings.lyricOffset || 0)} ms
                    </span>
                    <input
                      className="range"
                      type="range"
                      min="-1000"
                      max="1000"
                      step="50"
                      value={settings.lyricOffset || 0}
                      style={{ '--p': `${(((settings.lyricOffset || 0) + 1000) / 2000) * 100}%` }}
                      onChange={(e) => setSettings((s) => ({ ...s, lyricOffset: Number(e.target.value) }))}
                      aria-label="Lyrics timing offset in milliseconds"
                    />
                  </div>
                </div>
              </section>

            </>
          )}

          {tab === 'connect' && (
            <IntegrationsPanel
              integrations={p.integrations}
              setIntegrations={p.setIntegrations}
              presenceState={p.presenceState}
              notify={p.notify}
              onExportListens={p.onExportListens}
              onOpenView={p.onOpenView}
              onOpenAuth={(next) => setTab(next)}
            />
          )}

          {tab === 'addons' && (
            <AddonsPanel
              addons={p.addons || []}
              onInstall={p.onInstallAddon}
              onRemove={p.onRemoveAddon}
              onToggle={p.onToggleAddon}
              onOpenView={p.onOpenView}
              notify={p.notify}
            />
          )}

          {tab === 'data' && (
            <>
              <section className="sheet-section">
                <h3>Backup and restore</h3>
                <p className="muted small">
                  Your likes, playlists, history, downloads list and settings live only in this browser. Export them as
                  one JSON file to move to another browser or keep a copy. Sign-in keys and tokens are never put in a
                  backup.
                </p>
                <div className="int-actions">
                  <button
                    className="btn primary"
                    onClick={() => {
                      downloadJson(`zoitify-backup-${date}.json`, p.exportData)
                      p.notify('Backup downloaded')
                    }}
                  >
                    <Icon name="download" size={17} /> Export backup
                  </button>
                  <button className="btn ghost" onClick={() => fileRef.current && fileRef.current.click()}>
                    <Icon name="upload" size={17} /> Import backup
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    onChange={onImportFile}
                    aria-label="Import a Zoitify backup file"
                  />
                </div>
              </section>

              <section className="sheet-section">
                <h3>Offline downloads</h3>
                <p className="muted small">
                  Tracks you download are saved in this browser’s cache and play without a network connection. They
                  never leave your device.
                </p>
                <div className="int-actions">
                  <span className="pill">
                    <Icon name="download" size={14} /> {p.downloadedCount || 0}{' '}
                    {p.downloadedCount === 1 ? 'track' : 'tracks'} downloaded
                  </span>
                  {p.downloadedCount > 0 && (
                    <button className="btn ghost small danger" onClick={p.onClearDownloads}>
                      <Icon name="trash" size={15} /> Remove all downloads
                    </button>
                  )}
                </div>
              </section>

              <section className="sheet-section">
                <h3>On this device</h3>
                <p className="muted small about-text">
                  Likes, playlists, history, downloads and settings stay in this browser or app storage. Some open-source
                  music apps inspired parts of the feature set; Zoitify is an independent project and is not connected
                  to or endorsed by Spotify, YouTube or any other player.
                </p>
              </section>
            </>
          )}

          {tab === 'about' && (
            <section className="sheet-section">
              <h3>About Zoitify</h3>
              <p className="muted small">
                Version 3.4.0. Zoitify is an ad-free music player for Android with a native Media3 playback engine.
                Build ABI: {p.nativeAbi || 'web'}.
                It has YouTube Music search and playback (InnerTubeX), real songs from YouTube Music, add-on sources
                for lossless, hi-res and extra streams, an Apple Music style now-playing screen with live codec info,
                equalizer, word-synced lyrics, sleep timer, Discord Rich Presence, Spotify login, Last.fm and
                ListenBrainz scrobbling, themes (Liquid Glass, Frost, AMOLED and more), accent colours, local files and
                offline downloads.
              </p>
              <p className="muted small">
                InnerTubeX is built in and always enabled. Add-ons are declarative JSON: they list tracks and stream
                links, and never run code inside the app. Lossless, hi-res and Dolby Atmos labels come only from the
                add-on that declares them for its stream. Spotify and YouTube Music logins use your own accounts and
                stay on this device.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
