// Audio engine: one HTMLAudioElement routed through a Web Audio graph
// (6-band equalizer -> bass boost -> reverb -> fades -> balance -> analyser -> speakers).

export const EQ_BANDS = [
  { label: '60', type: 'lowshelf', freq: 60 },
  { label: '170', type: 'peaking', freq: 170 },
  { label: '350', type: 'peaking', freq: 350 },
  { label: '1k', type: 'peaking', freq: 1000 },
  { label: '3.5k', type: 'peaking', freq: 3500 },
  { label: '10k', type: 'highshelf', freq: 10000 },
]

export const EQ_PRESETS = {
  Flat: [0, 0, 0, 0, 0, 0],
  'Bass Boost': [8, 6, 3, 0, 0, -1],
  'Bass + Treble': [7, 4, 0, 0, 3, 7],
  Vocal: [-2, 0, 3, 5, 3, 1],
  'Treble Boost': [-1, 0, 0, 1, 4, 8],
  Loudness: [6, 3, -1, 2, 4, 6],
  Electronic: [5, 4, 1, 0, 2, 5],
}

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

function makeImpulse(ctx, seconds = 1.9, decay = 2.8) {
  const rate = ctx.sampleRate
  const len = Math.floor(rate * seconds)
  const buf = ctx.createBuffer(2, len, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    let last = 0
    for (let i = 0; i < len; i++) {
      const t = i / len
      // Smoothed noise so the tail sounds like a soft room, not white hiss.
      const white = Math.random() * 2 - 1
      last = last * 0.62 + white * 0.38
      data[i] = last * Math.pow(1 - t, decay) * (1 - t * 0.2)
    }
  }
  return buf
}

export class AudioEngine {
  constructor() {
    this.audio = new Audio()
    this.audio.preload = 'auto'
    this.audio.crossOrigin = 'anonymous'
    this.ctx = null
    this.gain = null
    this.filters = []
    this.bassBoost = null
    this.reverb = null
    this.reverbWet = null
    this.reverbDry = null
    this.panner = null
    this.analyser = null
    this.pendingEq = [0, 0, 0, 0, 0, 0]
    this.pendingBass = 0
    this.pendingReverb = 0
    this.pendingBalance = 0
    this.onEnded = null
    this.onError = null
    this.onTime = null
    this.onMeta = null

    this.audio.addEventListener('ended', () => this.onEnded && this.onEnded())
    this.audio.addEventListener('error', () => {
      if (this.audio.src && this.onError) this.onError()
    })
    this.audio.addEventListener('timeupdate', () => {
      if (this.onTime) this.onTime(this.audio.currentTime, this.audio.duration)
    })
    this.audio.addEventListener('loadedmetadata', () => {
      if (this.onMeta) this.onMeta(this.audio.duration)
    })
  }

  ensureGraph() {
    if (this.ctx) return
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    try {
      this.ctx = new Ctx()
      const source = this.ctx.createMediaElementSource(this.audio)
      let node = source
      this.filters = EQ_BANDS.map((b) => {
        const f = this.ctx.createBiquadFilter()
        f.type = b.type
        f.frequency.value = b.freq
        f.Q.value = 1
        f.gain.value = this.pendingEq[this.filters.length] || 0
        node.connect(f)
        node = f
        return f
      })

      // Audio Lab: extra low shelf for bass boost.
      this.bassBoost = this.ctx.createBiquadFilter()
      this.bassBoost.type = 'lowshelf'
      this.bassBoost.frequency.value = 110
      this.bassBoost.gain.value = this.pendingBass
      node.connect(this.bassBoost)

      // Audio Lab: reverb send (dry path + convolution tail).
      this.reverb = this.ctx.createConvolver()
      this.reverb.buffer = makeImpulse(this.ctx)
      this.reverbDry = this.ctx.createGain()
      this.reverbWet = this.ctx.createGain()
      this.reverbDry.gain.value = 1 - this.pendingReverb * 0.35
      this.reverbWet.gain.value = this.pendingReverb * 0.6
      node = this.bassBoost
      node.connect(this.reverbDry)
      node.connect(this.reverb)
      this.reverb.connect(this.reverbWet)

      this.gain = this.ctx.createGain()
      this.gain.gain.value = 1
      this.reverbDry.connect(this.gain)
      this.reverbWet.connect(this.gain)

      this.panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 128
      this.analyser.smoothingTimeConstant = 0.78

      if (this.panner) {
        this.panner.pan.value = this.pendingBalance
        this.gain.connect(this.panner)
        this.panner.connect(this.analyser)
      } else {
        this.gain.connect(this.analyser)
      }
      this.analyser.connect(this.ctx.destination)
    } catch (e) {
      // Web Audio is unavailable: the audio element still plays on its own.
      this.ctx = null
    }
  }

