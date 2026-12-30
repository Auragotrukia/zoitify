import { useRef, useState } from 'react'
import Icon from './Icons'
import { resizeImageFile } from '../lib/identity'

// First-launch welcome: name and an optional profile picture. No badges,
// no subscription labels. Saves only on this device.
export default function Welcome({ initialName, initialImage, onDone }) {
  const [name, setName] = useState(initialName || '')
  const [image, setImage] = useState(initialImage || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  const pick = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setBusy(true)
    try {
      const dataUrl = await resizeImageFile(file, 320)
      setImage(dataUrl)
    } catch (err) {
      setError((err && err.message) || 'Could not read that picture.')
    } finally {
      setBusy(false)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    onDone({ profileName: name.trim().slice(0, 40), profileImage: image || '' })
  }

  const skip = () => onDone({ profileName: '', profileImage: '' })

  return (
    <div className="z-welcome">
      <form className="z-welcome-card" onSubmit={submit}>
        <div className="z-welcome-mark" aria-hidden="true">
          <Icon name="note" size={26} />
        </div>
        <h1>Welcome to Zoitify</h1>
        <p className="z-welcome-lead">Tell us what to call you. This stays on your device and you can change it later in Settings.</p>

        <div className="z-welcome-photo">
          <button
            type="button"
            className="z-welcome-avatar"
            onClick={() => fileRef.current && fileRef.current.click()}
            aria-label={image ? 'Change profile picture' : 'Add a profile picture'}
          >
            {image ? <img src={image} alt="" /> : <Icon name="plus" size={26} />}
          </button>
          <div className="z-welcome-photo-text">
            <strong>Profile picture <em>optional</em></strong>
            <span>{image ? 'Tap the picture to pick another one.' : 'Tap to pick a photo from this device.'}</span>
            {image ? (
              <button type="button" className="z-welcome-link" onClick={() => setImage('')}>
                Remove picture
              </button>
            ) : null}
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        </div>

        <label className="z-welcome-field">
          <span>Display name</span>
          <input
            type="text"
            autoFocus
            maxLength={40}
            autoComplete="nickname"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Display name"
          />
        </label>

        {error ? <p className="z-auth-error">{error}</p> : null}

        <button type="submit" className="z-welcome-primary" disabled={busy}>
          {busy ? 'Preparing picture…' : 'Continue'}
        </button>
        <button type="button" className="z-welcome-skip" onClick={skip}>
          Skip for now
        </button>
      </form>
      <p className="z-welcome-foot">No account is needed. No ads. No subscription.</p>
    </div>
  )
}
