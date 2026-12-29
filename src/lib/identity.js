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
  if (sp.image) avatar = sp.image
  else if (dc.avatar && dc.userId) avatar = discordAvatarUrl(dc)

  let sub = 'Not signed in'
  if (sp.email) sub = sp.email
  else if (dc.username) sub = `@${dc.username}`
  else if (local) sub = 'Local profile'

  return { name, avatar, sub, source, discordName, spotifyName }
}
