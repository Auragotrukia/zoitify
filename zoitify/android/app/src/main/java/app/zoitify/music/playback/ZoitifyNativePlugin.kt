package app.zoitify.music.playback

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.activity.result.ActivityResult
import app.zoitify.music.auth.DiscordLoginActivity
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Capacitor bridge for the native layer:
 *  - Media3 / ExoPlayer background playback (PlaybackService)
 *  - InnerTubeX search and stream resolution (InnerTubeSource)
 *  - In-app Discord login (DiscordLoginActivity)
 */
@CapacitorPlugin(name = "ZoitifyNative")
class ZoitifyNativePlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val main = Handler(Looper.getMainLooper())
    private var innerTube: InnerTubeSource? = null

    /* ------------------------------------------------------- Discord in-app login */

    /** Opens the real discord.com/login page in a WebView and returns the account token. */
    @PluginMethod
    fun discordLogin(call: PluginCall) {
        if (DiscordLoginActivity.isRunning) {
            call.reject("Discord sign-in is already open")
            return
        }
        try {
            val intent = Intent(context, DiscordLoginActivity::class.java)
            startActivityForResult(call, intent, "discordLoginResult")
        } catch (e: Throwable) {
            call.reject(e.message ?: "Could not open Discord sign-in")
        }
    }

    @ActivityCallback
    fun discordLoginResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        val token = data?.getStringExtra(DiscordLoginActivity.EXTRA_TOKEN).orEmpty()
        if (result.resultCode == Activity.RESULT_OK && token.isNotEmpty()) {
            val ret = JSObject()
            ret.put("token", token)
            call.resolve(ret)
            return
        }
        val error = data?.getStringExtra(DiscordLoginActivity.EXTRA_ERROR)
            ?: "Discord sign-in cancelled"
        call.reject(error)
    }

    /** Clears the Discord cookies and web storage held by the login WebView. */
    @PluginMethod
    fun discordClearWebSession(call: PluginCall) {
        try {
            DiscordLoginActivity.clearWebSession()
            call.resolve(JSObject())
        } catch (e: Throwable) {
            call.reject(e.message ?: "Could not clear the Discord web session")
        }
    }

    override fun load() {
        PlaybackBridge.listener = object : PlaybackBridge.Listener {
            override fun onEvent(event: String, data: JSObject) {
                main.post {
                    try {
                        notifyListeners(event, data)
                    } catch (_: Throwable) {
                        // the WebView can be gone while the service keeps playing
                    }
                }
            }
        }
    }

    override fun handleOnDestroy() {
        PlaybackBridge.listener = null
        try {
            innerTube?.close()
        } catch (_: Throwable) {
            // ignore
        }
        innerTube = null
        super.handleOnDestroy()
    }

    private fun appContext(): Context = context.applicationContext

    private fun send(action: String, fill: (Intent) -> Unit = {}): JSObject {
        val intent = PlaybackService.command(appContext(), action)
        fill(intent)
        appContext().startService(intent)
        val ret = JSObject()
        ret.put("ok", true)
        return ret
    }

    private fun innerTubeSource(): InnerTubeSource {
        val existing = innerTube
        if (existing != null) return existing
        val created = InnerTubeSource(appContext())
        innerTube = created
        return created
    }

    /* ------------------------------------------------------- playback */

    @PluginMethod
    fun load(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("url is required")
        if (!url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("asset:///")) {
            return call.reject("The native player only handles http(s) and asset streams")
        }
        try {
            val ret = send(PlaybackService.ACTION_LOAD) { intent ->
                intent.putExtra(PlaybackService.EXTRA_URL, url)
                call.getString("id")?.let { intent.putExtra(PlaybackService.EXTRA_ID, it) }
                call.getString("title")?.let { intent.putExtra(PlaybackService.EXTRA_TITLE, it) }
                call.getString("artist")?.let { intent.putExtra(PlaybackService.EXTRA_ARTIST, it) }
                call.getString("album")?.let { intent.putExtra(PlaybackService.EXTRA_ALBUM, it) }
                call.getString("artwork")?.let { intent.putExtra(PlaybackService.EXTRA_ARTWORK, it) }
                intent.putExtra(PlaybackService.EXTRA_AUTOPLAY, call.getBoolean("autoplay") ?: true)
                call.getObject("headers")?.let { intent.putExtra(PlaybackService.EXTRA_HEADERS, it.toString()) }
            }
            call.resolve(ret)
        } catch (e: Throwable) {
            call.reject(e.message ?: "Could not start playback")
        }
    }

    @PluginMethod
    fun play(call: PluginCall) = runCommand(call) { send(PlaybackService.ACTION_PLAY) }

    @PluginMethod
    fun pause(call: PluginCall) = runCommand(call) { send(PlaybackService.ACTION_PAUSE) }

    @PluginMethod
    fun stop(call: PluginCall) = runCommand(call) { send(PlaybackService.ACTION_STOP) }

    @PluginMethod
    fun seek(call: PluginCall) = runCommand(call) {
        val ms = call.getDouble("positionMs")?.toLong() ?: 0L
        send(PlaybackService.ACTION_SEEK) { it.putExtra(PlaybackService.EXTRA_MS, ms.coerceAtLeast(0L)) }
    }

    @PluginMethod
    fun setVolume(call: PluginCall) = runCommand(call) {
        val volume = (call.getFloat("volume") ?: 1f).coerceIn(0f, 1f)
        send(PlaybackService.ACTION_VOLUME) { it.putExtra(PlaybackService.EXTRA_VOLUME, volume) }
    }

    @PluginMethod
    fun setPlaybackParams(call: PluginCall) = runCommand(call) {
        val speed = call.getFloat("speed") ?: 1f
        val pitch = call.getFloat("pitch") ?: 1f
        send(PlaybackService.ACTION_PARAMS) {
            it.putExtra(PlaybackService.EXTRA_SPEED, speed)
            it.putExtra(PlaybackService.EXTRA_PITCH, pitch)
        }
    }

    @PluginMethod
    fun setSkipSilence(call: PluginCall) = runCommand(call) {
        val enabled = call.getBoolean("enabled") ?: false
        send(PlaybackService.ACTION_SKIP_SILENCE) { it.putExtra(PlaybackService.EXTRA_ENABLED, enabled) }
    }

    @PluginMethod
    fun setEqualizer(call: PluginCall) = runCommand(call) {
        val gains = call.getArray("gains")
        val values = FloatArray(6)
        if (gains != null) {
            for (i in 0 until minOf(6, gains.length())) {
                values[i] = try {
                    gains.getDouble(i).toFloat()
                } catch (_: Throwable) {
                    0f
                }
            }
        }
        send(PlaybackService.ACTION_EQ) { it.putExtra(PlaybackService.EXTRA_GAINS, values) }
    }

    @PluginMethod
    fun setBassBoost(call: PluginCall) = runCommand(call) {
        val strength = ((call.getFloat("strength") ?: 0f).coerceIn(0f, 1f) * 1000f).toInt()
        send(PlaybackService.ACTION_BASS) { it.putExtra(PlaybackService.EXTRA_STRENGTH, strength) }
    }

    @PluginMethod
    fun getState(call: PluginCall) {
        call.resolve(PlaybackBridge.freshState())
    }

    @PluginMethod
    fun nativeAbi(call: PluginCall) {
        val ret = JSObject()
        ret.put("abi", NativeInfo.abi())
        call.resolve(ret)
    }

    private fun runCommand(call: PluginCall, block: () -> JSObject) {
        try {
            call.resolve(block())
        } catch (e: Throwable) {
            call.reject(e.message ?: "Playback command failed")
        }
    }

    /* ------------------------------------------------------- InnerTubeX */

    @PluginMethod
    fun innertubeSearch(call: PluginCall) {
        val query = call.getString("query")?.trim().orEmpty()
        if (query.isEmpty()) return call.reject("query is required")
        val limit = (call.getInt("limit") ?: 20).coerceIn(1, 40)
        scope.launch {
            try {
                val items = innerTubeSource().search(query, limit)
                val arr = JSArray()
                items.forEach { arr.put(it.toJS()) }
                val ret = JSObject()
                ret.put("results", arr)
                ret.put("source", "innertubex")
                call.resolve(ret)
            } catch (e: Throwable) {
                call.reject(e.message ?: "InnerTubeX search failed")
            }
        }
    }

    @PluginMethod
    fun innertubeResolve(call: PluginCall) {
        val videoId = call.getString("videoId")?.trim().orEmpty()
        if (videoId.isEmpty()) return call.reject("videoId is required")
        scope.launch {
            try {
                val stream = innerTubeSource().resolve(videoId)
                val ret = stream.toJS()
                ret.put("source", "innertubex")
                call.resolve(ret)
            } catch (e: Throwable) {
                call.reject(e.message ?: "InnerTubeX could not resolve this track")
            }
        }
    }
}
