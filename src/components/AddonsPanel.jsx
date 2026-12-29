import { useState } from 'react'
import Icon from './Icons'
import { ADDON_API_VERSION, ADDON_EXAMPLE, SAMPLE_ADDON, checkAddonUpdate, fetchManifest, normalizeManifest } from '../lib/addons'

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

export default function AddonsPanel({ addons, onInstall, onRemove, onToggle, onOpenView, notify }) {
  const [url, setUrl] = useState('')
  const [json, setJson] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [showFormat, setShowFormat] = useState(false)
  const [updateBusy, setUpdateBusy] = useState('')
  const [updateInfo, setUpdateInfo] = useState(null)

  const checkUpdate = async (a) => {
    setError('')
    setUpdateBusy(a.id)
    setUpdateInfo(null)
    try {
      const res = await checkAddonUpdate(a)
      if (!res.available) {
        notify(`${a.name} is already up to date (v${a.version})`)
      } else {
        setUpdateInfo({ ...res.manifest, previous: a.version })
      }
    } catch (e) {
      setError((e && e.message) || 'Could not check for an update')
    } finally {
      setUpdateBusy('')
    }
  }

  const installManifest = (manifest) => {
    onInstall(manifest)
    notify(`Add-on "${manifest.name}" installed with ${manifest.tracks.length} ${manifest.tracks.length === 1 ? 'track' : 'tracks'}`)
  }

  const installSample = () => {
    setError('')
    try {
      installManifest(normalizeManifest(SAMPLE_ADDON))
    } catch (e) {
      setError(e.message || 'Could not install the sample add-on')
    }
  }

  const installFromUrl = async () => {
    setError('')
    setBusy('url')
    try {
      const manifest = await fetchManifest(url)
      installManifest(manifest)
      setUrl('')
    } catch (e) {
      setError(e.message || 'Could not install that add-on')
    } finally {
      setBusy('')
    }
  }

  const installFromJson = () => {
    setError('')
    try {
      const manifest = normalizeManifest(json)
      installManifest(manifest)
      setJson('')
    } catch (e) {
      setError(e.message || 'Could not read that add-on')
    }
  }

  return (
    <div className="int-panel">
      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Add-ons</h3>
            <p className="muted small">
              Add-ons add extra playable songs from stream links (for example public music on archive.org). Enabled
              add-ons show up in Your Library, in Search and in the Add-ons page.
            </p>
          </div>
          <span className="int-status ok">
            {addons.length} {addons.length === 1 ? 'installed' : 'installed'}
          </span>
        </div>

        <div className="int-actions">
          <button className="btn primary small" onClick={installSample}>
            <Icon name="plus" size={15} /> Add sample add-on (Archive Gems)
          </button>
          {onOpenView && (
            <button className="btn ghost small" onClick={() => onOpenView('addons')}>
              <Icon name="note" size={15} /> Open Add-ons
            </button>
          )}
        </div>

        {addons.length > 0 && (
          <div>
            {addons.map((a) => (
              <div className="addon-row" key={a.id}>
                <div className="addon-info">
                  <strong>{a.name}</strong>
                  <span className="muted small">
                    v{a.version || '1.0.0'} · API v{a.apiVersion || 1} · {a.tracks.length}{' '}
                    {a.tracks.length === 1 ? 'track' : 'tracks'}
                    {a.description ? ` · ${a.description}` : ''}
                  </span>
                  {a.updateUrl ? (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ padding: 0, marginTop: 4 }}
                      onClick={() => checkUpdate(a)}
                      disabled={updateBusy === a.id}
                    >
                      {updateBusy === a.id ? 'Checking for update…' : 'Check for update'}
                    </button>
                  ) : null}
                </div>
                <Switch
                  checked={a.enabled !== false}
                  onChange={(v) => onToggle(a.id, v)}
                  label={`Enable ${a.name}`}
                />
                <button className="icon-btn" onClick={() => onRemove(a.id)} aria-label={`Remove ${a.name}`} title="Remove add-on">
                  <Icon name="trash" size={17} />
                </button>
              </div>
            ))}
          </div>
        )}
        {!addons.length && (
          <p className="muted small int-note">No add-ons installed yet. Install the sample, paste add-on JSON or use a link.</p>
        )}
        {updateInfo && (
          <div className="int-warn small" role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              Update “{updateInfo.name}” from v{updateInfo.previous} to v{updateInfo.version}? Nothing changes until you
              confirm.
            </span>
            <button
              type="button"
              className="btn primary small"
              onClick={() => {
                const m = updateInfo
                setUpdateInfo(null)
                installManifest(m)
                notify(`Add-on “${m.name}” updated to v${m.version}`)
              }}
            >
              Install update
            </button>
            <button type="button" className="btn ghost small" onClick={() => setUpdateInfo(null)}>
              Not now
            </button>
          </div>
        )}
        {error && <p className="int-warn small">{error}</p>}
        <p className="muted small int-note">
          Add-on API v{ADDON_API_VERSION}. Add-ons are declarative JSON: they list tracks and stream links, and never run
          code inside the app. See docs/ADDONS.md for the full interface and compatibility rules.
        </p>
      </section>

      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Install from a link</h3>
            <p className="muted small">The link must point to an add-on JSON file.</p>
          </div>
        </div>
        <div className="int-grid">
          <label className="int-field" style={{ gridColumn: '1 / -1' }}>
            <span>Add-on JSON link</span>
            <input
              className="text-input"
              type="url"
              inputMode="url"
              placeholder="https://example.com/addon.json"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
        </div>
        <div className="int-actions">
          <button className="btn primary small" onClick={installFromUrl} disabled={busy === 'url' || !url.trim()}>
            <Icon name="download" size={15} /> {busy === 'url' ? 'Fetching…' : 'Install add-on'}
          </button>
        </div>
      </section>

      <section className="int-card">
        <div className="int-head">
          <div>
            <h3>Paste add-on JSON</h3>
            <p className="muted small">
              Each track needs a title, an artist and an http(s) stream link. The server must allow cross-origin
              playback (CORS), because tracks play through the equalizer.
            </p>
          </div>
        </div>
        <textarea
          className="addon-textarea"
          placeholder={ADDON_EXAMPLE}
          value={json}
          onChange={(e) => setJson(e.target.value)}
          aria-label="Add-on JSON"
          spellCheck="false"
        />
        <div className="int-actions">
          <button className="btn primary small" onClick={installFromJson} disabled={!json.trim()}>
            <Icon name="plus" size={15} /> Install from JSON
          </button>
          <button className="text-btn" onClick={() => setShowFormat((v) => !v)}>
            {showFormat ? 'Hide format' : 'Show format'}
          </button>
        </div>
        {showFormat && (
          <pre className="addon-textarea" style={{ margin: 0, overflow: 'auto', maxHeight: 220 }}>
            {ADDON_EXAMPLE}
          </pre>
        )}
      </section>
    </div>
  )
}
