import { useMemo, useState } from 'react'
import Icon from './Icons'
import {
  RPC_PLACEHOLDERS,
  activePreset,
  buildCustomActivity,
  defaultPreset,
  normalizePreset,
  normalizeRpcConfig,
  presetHasButtons,
} from '../lib/rpcCustom'

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-dot" />
    </button>
  )
}

const SAMPLE = { title: 'Sample track', artist: 'Sample artist', album: 'Sample album', duration: 214, position: 74, isPlaying: true }

// Live RPC preview built from the same activity object that is sent to Discord.
function RpcPreview({ preset, track }) {
  const useTrack = track && track.title && !track.isSample
  const src = useTrack
    ? { title: track.title, artist: track.artist || '', album: track.album || '', qualityLine: track.qualityLine || '', coverUrl: track.coverUrl || '', duration: track.duration || 0, position: track.position || 0, isPlaying: true }
    : SAMPLE
  const act = buildCustomActivity(src, preset)
  const cover = (act && act.assets && act.assets.large_image) || ''
  const isUrl = /^https?:\/\//i.test(cover)
  const elapsed = act && act.timestamps && act.timestamps.start ? Math.max(0, Math.round((Date.now() - act.timestamps.start) / 1000)) : null
  const total = src.duration || 0
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  return (
    <div className="rpc-preview" aria-label="Live Discord presence preview">
      <div className="rpc-preview-head">
        <span className="rpc-preview-kicker">Live preview</span>
        <span className="rpc-preview-src">{useTrack ? 'Current song' : 'Sample song'}</span>
      </div>
      <div className="rpc-preview-card">
        <div className="rpc-preview-art" aria-hidden="true">
          {isUrl ? <img src={cover} alt="" /> : cover ? <span className="rpc-preview-arttext">{cover}</span> : <Icon name="discord" size={26} />}
          {act && act.assets && act.assets.small_image ? (
            <span className="rpc-preview-small">{/^https?:\/\//i.test(act.assets.small_image) ? <img src={act.assets.small_image} alt="" /> : act.assets.small_image}</span>
          ) : null}
        </div>
        <div className="rpc-preview-text">
          <span className="rpc-preview-app">{preset.appName || 'Zoitify'}</span>
          <strong>{act ? act.details || preset.appName : preset.appName}</strong>
          <span>{act ? act.state : ''}</span>
          {elapsed != null && total > 0 ? (
            <span className="rpc-preview-time">
              {fmt(elapsed)} / {fmt(total)}
            </span>
          ) : null}
        </div>
      </div>
      {presetHasButtons(preset) ? (
        <p className="rpc-preview-note">
          Button labels are saved in this preset, but Discord does not show buttons on account connections, so they are not sent.
        </p>
      ) : null}
    </div>
  )
}

export default function RpcCustomizePage({ integrations, setIntegrations, track, notify }) {
  const cfg = useMemo(() => normalizeRpcConfig(integrations && integrations.rpc), [integrations && integrations.rpc])
  const [editingId, setEditingId] = useState(cfg.activePresetId)
  const preset = cfg.presets.find((p) => p.id === editingId) || cfg.presets[0]
  const [nameDraft, setNameDraft] = useState('')

  const saveCfg = (next) => {
    setIntegrations((prev) => ({ ...prev, rpc: normalizeRpcConfig(next) }))
  }

  const patchPreset = (patch) => {
    saveCfg({
      ...cfg,
      presets: cfg.presets.map((p) => (p.id === preset.id ? normalizePreset({ ...p, ...patch }, 0) : p)),
    })
  }

  const activate = (id) => {
    saveCfg({ ...cfg, activePresetId: id })
    if (notify) notify('RPC preset is now active')
  }

  const removePreset = (id) => {
    if (cfg.presets.length <= 1) {
      if (notify) notify('Keep at least one RPC preset')
      return
    }
    const presets = cfg.presets.filter((p) => p.id !== id)
    const next = { presets, activePresetId: cfg.activePresetId === id ? presets[0].id : cfg.activePresetId }
    saveCfg(next)
    setEditingId(next.activePresetId)
    if (notify) notify('Preset removed')
  }

  const addPreset = () => {
    const base = defaultPreset({ name: nameDraft.trim() || `Preset ${cfg.presets.length + 1}`, id: `preset-${Date.now().toString(36)}` })
    saveCfg({ ...cfg, presets: [...cfg.presets, base], activePresetId: base.id })
    setEditingId(base.id)
    setNameDraft('')
    if (notify) notify('New preset added')
  }

  const duplicate = () => {
    const copy = { ...preset, id: `preset-${Date.now().toString(36)}`, name: `${preset.name} copy`.slice(0, 40) }
    saveCfg({ ...cfg, presets: [...cfg.presets, copy], activePresetId: copy.id })
    setEditingId(copy.id)
  }

  return (
    <div className="z-rpc">
      <div className="z-auth-card subtle">
        <h3>Discord RPC customization</h3>
        <p>
          These presets change what Discord shows from Zoitify when the Discord token connection is on. Changes save as
          you type and apply to the live presence on the next update.
        </p>
        <p className="z-auth-note" style={{ margin: 0 }}>
          Kizzy is a separate Android app. It does not publish an API, a service or a broadcast that other apps can call,
          so Zoitify cannot connect to Kizzy itself. Zoitify uses the same Discord connection type and the same
          customization fields Kizzy uses.
        </p>
      </div>

      <div className="z-auth-card">
        <label className="z-auth-field">
          <span>Preset</span>
          <select
            className="rpc-select"
            value={preset.id}
            onChange={(e) => setEditingId(e.target.value)}
            aria-label="RPC preset"
          >
            {cfg.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.id === cfg.activePresetId ? ' · active' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="rpc-row">
          {preset.id !== cfg.activePresetId ? (
            <button type="button" className="z-auth-btn primary discord" onClick={() => activate(preset.id)}>
              <Icon name="check" size={16} /> Use this preset
            </button>
          ) : (
            <span className="rpc-active-pill">Active preset</span>
          )}
          <button type="button" className="z-auth-btn ghost" onClick={duplicate}>
            Duplicate
          </button>
          <button type="button" className="z-auth-btn ghost danger" onClick={() => removePreset(preset.id)}>
            Delete
          </button>
        </div>
        <div className="rpc-row">
          <input
            className="text-input"
            type="text"
            maxLength={40}
            placeholder="New preset name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            aria-label="New preset name"
          />
          <button type="button" className="z-auth-btn ghost" onClick={addPreset}>
            <Icon name="plus" size={16} /> Add
          </button>
        </div>
      </div>

      <RpcPreview preset={preset} track={track} />

      <div className="z-auth-card">
        <h3>Presence text</h3>
        <label className="z-auth-field">
          <span>Preset name</span>
          <input
            type="text"
            maxLength={40}
            value={preset.name}
            onChange={(e) => patchPreset({ name: e.target.value })}
            aria-label="Preset name"
          />
        </label>
        <label className="z-auth-field">
          <span>Application name</span>
          <input
            type="text"
            maxLength={60}
            value={preset.appName}
            onChange={(e) => patchPreset({ appName: e.target.value })}
            aria-label="Application name"
          />
        </label>
        <label className="z-auth-field">
          <span>Details (first line)</span>
          <input
            type="text"
            maxLength={128}
            value={preset.details}
            onChange={(e) => patchPreset({ details: e.target.value })}
            aria-label="Activity details template"
          />
        </label>
        <label className="z-auth-field">
          <span>State (second line)</span>
          <input
            type="text"
            maxLength={128}
            value={preset.state}
            onChange={(e) => patchPreset({ state: e.target.value })}
            aria-label="Activity state template"
          />
        </label>
        <p className="z-auth-note" style={{ margin: 0 }}>
          Placeholders: {RPC_PLACEHOLDERS.join(' ')}. The default state template ({'{artist} · {album}'}) follows the
          switches below and drops empty parts.
        </p>
      </div>

      <div className="z-auth-card subtle">
        <h3>Show on the status</h3>
        <div className="z-auth-row">
          <span className="z-auth-row-text"><strong>Show artist</strong><span>Include the artist in the default state template.</span></span>
          <Switch checked={preset.showArtist} onChange={(v) => patchPreset({ showArtist: v })} label="Show artist" />
        </div>
        <div className="z-auth-row">
          <span className="z-auth-row-text"><strong>Show album</strong><span>Include the album in the default state template.</span></span>
          <Switch checked={preset.showAlbum} onChange={(v) => patchPreset({ showAlbum: v })} label="Show album" />
        </div>
        <div className="z-auth-row">
          <span className="z-auth-row-text"><strong>Display elapsed time</strong><span>Count up from the start of the song.</span></span>
          <Switch checked={preset.showElapsed} onChange={(v) => patchPreset({ showElapsed: v })} label="Display elapsed time" />
        </div>
        <div className="z-auth-row">
          <span className="z-auth-row-text"><strong>Display remaining time</strong><span>Count down to the end of the song.</span></span>
          <Switch checked={preset.showRemaining} onChange={(v) => patchPreset({ showRemaining: v })} label="Display remaining time" />
        </div>
      </div>

      <div className="z-auth-card">
        <h3>Artwork</h3>
        <div className="z-auth-row">
          <span className="z-auth-row-text"><strong>Use the song cover as large artwork</strong><span>Turn off to use the large artwork field below.</span></span>
          <Switch checked={preset.useTrackArt} onChange={(v) => patchPreset({ useTrackArt: v })} label="Use the song cover as large artwork" />
        </div>
        <label className="z-auth-field">
          <span>Large artwork (image URL or Discord asset key)</span>
          <input
            type="text"
            maxLength={600}
            placeholder="https://… or mp:external/…"
            value={preset.largeImage}
            onChange={(e) => patchPreset({ largeImage: e.target.value })}
            aria-label="Large artwork"
          />
        </label>
        <label className="z-auth-field">
          <span>Large artwork text</span>
          <input
            type="text"
            maxLength={128}
            value={preset.largeText}
            onChange={(e) => patchPreset({ largeText: e.target.value })}
            aria-label="Large artwork text"
          />
        </label>
        <label className="z-auth-field">
          <span>Small artwork (image URL or Discord asset key)</span>
          <input
            type="text"
            maxLength={600}
            placeholder="Optional"
            value={preset.smallImage}
            onChange={(e) => patchPreset({ smallImage: e.target.value })}
            aria-label="Small artwork"
          />
        </label>
        <label className="z-auth-field">
          <span>Small artwork text</span>
          <input
            type="text"
            maxLength={128}
            placeholder="Optional"
            value={preset.smallText}
            onChange={(e) => patchPreset({ smallText: e.target.value })}
            aria-label="Small artwork text"
          />
        </label>
      </div>

      <div className="z-auth-card subtle">
        <h3>Buttons <em className="rpc-unsupported">Not sent on account connections</em></h3>
        <p>
          Discord only shows RPC buttons for game and app activities. Account (token) connections cannot show them, so
          Zoitify keeps these fields in the preset but does not send them.
        </p>
        <label className="z-auth-field">
          <span>Button 1 label</span>
          <input type="text" maxLength={32} value={preset.button1Label} onChange={(e) => patchPreset({ button1Label: e.target.value })} aria-label="Button 1 label" />
        </label>
        <label className="z-auth-field">
          <span>Button 1 destination (link)</span>
          <input type="text" maxLength={512} placeholder="https://…" value={preset.button1Url} onChange={(e) => patchPreset({ button1Url: e.target.value })} aria-label="Button 1 destination" />
        </label>
        <label className="z-auth-field">
          <span>Button 2 label</span>
          <input type="text" maxLength={32} value={preset.button2Label} onChange={(e) => patchPreset({ button2Label: e.target.value })} aria-label="Button 2 label" />
        </label>
        <label className="z-auth-field">
          <span>Button 2 destination (link)</span>
          <input type="text" maxLength={512} placeholder="https://…" value={preset.button2Url} onChange={(e) => patchPreset({ button2Url: e.target.value })} aria-label="Button 2 destination" />
        </label>
      </div>
    </div>
  )
}
