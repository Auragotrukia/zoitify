// Audio engine.
// On the web: one HTMLAudioElement routed through a Web Audio graph
// (6-band equalizer -> bass boost -> reverb -> fades -> balance -> analyser -> speakers).
// On Android: remote and bundled streams play in the native Media3/ExoPlayer
// service (background playback, notification and lock screen controls). Streams
// that need extras (blob: offline copies, Web Audio effects on the graph) keep
// using the Web Audio path.

import { hasNativePlayback, bindNativeEvents, ZoitifyNative } from './nativePlayer'
import { isLosslessQuality, qualityBadge } from './sources'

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
    this.native = hasNativePlayback()
    this.nativeActive = false
    this.nativeSrc = ''
    this.nativeFallbackTried = false
    this.nativeTimer = null
    this.nativeState = null
    this.nativeSpeed = 1
    this.streamInfo = null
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
    this.onNext = null
    this.onPrev = null

    if (this.native) {
      // Shadow object: the UI reads engine.audio.ended / engine.audio.src.
      this.audio = { ended: false, src: '', currentTime: 0, duration: 0, playbackRate: 1, volume: 1 }
      this._bindNative()
    } else {
      this._setupWebAudio()
    }
  }

  _setupWebAudio() {
    this.audio = new Audio()
    this.audio.preload = 'auto'
    this.audio.crossOrigin = 'anonymous'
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

  _bindNative() {
    bindNativeEvents({
      state: (s) => this._onNativeState(s),
      ended: () => {
        this.audio.ended = true
        if (this.onEnded) this.onEnded()
      },
      error: (e) => this._handleNativeError(e),
      next: () => this.onNext && this.onNext(),
      prev: () => this.onPrev && this.onPrev(),
    })
  }

  // Info about the stream that was just resolved (source name, headers, quality).
  setStreamInfo(info) {
    this.streamInfo = info || null
  }

  _toNativeUrl(src) {
    if (!src || typeof src !== 'string') return null
    if (/^(blob:|data:)/i.test(src)) return null
    try {
      const origin = window.location.origin
      if (src.startsWith('/')) return 'asset:///public' + src.split('?')[0].split('#')[0]
      const u = new URL(src, origin)
      if (u.origin === origin) return 'asset:///public' + u.pathname
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.href
    } catch (e) {
      /* not a URL */
    }
    return null
  }

  _startPolling() {
    this._stopPolling()
    this.nativeTimer = setInterval(() => {
      if (!this.nativeActive || !this.native) return
      ZoitifyNative.getState()
        .then((s) => {
          if (this.nativeActive && s) this._onNativeState(s)
        })
        .catch(() => {})
    }, 400)
  }

  _stopPolling() {
    if (this.nativeTimer) clearInterval(this.nativeTimer)
    this.nativeTimer = null
  }

  _onNativeState(s) {
    this.nativeState = s
    const dur = isFinite(Number(s.durationMs)) && Number(s.durationMs) > 0 ? Number(s.durationMs) / 1000 : 0
    const pos = Number(s.positionMs) > 0 ? Number(s.positionMs) / 1000 : 0
    this.audio.currentTime = pos
    this.audio.duration = dur
    this.audio.ended = !!s.ended
    if (s.speed) this.audio.playbackRate = Number(s.speed)
    if (dur > 0 && dur !== this._lastNativeDur) {
      this._lastNativeDur = dur
      if (this.onMeta) this.onMeta(dur)
    }
    if (this.onTime) this.onTime(pos, dur)
  }

  _handleNativeError(e) {
    const src = this.nativeSrc
    if (src && !this.nativeFallbackTried) {
      // Native playback failed: try once more with the WebView audio element.
      this.nativeFallbackTried = true
      this.nativeActive = false
      this._stopPolling()
      ZoitifyNative.stop().catch(() => {})
      this._startWebTrack(src, 0).then((ok) => {
        if (!ok && this.onError) this.onError()
      })
      return
    }
    this.nativeActive = false
    this._stopPolling()
    if (this.onError) this.onError((e && e.message) || 'Playback failed')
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
    const nativeUrl = this.native ? this._toNativeUrl(src) : null
    if (nativeUrl) {
      try {
        this._stopPolling()
        this.nativeActive = true
        this.nativeSrc = src
        this.nativeFallbackTried = false
        this._lastNativeDur = 0
        this.audio.ended = false
        this.audio.src = src
        const info = this.streamInfo || {}
        const payload = { url: nativeUrl, headers: info.headers || {}, autoplay: true }
        const meta = info.meta || {}
        if (meta.id) payload.id = String(meta.id)
        if (meta.title) payload.title = meta.title
        if (meta.artist) payload.artist = meta.artist
        if (meta.album) payload.album = meta.album
        if (meta.artwork) payload.artwork = meta.artwork
        await ZoitifyNative.load(payload)
        this._startPolling()
        return true
      } catch (e) {
        this.nativeActive = false
        /* fall back to the WebView audio element */
      }
    }
    this.nativeActive = false
    return this._startWebTrack(src, fadeIn)
  }

  async _startWebTrack(src, fadeIn = 0) {
    if (!(this.audio instanceof Audio)) this._setupWebAudio()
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
    if (this.nativeActive) {
      try {
        await ZoitifyNative.play()
        return true
      } catch (e) {
        return false
      }
    }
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
    if (this.nativeActive) {
      ZoitifyNative.pause().catch(() => {})
      return
    }
    if (this.audio.pause) this.audio.pause()
  }

  stop() {
    if (this.nativeActive) {
      this.nativeActive = false
      this._stopPolling()
      ZoitifyNative.stop().catch(() => {})
    }
    if (this.audio.pause) this.audio.pause()
  }

  seek(time) {
    if (!isFinite(time)) return
    const target = Math.max(0, time)
    if (this.nativeActive) {
      this.audio.currentTime = target
      ZoitifyNative.seek({ positionMs: Math.round(target * 1000) }).catch(() => {})
      return
    }
    try {
      this.audio.currentTime = Math.max(0, Math.min(target, this.audio.duration || target))
    } catch (e) {
      /* ignore */
    }
  }

  setVolume(v) {
    const vol = clamp(v)
    if (this.nativeActive) ZoitifyNative.setVolume({ volume: vol }).catch(() => {})
    if (this.audio instanceof Audio) this.audio.volume = vol
    else this.audio.volume = vol
  }

  setRate(r) {
    const speed = clamp(r, 0.5, 2.5)
    this.nativeSpeed = speed
    if (this.nativeActive) {
      ZoitifyNative.setPlaybackParams({ speed, pitch: this._pitchLock === false ? speed : 1 }).catch(() => {})
    }
    if (this.audio instanceof Audio) this.audio.playbackRate = speed
  }

  setPreservesPitch(on) {
    const v = !!on
    this._pitchLock = v
    if (this.nativeActive) {
      ZoitifyNative.setPlaybackParams({ speed: this.nativeSpeed, pitch: v ? 1 : this.nativeSpeed }).catch(() => {})
    }
    if (this.audio instanceof Audio) {
      this.audio.preservesPitch = v
      this.audio.mozPreservesPitch = v
      this.audio.webkitPreservesPitch = v
    }
  }

  setEq(gains) {
    this.pendingEq = gains.slice()
    if (this.native) ZoitifyNative.setEqualizer({ gains: gains.slice() }).catch(() => {})
    if (!this.ctx) return
    this.filters.forEach((f, i) => {
      f.gain.value = gains[i] || 0
    })
  }

  setBassBoost(db) {
    this.pendingBass = clamp(Number(db) || 0, 0, 15)
    if (this.native) ZoitifyNative.setBassBoost({ strength: this.pendingBass / 15 }).catch(() => {})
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
    // Native volume fades are not implemented; the Media3 path starts at full volume.
    if (this.nativeActive) return
    if (!this.gain || !this.ctx) return
    const now = this.ctx.currentTime
    const param = this.gain.gain
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    if (seconds > 0) param.linearRampToValueAtTime(v, now + seconds)
    else param.setValueAtTime(v, now)
  }

  getSpectrum(arr) {
    if (this.nativeActive) return false
    if (!this.analyser) return false
    this.analyser.getByteFrequencyData(arr)
    return true
  }

  // "Stats for nerds": live details about the audio path.
  getStats() {
    const info = this.streamInfo || {}
    const q = info.quality || {}
    if (this.nativeActive) {
      const s = this.nativeState || {}
      const a = s.audio || {}
      const codec = (a.codecs || a.mimeType || q.codec || '').split('/').pop()
      const bitrate = a.bitrate > 0 ? a.bitrate : q.bitrate
      const sampleRate = a.sampleRate > 0 ? a.sampleRate : q.sampleRate
      const channels = a.channelCount > 0 ? a.channelCount : q.channels
      const merged = {
        codec: codec || q.codec || '',
        bitrate,
        sampleRate,
        bitDepth: q.bitDepth,
        channels,
        lossless: q.lossless,
        hires: q.hires,
        dolbyAtmos: q.dolbyAtmos,
      }
      const lossless = isLosslessQuality({ ...merged, lossless: q.lossless })
      const hires = q.hires === true || (lossless && (sampleRate > 48000 || Number(q.bitDepth) > 16))
      const badge = qualityBadge({ ...merged, lossless: lossless || q.lossless, hires })
      const parts = [codec ? String(codec).toUpperCase() : 'audio']
      if (q.bitDepth) parts.push(`${q.bitDepth}-bit`)
      if (bitrate > 0) parts.push(`${Math.round(bitrate / 1000)} kbps`)
      if (sampleRate > 0) parts.push(`${(sampleRate / 1000).toFixed(sampleRate % 1000 ? 1 : 0)} kHz`)
      if (channels > 2) parts.push(`${channels} ch`)
      return {
        format: parts.join(' · '),
        engine: 'Media3 / ExoPlayer',
        source: info.source || '',
        badge,
        codec: codec ? String(codec).toUpperCase() : '',
        bitrate: bitrate || 0,
        bitDepth: q.bitDepth || 0,
        sampleRate: sampleRate || null,
        channels: channels || null,
        lossless: lossless || q.lossless === true,
        hires,
        dolbyAtmos: q.dolbyAtmos === true,
        declaredQuality: q.declared === true,
        webAudio: false,
        ctxState: 'native',
        baseLatency: null,
        outputLatency: null,
        bufferAhead: s.bufferedMs && s.positionMs ? Math.max(0, (s.bufferedMs - s.positionMs) / 1000) : 0,
        readyState: 4,
        rate: s.speed || 1,
        pitchLock: this._pitchLock !== false,
        reverb: 0,
        bassBoost: this.pendingBass,
        balance: 0,
        volume: s.volume != null ? s.volume : 1,
        duration: s.durationMs > 0 ? s.durationMs / 1000 : 0,
      }
    }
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
    let ext = ''
    if (src) {
      const clean = src.split('?')[0]
      ext = (clean.match(/\.([a-z0-9]+)$/i) || [])[1] || ''
      const type = ext ? ext.toUpperCase() : 'audio'
      format = src.startsWith('blob:') ? `${type} (cached blob)` : ext ? `${type} · 128 kbps` : 'audio'
    }
    const lossless = isLosslessQuality({ ...q, codec: q.codec || ext }) || /flac|wav|alac|aiff/i.test(ext)
    const hires = q.hires === true || (lossless && Number(q.sampleRate) > 48000)
    const badge = qualityBadge({ ...q, codec: q.codec || ext, lossless, hires })
    const ctx = this.ctx
    return {
      format,
      badge,
      engine: ctx ? 'Web Audio' : 'WebView audio element',
      source: info.source || '',
      codec: q.codec || (ext ? ext.toUpperCase() : ''),
      bitrate: q.bitrate || 0,
      bitDepth: q.bitDepth || 0,
      sampleRate: q.sampleRate || null,
      lossless,
      hires,
      dolbyAtmos: q.dolbyAtmos === true,
      declaredQuality: q.declared === true,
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
