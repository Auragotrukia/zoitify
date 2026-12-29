// Demo catalog for Zoitify. All music is synthesized locally for this demo.

const lines = (...xs) => {
  const n = xs.length
  const start = 0.06
  const end = 0.9
  return xs.map((text, i) => ({ at: start + ((end - start) * i) / Math.max(1, n - 1), text }))
}

export const artists = [
  {
    id: 'kairo-voss',
    name: 'Kairo Voss',
    color: '#ff4fd8',
    monthly: '2,418,093',
    bio: 'Synthwave producer from the coast. Big arps, bigger sunsets.',
    gradients: ['#ff4fd8', '#7a2ff2'],
  },
  {
    id: 'mina-sato',
    name: 'Mina Sato',
    color: '#ffb35c',
    monthly: '1,902,551',
    bio: 'Soft keys, warm tape hiss and slow evenings.',
    gradients: ['#ffb35c', '#2d7d86'],
  },
  {
    id: 'quiet-frame',
    name: 'Quiet Frame',
    color: '#9fd3ff',
    monthly: '864,320',
    bio: 'Ambient duo making music for glass, light and long pauses.',
    gradients: ['#9fd3ff', '#e6b6d3'],
  },
  {
    id: 'rhea-calder',
    name: 'Rhea Calder',
    color: '#b6f34a',
    monthly: '3,113,870',
    bio: 'Indie electronic noise-pop with a lime-green pulse.',
    gradients: ['#b6f34a', '#ff2fa8'],
  },
]

export const albums = [
  {
    id: 'neon-tide',
    title: 'Neon Tide',
    artistId: 'kairo-voss',
    year: 2025,
    genre: 'Synthwave',
    cover: '/covers/neon-tide.svg',
    color: '#ff4fd8',
  },
  {
    id: 'paper-lanterns',
    title: 'Paper Lanterns',
    artistId: 'mina-sato',
    year: 2024,
    genre: 'Lo-fi',
    cover: '/covers/paper-lanterns.svg',
    color: '#ffb35c',
  },
  {
    id: 'glass-hours',
    title: 'Glass Hours',
    artistId: 'quiet-frame',
    year: 2026,
    genre: 'Ambient',
    cover: '/covers/glass-hours.svg',
    color: '#9fd3ff',
  },
  {
    id: 'static-bloom',
    title: 'Static Bloom',
    artistId: 'rhea-calder',
    year: 2025,
    genre: 'Indie Electronic',
    cover: '/covers/static-bloom.svg',
    color: '#b6f34a',
  },
]

