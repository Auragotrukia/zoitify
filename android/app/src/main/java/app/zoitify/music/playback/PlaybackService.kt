package app.zoitify.music.playback

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.net.Uri
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import app.zoitify.music.MainActivity
import com.getcapacitor.JSObject
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.ln

/**
 * HTTP data source factory whose delegate can be swapped before each track, so
 * every stream can carry its own request headers (some providers need them).
 */
@androidx.annotation.OptIn(markerClass = [UnstableApi::class])
class SwitchableHttpDataSourceFactory : HttpDataSource.Factory {
    @Volatile
    private var headers: Map<String, String> = emptyMap()

    /** Replaces the request headers used for the next created data sources. */
    fun updateHeaders(next: Map<String, String>) {
        headers = next
    }

    override fun createDataSource(): HttpDataSource {
        return DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15000)
            .setReadTimeoutMs(25000)
            .setDefaultRequestProperties(headers)
            .createDataSource()
    }

    override fun setDefaultRequestProperties(defaultRequestProperties: Map<String, String>): HttpDataSource.Factory {
        headers = defaultRequestProperties
        return this
    }
}

/**
 * Foreground playback service built on Media3 (ExoPlayer + MediaSessionService).
 * It plays one resolved stream at a time; the queue, shuffle and repeat logic
 * stays in the UI layer, which sends the next track when "ended"/"next"/"prev"
 * events arrive. MediaSession gives notification, lock screen, headset and
 * Android Auto media-button control for free.
 */
@androidx.annotation.OptIn(markerClass = [UnstableApi::class])
class PlaybackService : MediaSessionService() {
    private var player: ExoPlayer? = null
    private var session: MediaSession? = null
    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null
    private var eqGains: FloatArray = floatArrayOf(0f, 0f, 0f, 0f, 0f, 0f)
    private var bassStrength: Int = 0
    private val httpFactory = SwitchableHttpDataSourceFactory()

