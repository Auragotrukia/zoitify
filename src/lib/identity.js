// One place that decides which name and picture the app shows for the user.
// Order: a local display name (if the user set one), then Discord, then
// Spotify, then a neutral fallback. No name is hard-coded in the UI.

export function discordAvatarUrl(discord) {
  const d = discord || {}
  if (!d.avatar || !d.userId) return ''
  const hash = String(d.avatar)
  if (/^https?:\/\//i.test(hash)) return hash
  return `https://cdn.discordapp.com/avatars/${d.userId}/${hash}.png?size=128`
}

export function getUserIdentity({ settings, integrations, spotify } = {}) {
  const dc = (integrations && integrations.discord) || {}
  const sp = (spotify && spotify.profile) || {}
  const local = String((settings && settings.profileName) || '').trim()
  const discordName = dc.globalName || dc.username || ''
  const spotifyName = sp.name || ''

  let name = 'Guest'
  let source = ''
  if (local) {
    name = local
    source = 'Local profile'
  } else if (discordName) {
    name = discordName
    source = 'Discord'
  } else if (spotifyName) {
    name = spotifyName
    source = 'Spotify'
  }

  let avatar = ''
  const localImage = String((settings && settings.profileImage) || '')
  if (localImage) avatar = localImage
  else if (sp.image) avatar = sp.image
  else if (dc.avatar && dc.userId) avatar = discordAvatarUrl(dc)

  let sub = 'Not signed in'
  if (sp.email) sub = sp.email
  else if (dc.username) sub = `@${dc.username}`
  else if (local) sub = 'Saved on this device'

  return { name, avatar, sub, source, discordName, spotifyName }
}

// Read an image file, scale it down to a square thumbnail and return a data URL.
// Keeps the saved profile picture small enough for localStorage.
export function resizeImageFile(file, max = 256) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No picture selected'))
    if (!/^image\//i.test(file.type || '')) return reject(new Error('Pick an image file'))
    if (file.size > 12 * 1024 * 1024) return reject(new Error('That picture is too large. Pick one under 12 MB.'))
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth || max, img.naturalHeight || max)
        const sx = ((img.naturalWidth || side) - side) / 2
        const sy = ((img.naturalHeight || side) - side) / 2
        const out = Math.min(max, side)
        const canvas = document.createElement('canvas')
        canvas.width = out
        canvas.height = out
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84)
        URL.revokeObjectURL(url)
        if (!dataUrl || dataUrl.length > 400000) reject(new Error('Could not make that picture small enough. Pick a different one.'))
        else resolve(dataUrl)
      } catch (e) {
        URL.revokeObjectURL(url)
        reject(new Error('Could not read that picture.'))
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that picture.'))
    }
    img.src = url
  })
}