export const tracks = [
  {
    id: 'neon-tide-01',
    title: 'Midnight Overdrive',
    albumId: 'neon-tide',
    artistId: 'kairo-voss',
    trackNo: 1,
    duration: 40.05,
    src: '/music/neon-tide-01-midnight-overdrive.mp3',
    lyrics: lines(
      'Streetlights blur into a river of gold',
      'The city hums a song it never told',
      'I push the pedal past the edge of the map',
      'Midnight overdrive, no turning back',
      'Chrome and thunder running through my veins',
      'We chase the neon till nothing remains',
      'Hold the wheel steady, let the skyline burn',
      'Midnight overdrive, we never return',
    ),
  },
  {
    id: 'neon-tide-02',
    title: 'Chrome Horizon',
    albumId: 'neon-tide',
    artistId: 'kairo-voss',
    trackNo: 2,
    duration: 37.85,
    src: '/music/neon-tide-02-chrome-horizon.mp3',
    lyrics: lines(
      'Dawn breaks silver on an empty road',
      'Every mile is a story we owed',
      'Chrome horizon calling out my name',
      'Two hearts running in a mirror of flame',
      'Static whispers from the radio',
      'Telling me directions I already know',
      'Keep the engine warm and the windows down',
      'Chrome horizon, last light town',
    ),
  },
  {
    id: 'neon-tide-03',
    title: 'Afterglow Arcade',
    albumId: 'neon-tide',
    artistId: 'kairo-voss',
    trackNo: 3,
    duration: 36.44,
    src: '/music/neon-tide-03-afterglow-arcade.mp3',
    lyrics: lines(
      'Coins in the slot and the lights go red',
      'Your laugh is looping in my head',
      'Pixel hearts on a midnight screen',
      'Afterglow arcade, the sweetest dream',
      'One more round before the morning comes',
      'Dancing to the rhythm of the distant drums',
      'Save your name and do not erase',
      'Afterglow forever in this place',
    ),
  },
  {
    id: 'paper-lanterns-01',
    title: 'Slow River',
    albumId: 'paper-lanterns',
    artistId: 'mina-sato',
    trackNo: 1,
    duration: 38.03,
    src: '/music/paper-lanterns-01-slow-river.mp3',
    lyrics: lines(
      'Paper boat drifting on a quiet stream',
      'Tea going cold while I daydream',
      'Slow river, take your time',
      'Every ripple writes a little rhyme',
      'Window open to the evening air',
      'Soft rain tangled in your hair',
      'Nothing here to rush or prove',
      'Slow river, let me move',
    ),
  },
  {
    id: 'paper-lanterns-02',
    title: 'Lantern Weather',
    albumId: 'paper-lanterns',
    artistId: 'mina-sato',
    trackNo: 2,
    duration: 35.13,
    src: '/music/paper-lanterns-02-lantern-weather.mp3',
    lyrics: lines(
      'Lantern weather, amber skies',
      'Little fires with paper eyes',
      'Float away and do not look down',
      'Carry light across the town',
      'If you fade before the dawn',
      'Leave a glow to lead me on',
      'Lantern weather, hold me close',
      'Warm as honey, soft as snow',
    ),
  },
  {
    id: 'paper-lanterns-03',
    title: 'Tea at Dusk',
    albumId: 'paper-lanterns',
    artistId: 'mina-sato',
    trackNo: 3,
    duration: 39.03,
    src: '/music/paper-lanterns-03-tea-at-dusk.mp3',
    lyrics: lines(
      'Two cups steaming on the wooden floor',
      'Your favorite record by the door',
      'Tea at dusk and the day lets go',
      'Purple fading into indigo',
      'Speak to me in lowercase',
      'Let the quiet fill the space',
      'Stay a little, one more song',
      'Tea at dusk, and we belong',
    ),
  },
  {
    id: 'glass-hours-01',
    title: 'Morning Refraction',
    albumId: 'glass-hours',
    artistId: 'quiet-frame',
    trackNo: 1,
    duration: 42.45,
    src: '/music/glass-hours-01-morning-refraction.mp3',
    lyrics: lines(
      'Light bends softly through the window frame',
      'Morning whispers call my name',
      'Every hour a glass that holds the sun',
      'Slowly melting into one',
      'Breathe the quiet, let it stay',
      'Let the colors find their way',
      'Nothing loud and nothing fast',
      'Morning refraction, make it last',
    ),
  },
  {
    id: 'glass-hours-02',
    title: 'Soft Static',
    albumId: 'glass-hours',
    artistId: 'quiet-frame',
    trackNo: 2,
    duration: 37.75,
    src: '/music/glass-hours-02-soft-static.mp3',
    lyrics: lines(
      'White noise ocean in my room',
      'A gentle hum against the gloom',
      'Soft static blooming in the air',
      'Falling softly everywhere',
      'Signals drifting out of range',
      'Nothing stays and nothing is strange',
      'Hold the quiet like a friend',
      'Soft static, start again',
    ),
  },
  {
    id: 'glass-hours-03',
    title: 'Half-Light',
    albumId: 'glass-hours',
    artistId: 'quiet-frame',
    trackNo: 3,
    duration: 43.65,
    src: '/music/glass-hours-03-half-light.mp3',
    lyrics: lines(
      'Half-light hanging in the trees',
      'Silver rivers in the breeze',
      'Between the night and afternoon',
      'A quiet hour, a quiet room',
      'I can wait for the sun to rise',
      'Watch the colors fill the skies',
      'In the hush before the day',
      'Half-light slowly drifts away',
    ),
  },
  {
    id: 'static-bloom-01',
    title: 'Wild Signal',
    albumId: 'static-bloom',
    artistId: 'rhea-calder',
    trackNo: 1,
    duration: 36.83,
    src: '/music/static-bloom-01-wild-signal.mp3',
    lyrics: lines(
      'Static on the line, but I hear you clear',
      'A wild signal cutting through the fear',
      'Turn the dial and let it rise',
      'Lime green sparks behind your eyes',
      'We bloom in noise, we burn in time',
      'Every glitch becomes a sign',
      'Call me out and call me loud',
      'Wild signal breaking through the cloud',
    ),
  },
  {
    id: 'static-bloom-02',
    title: 'Paper Tiger',
    albumId: 'static-bloom',
    artistId: 'rhea-calder',
    trackNo: 2,
    duration: 39.34,
    src: '/music/static-bloom-02-paper-tiger.mp3',
    lyrics: lines(
      'Paper tiger with a borrowed roar',
      'Tearing at the edges of the bedroom floor',
      'I am not the hero that you thought you knew',
      'I am the color bleeding through',
      'Bite the dark and chase the light',
      'Every cage was built to fight',
      'Burn the map and find the fire',
      'Paper tiger walking on the wire',
    ),
  },
  {
    id: 'static-bloom-03',
    title: 'Bloom in Noise',
    albumId: 'static-bloom',
    artistId: 'rhea-calder',
    trackNo: 3,
    duration: 40.05,
    src: '/music/static-bloom-03-bloom-in-noise.mp3',
    lyrics: lines(
      'Black static garden pushing through the ground',
      'Magenta petals making sound',
      'Disconnect the wires, let it grow',
      'Bloom in noise and let it show',
      'Louder now, the roots are deep',
      'Everything we plant we keep',
      'Raise the volume, lose the choice',
      'Bloom in noise, static bloom',
    ),
  },
]

