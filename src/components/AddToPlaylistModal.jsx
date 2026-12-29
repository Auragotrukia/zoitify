import { useState } from 'react'
import Icon from './Icons'
import { artistNameOf } from '../data/catalog'

export default function AddToPlaylistModal({ track, playlists, onClose, onAdd, onCreate }) {
  const [name, setName] = useState('')
  const artist = artistNameOf(track)

  const submit = (e) => {
    e.preventDefault()
    onCreate(name)
    setName('')
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet small-sheet" role="dialog" aria-modal="true" aria-label="Add to playlist">
        <header className="sheet-head">
          <h2>Add to playlist</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={22} />
          </button>
        </header>
        <div className="sheet-body">
          <div className="add-track-line">
            <Icon name="note" size={16} />
            <span>
              <strong>{track.title}</strong> <span className="muted">· {artist}</span>
            </span>
          </div>

          <form className="new-playlist-form" onSubmit={submit}>
            <input
              className="text-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New playlist name"
              maxLength={48}
              aria-label="New playlist name"
            />
            <button className="btn primary" type="submit">
              <Icon name="plus" size={18} /> Create
            </button>
          </form>

          <div className="section-kicker">Your playlists</div>
          {playlists.length === 0 ? (
            <div className="empty-note">No playlists yet. Type a name above to make one.</div>
          ) : (
            <div className="playlist-pick-list">
              {playlists.map((pl) => {
                const has = pl.trackIds.includes(track.id)
                return (
                  <button
                    key={pl.id}
                    className={`pick-row ${has ? 'has' : ''}`}
                    onClick={() => !has && onAdd(pl.id, track.id)}
                    disabled={has}
                  >
                    <span className="pick-icon">
                      <Icon name={has ? 'check' : 'plus'} size={18} />
                    </span>
                    <span className="pick-meta">
                      <span className="pick-name">{pl.name}</span>
                      <span className="pick-sub">
                        Playlist · {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                      </span>
                    </span>
                    <span className="pick-state">{has ? 'Added' : 'Add'}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
