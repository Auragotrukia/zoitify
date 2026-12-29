package app.zoitify.music.playback

/**
 * Reports the ABI of the installed APK from the small native library
 * (libzoitify_abi.so). The library is built for each ABI, so the arm64 and
 * armeabi-v7a APKs really differ and the universal APK carries both.
 */
object NativeInfo {
    private var loaded = false
    private external fun nativeAbi(): String

    fun abi(): String {
        return try {
            if (!loaded) {
                System.loadLibrary("zoitify_abi")
                loaded = true
            }
            nativeAbi()
        } catch (_: Throwable) {
            "unknown"
        }
    }
}