export const genres = [
  { id: 'Synthwave', color: '#ff2fa8', albumIds: ['neon-tide'] },
  { id: 'Lo-fi', color: '#b06a1f', albumIds: ['paper-lanterns'] },
  { id: 'Ambient', color: '#3a6ea5', albumIds: ['glass-hours'] },
  { id: 'Indie Electronic', color: '#4d7c0f', albumIds: ['static-bloom'] },
]

export const mixes = [
  {
    id: 'mix:daily-1',
    title: 'Daily Mix 1',
    description: 'Kairo Voss, Rhea Calder and more',
    covers: ['/covers/neon-tide.svg', '/covers/static-bloom.svg'],
    color: '#ff4fd8',
    trackIds: [
      'neon-tide-01', 'static-bloom-01', 'neon-tide-02', 'static-bloom-02',
      'neon-tide-03', 'static-bloom-03',
    ],
  },
  {
    id: 'mix:daily-2',
    title: 'Daily Mix 2',
    description: 'Mina Sato, Quiet Frame and more',
    covers: ['/covers/paper-lanterns.svg', '/covers/glass-hours.svg'],
    color: '#9fd3ff',
    trackIds: [
      'paper-lanterns-01', 'glass-hours-01', 'paper-lanterns-02', 'glass-hours-02',
      'paper-lanterns-03', 'glass-hours-03',
    ],
  },
  {
    id: 'mix:drive',
    title: 'Late Night Drive',
    description: 'Neon roads, loud synths, open windows',
    covers: ['/covers/neon-tide.svg', '/covers/static-bloom.svg'],
    color: '#7a2ff2',
    trackIds: ['neon-tide-01', 'static-bloom-01', 'neon-tide-02', 'static-bloom-03', 'neon-tide-03', 'static-bloom-02'],
  },
  {
    id: 'mix:focus',
    title: 'Focus Flow',
    description: 'Soft ambient and lo-fi for deep work',
    covers: ['/covers/glass-hours.svg', '/covers/paper-lanterns.svg'],
    color: '#3a6ea5',
    trackIds: ['glass-hours-02', 'paper-lanterns-01', 'glass-hours-01', 'paper-lanterns-03', 'glass-hours-03', 'paper-lanterns-02'],
  },
  {
    id: 'mix:discover',
    title: 'Discover Weekly',
    description: 'Your weekly mix of new sounds',
    covers: ['/covers/static-bloom.svg', '/covers/paper-lanterns.svg'],
    color: '#b6f34a',
    trackIds: [
      'paper-lanterns-01', 'static-bloom-02', 'neon-tide-03', 'glass-hours-01',
      'paper-lanterns-03', 'neon-tide-02', 'static-bloom-03', 'glass-hours-02',
      'paper-lanterns-02', 'neon-tide-01', 'glass-hours-03', 'static-bloom-01',
    ],
  },
]

export const trackById = Object.fromEntries(tracks.map((t) => [t.id, t]))
export const albumById = Object.fromEntries(albums.map((a) => [a.id, a]))
export const artistById = Object.fromEntries(artists.map((a) => [a.id, a]))
export const mixById = Object.fromEntries(mixes.map((m) => [m.id, m]))

export function albumTracks(albumId) {
  return tracks.filter((t) => t.albumId === albumId)
}

export function albumOf(track) {
  return track && track.albumId ? albumById[track.albumId] || null : null
}

export function artistNameOf(track) {
  if (!track) return ''
  if (track.artistId && artistById[track.artistId]) return artistById[track.artistId].name
  return track.artist || 'Local file'
}

export function artistTracks(artistId) {
  return tracks.filter((t) => t.artistId === artistId)
}

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function formatTotal(sec) {
  const m = Math.round(sec / 60)
  if (m >= 60) return `${Math.floor(m / 60)} hr ${m % 60} min`
  return `${m} min`
}
