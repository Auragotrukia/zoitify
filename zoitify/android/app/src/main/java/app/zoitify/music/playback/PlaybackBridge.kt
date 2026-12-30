package app.zoitify.music.playback

import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Small in-process link between the Media3 playback service and the Capacitor
 * plugin. Both live in the same app process, so this keeps the bridge simple:
 * the service publishes state and events, the plugin forwards them to the WebView.
 */
object PlaybackBridge {
    interface Listener {
        fun onEvent(event: String, data: JSObject)
    }

    @Volatile
    var listener: Listener? = null

    @Volatile
    var snapshot: JSObject = JSObject()

    @Volatile
    var service: PlaybackService? = null

    private val main = Handler(Looper.getMainLooper())

    fun emit(event: String, data: JSObject = JSObject()) {
        main.post { listener?.onEvent(event, data) }
    }

    fun publish(data: JSObject) {
        snapshot = data
        emit("state", data)
    }

    /** Reads fresh player state on the main thread (ExoPlayer must be read there). */
    fun freshState(): JSObject {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            return service?.readState() ?: snapshot
        }
        val ref = AtomicReference<JSObject>()
        val latch = CountDownLatch(1)
        main.post {
            try {
                ref.set(service?.readState() ?: snapshot)
            } finally {
                latch.countDown()
            }
        }
        latch.await(800, TimeUnit.MILLISECONDS)
        return ref.get() ?: snapshot
    }
}