    override fun onCreate() {
        super.onCreate()
        val attrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()
        // DefaultDataSource handles http(s) (through the switchable factory) as
        // well as asset:/// URLs for the music bundled in the APK.
        val p = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(this, httpFactory)))
            .setAudioAttributes(attrs, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
        player = p
        p.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                publishState()
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) PlaybackBridge.emit("ended")
                publishState()
            }

            override fun onPlayerError(error: PlaybackException) {
                val data = JSObject()
                data.put("code", error.errorCodeName)
                data.put("message", error.message ?: "Playback failed")
                PlaybackBridge.emit("error", data)
                publishState()
            }

            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                attachEffects(audioSessionId)
            }

            override fun onPlaybackParametersChanged(playbackParameters: PlaybackParameters) {
                publishState()
            }

            override fun onSkipSilenceEnabledChanged(skipSilenceEnabled: Boolean) {
                publishState()
            }
        })

        // Wrap the player so the notification / lock screen next & previous
        // buttons ask the UI to change track instead of skipping a one-item queue.
        val wrapped = object : ForwardingPlayer(p) {
            override fun getAvailableCommands(): Player.Commands =
                super.getAvailableCommands().buildUpon()
                    .add(Player.COMMAND_SEEK_TO_NEXT)
                    .add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                    .add(Player.COMMAND_SEEK_TO_PREVIOUS)
                    .add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
                    .build()

            override fun seekToNext() {
                PlaybackBridge.emit("next")
            }

            override fun seekToNextMediaItem() {
                PlaybackBridge.emit("next")
            }

            override fun seekToPrevious() {
                PlaybackBridge.emit("prev")
            }

            override fun seekToPreviousMediaItem() {
                PlaybackBridge.emit("prev")
            }
        }

        val launch = packageManager.getLaunchIntentForPackage(packageName)
            ?: Intent(this, MainActivity::class.java)
        launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pending = PendingIntent.getActivity(
            this,
            0,
            launch,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        session = MediaSession.Builder(this, wrapped).setSessionActivity(pending).build()
        PlaybackBridge.service = this
        publishState()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent != null) {
            try {
                handle(intent)
            } catch (e: Throwable) {
                val data = JSObject()
                data.put("code", "COMMAND_FAILED")
                data.put("message", e.message ?: "Playback command failed")
                PlaybackBridge.emit("error", data)
            }
        }
        return super.onStartCommand(intent, flags, startId)
    }

    override fun onDestroy() {
        PlaybackBridge.service = null
        releaseEffects()
        try {
            session?.run {
                player.release()
                release()
            }
        } catch (_: Throwable) {
            // ignore: service is going away
        }
        session = null
        player = null
        super.onDestroy()
    }

    private fun handle(intent: Intent) {
        val p = player ?: return
        when (intent.action) {
            ACTION_LOAD -> {
                val url = intent.getStringExtra(EXTRA_URL) ?: return
                if (!url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("asset:///")) return
                httpFactory.updateHeaders(parseHeaders(intent.getStringExtra(EXTRA_HEADERS)))
                val artwork = intent.getStringExtra(EXTRA_ARTWORK)?.takeIf { it.isNotBlank() }
                val meta = MediaMetadata.Builder()
                    .setTitle(intent.getStringExtra(EXTRA_TITLE) ?: "Zoitify")
                    .setArtist(intent.getStringExtra(EXTRA_ARTIST) ?: "")
                    .setAlbumTitle(intent.getStringExtra(EXTRA_ALBUM) ?: "")
                    .setArtworkUri(artwork?.let { Uri.parse(it) })
                    .build()
                val item = MediaItem.Builder()
                    .setUri(Uri.parse(url))
                    .setMediaId(intent.getStringExtra(EXTRA_ID) ?: url)
                    .setMediaMetadata(meta)
                    .build()
                p.setMediaItem(item)
                p.prepare()
                p.playWhenReady = intent.getBooleanExtra(EXTRA_AUTOPLAY, true)
            }

            ACTION_PLAY -> p.play()
            ACTION_PAUSE -> p.pause()
            ACTION_SEEK -> p.seekTo(intent.getLongExtra(EXTRA_MS, 0L).coerceAtLeast(0L))
            ACTION_VOLUME -> p.volume = intent.getFloatExtra(EXTRA_VOLUME, 1f).coerceIn(0f, 1f)
            ACTION_PARAMS -> {
                val speed = intent.getFloatExtra(EXTRA_SPEED, 1f).coerceIn(0.25f, 4f)
                val pitch = intent.getFloatExtra(EXTRA_PITCH, 1f).coerceIn(0.25f, 4f)
                p.playbackParameters = PlaybackParameters(speed, pitch)
            }

            ACTION_SKIP_SILENCE -> p.skipSilenceEnabled = intent.getBooleanExtra(EXTRA_ENABLED, false)
            ACTION_EQ -> {
                eqGains = intent.getFloatArrayExtra(EXTRA_GAINS) ?: eqGains
                applyEq()
            }

            ACTION_BASS -> {
                bassStrength = intent.getIntExtra(EXTRA_STRENGTH, 0).coerceIn(0, 1000)
                applyBass()
            }

            ACTION_STOP -> {
                p.stop()
                p.clearMediaItems()
                stopSelf()
            }
        }
        publishState()
    }

    private fun parseHeaders(raw: String?): Map<String, String> {
        if (raw.isNullOrBlank()) return emptyMap()
        return try {
            val obj = JSONObject(raw)
            val out = LinkedHashMap<String, String>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                val value = obj.optString(key, "")
                if (key.isNotBlank() && value.isNotBlank()) out[key] = value
            }
            out
        } catch (_: Throwable) {
            emptyMap()
        }
    }

    private fun attachEffects(sessionId: Int) {
        releaseEffects()
        if (sessionId == C.AUDIO_SESSION_ID_UNSET || sessionId <= 0) return
        try {
            equalizer = Equalizer(0, sessionId)
            applyEq()
        } catch (_: Throwable) {
            equalizer = null
        }
        try {
            bassBoost = BassBoost(0, sessionId)
            applyBass()
        } catch (_: Throwable) {
            bassBoost = null
        }
    }

    private fun releaseEffects() {
        try {
            equalizer?.release()
        } catch (_: Throwable) {
            // ignore
        }
        try {
            bassBoost?.release()
        } catch (_: Throwable) {
            // ignore
        }
        equalizer = null
        bassBoost = null
    }

    /** Maps the app's 6 graphic bands (dB) onto the device equalizer's bands. */
    private fun applyEq() {
        val eq = equalizer ?: return
        try {
            val jsFreqs = doubleArrayOf(60.0, 170.0, 350.0, 1000.0, 3500.0, 10000.0)
            val range = eq.bandLevelRange
            val minMb = range[0].toInt()
            val maxMb = range[1].toInt()
            val bands = eq.numberOfBands.toInt()
            for (band in 0 until bands) {
                val centerHz = eq.getCenterFreq(band.toShort()).toInt() / 1000.0
                if (centerHz <= 0.0) continue
                val gainDb = interpolateGain(centerHz, jsFreqs, eqGains)
                val levelMb = (gainDb * 100.0).toInt().coerceIn(minMb, maxMb)
                eq.setBandLevel(band.toShort(), levelMb.toShort())
            }
            eq.enabled = eqGains.any { abs(it) > 0.01f }
        } catch (_: Throwable) {
            // device equalizer is optional
        }
    }

    private fun interpolateGain(freq: Double, freqs: DoubleArray, gains: FloatArray): Double {
        if (freq <= freqs.first()) return gains.first().toDouble()
        if (freq >= freqs.last()) return gains.last().toDouble()
        for (i in 0 until freqs.size - 1) {
            val a = freqs[i]
            val b = freqs[i + 1]
            if (freq in a..b) {
                val t = (ln(freq) - ln(a)) / (ln(b) - ln(a))
                return gains[i] + (gains[i + 1] - gains[i]) * t
            }
        }
        // Fallback (should not happen): nearest band on a log scale.
        var best = 0
        var bestDist = Double.MAX_VALUE
        for (i in freqs.indices) {
            val d = abs(ln(freq) - ln(freqs[i]))
            if (d < bestDist) {
                bestDist = d
                best = i
            }
        }
        return gains[best].toDouble()
    }

    private fun applyBass() {
        val bb = bassBoost ?: return
        try {
            bb.setStrength(bassStrength.toShort())
            bb.enabled = bassStrength > 0
        } catch (_: Throwable) {
            // device bass boost is optional
        }
    }

    fun readState(): JSObject {
        val p = player ?: return JSObject()
        val data = JSObject()
        data.put("isPlaying", p.isPlaying)
        data.put("positionMs", p.currentPosition)
        val duration = p.duration
        data.put("durationMs", if (duration == C.TIME_UNSET) -1L else duration)
        data.put("bufferedMs", p.bufferedPosition)
        data.put("playbackState", p.playbackState)
        data.put("ended", p.playbackState == Player.STATE_ENDED)
        data.put("speed", p.playbackParameters.speed.toDouble())
        data.put("pitch", p.playbackParameters.pitch.toDouble())
        data.put("volume", p.volume.toDouble())
        data.put("skipSilence", p.skipSilenceEnabled)
        val format = p.audioFormat
        val audio = JSObject()
        audio.put("mimeType", format?.sampleMimeType ?: "")
        audio.put("codecs", format?.codecs ?: "")
        audio.put("bitrate", format?.bitrate ?: -1)
        audio.put("sampleRate", format?.sampleRate ?: -1)
        audio.put("channelCount", format?.channelCount ?: -1)
        data.put("audio", audio)
        return data
    }

    private fun publishState() {
        PlaybackBridge.publish(readState())
    }

    companion object {
        const val ACTION_LOAD = "app.zoitify.music.action.LOAD"
        const val ACTION_PLAY = "app.zoitify.music.action.PLAY"
        const val ACTION_PAUSE = "app.zoitify.music.action.PAUSE"
        const val ACTION_SEEK = "app.zoitify.music.action.SEEK"
        const val ACTION_STOP = "app.zoitify.music.action.STOP"
        const val ACTION_VOLUME = "app.zoitify.music.action.VOLUME"
        const val ACTION_PARAMS = "app.zoitify.music.action.PARAMS"
        const val ACTION_SKIP_SILENCE = "app.zoitify.music.action.SKIP_SILENCE"
        const val ACTION_EQ = "app.zoitify.music.action.EQ"
        const val ACTION_BASS = "app.zoitify.music.action.BASS"

        const val EXTRA_URL = "url"
        const val EXTRA_ID = "id"
        const val EXTRA_TITLE = "title"
        const val EXTRA_ARTIST = "artist"
        const val EXTRA_ALBUM = "album"
        const val EXTRA_ARTWORK = "artwork"
        const val EXTRA_HEADERS = "headers"
        const val EXTRA_AUTOPLAY = "autoplay"
        const val EXTRA_MS = "ms"
        const val EXTRA_VOLUME = "volume"
        const val EXTRA_SPEED = "speed"
        const val EXTRA_PITCH = "pitch"
        const val EXTRA_ENABLED = "enabled"
        const val EXTRA_GAINS = "gains"
        const val EXTRA_STRENGTH = "strength"

        fun command(context: Context, action: String): Intent =
            Intent(context, PlaybackService::class.java).setAction(action)
    }
}