  async startTrack(src, fadeIn = 0) {
    this.ensureGraph()
    this.audio.src = src
    this.audio.load()
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume()
      } catch (e) {
        /* ignore */
      }
    }
    this.setGain(fadeIn > 0 ? 0 : 1, 0)
    try {
      await this.audio.play()
      if (fadeIn > 0) this.setGain(1, fadeIn)
      return true
    } catch (e) {
      return false
    }
  }

  async resume() {
    this.ensureGraph()
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume()
      } catch (e) {
        /* ignore */
      }
    }
    this.setGain(1, 0.15)
    try {
      await this.audio.play()
      return true
    } catch (e) {
      return false
    }
  }

  pause() {
    this.audio.pause()
  }

  seek(time) {
    if (!isFinite(time)) return
    try {
      this.audio.currentTime = Math.max(0, Math.min(time, this.audio.duration || time))
    } catch (e) {
      /* ignore */
    }
  }

  setVolume(v) {
    this.audio.volume = clamp(v)
  }

  setRate(r) {
    this.audio.playbackRate = clamp(r, 0.5, 2.5)
  }

  setPreservesPitch(on) {
    const v = !!on
    this.audio.preservesPitch = v
    this.audio.mozPreservesPitch = v
    this.audio.webkitPreservesPitch = v
  }

  setEq(gains) {
    this.pendingEq = gains.slice()
    if (!this.ctx) return
    this.filters.forEach((f, i) => {
      f.gain.value = gains[i] || 0
    })
  }

  setBassBoost(db) {
    this.pendingBass = clamp(Number(db) || 0, 0, 15)
    if (this.bassBoost && this.ctx) {
      const now = this.ctx.currentTime
      this.bassBoost.gain.cancelScheduledValues(now)
      this.bassBoost.gain.setTargetAtTime(this.pendingBass, now, 0.05)
    }
  }

  setReverb(amount) {
    this.pendingReverb = clamp(Number(amount) || 0, 0, 1)
    if (!this.ctx || !this.reverbWet) return
    const now = this.ctx.currentTime
    this.reverbWet.gain.setTargetAtTime(this.pendingReverb * 0.6, now, 0.08)
    this.reverbDry.gain.setTargetAtTime(1 - this.pendingReverb * 0.35, now, 0.08)
  }

  setBalance(value) {
    this.pendingBalance = clamp(Number(value) || 0, -1, 1)
    if (this.panner && this.ctx) {
      const now = this.ctx.currentTime
      this.panner.pan.setTargetAtTime(this.pendingBalance, now, 0.04)
    }
  }

  // Automix: cut the bass while one track fades into the next one.
  duckBass(seconds) {
    if (!this.bassBoost || !this.ctx) return
    const now = this.ctx.currentTime
    const param = this.bassBoost.gain
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    param.linearRampToValueAtTime(Math.max(-18, this.pendingBass - 16), now + Math.max(0.12, seconds))
  }

  releaseBass(seconds = 1.2) {
    if (!this.bassBoost || !this.ctx) return
    const now = this.ctx.currentTime
    const param = this.bassBoost.gain
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    param.linearRampToValueAtTime(this.pendingBass, now + Math.max(0.2, seconds))
  }

  setGain(v, seconds = 0) {
    if (!this.gain || !this.ctx) return
    const now = this.ctx.currentTime
    const param = this.gain.gain
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    if (seconds > 0) param.linearRampToValueAtTime(v, now + seconds)
    else param.setValueAtTime(v, now)
  }

  getSpectrum(arr) {
    if (!this.analyser) return false
    this.analyser.getByteFrequencyData(arr)
    return true
  }

  // "Stats for nerds": live details about the audio path.
  getStats() {
    const a = this.audio
    let bufferedAhead = 0
    try {
      for (let i = 0; i < a.buffered.length; i++) {
        if (a.buffered.start(i) <= a.currentTime && a.buffered.end(i) >= a.currentTime) {
          bufferedAhead = Math.max(0, a.buffered.end(i) - a.currentTime)
          break
        }
      }
    } catch (e) {
      bufferedAhead = 0
    }
    const src = a.currentSrc || a.src || ''
    let format = 'none'
    if (src) {
      const clean = src.split('?')[0]
      const ext = (clean.match(/\.([a-z0-9]+)$/i) || [])[1] || ''
      const type = ext ? ext.toUpperCase() : 'audio'
      format = src.startsWith('blob:') ? `${type} (cached blob)` : ext ? `${type} · 128 kbps` : 'audio'
    }
    const ctx = this.ctx
    return {
      format,
      webAudio: !!ctx,
      ctxState: ctx ? ctx.state : 'off',
      sampleRate: ctx ? ctx.sampleRate : a.sampleRate || null,
      channels: ctx ? ctx.destination.channelCount : null,
      baseLatency: ctx && Number.isFinite(ctx.baseLatency) ? ctx.baseLatency * 1000 : null,
      outputLatency: ctx && Number.isFinite(ctx.outputLatency) ? ctx.outputLatency * 1000 : null,
      bufferAhead: bufferedAhead,
      readyState: a.readyState,
      rate: a.playbackRate,
      pitchLock: !!a.preservesPitch,
      reverb: this.pendingReverb,
      bassBoost: this.pendingBass,
      balance: this.pendingBalance,
      volume: a.volume,
      duration: isFinite(a.duration) ? a.duration : 0,
    }
  }
}
