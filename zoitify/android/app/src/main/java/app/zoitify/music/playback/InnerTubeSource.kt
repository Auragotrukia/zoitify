package app.zoitify.music.playback

import android.content.Context
import com.getcapacitor.JSObject
import com.metrolist.innertubex.InnerTube
import com.metrolist.innertubex.extraction.ContentHints
import com.metrolist.innertubex.extraction.PlayableStream
import com.metrolist.innertubex.extraction.YouTubeStreams
import com.metrolist.innertubex.extraction.potoken.WebViewTokenProvider
import com.metrolist.innertubex.models.YouTubeClient
import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.statement.bodyAsText
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.io.Closeable

data class InnerTubeTrack(
    val videoId: String,
    val title: String,
    val artists: String,
    val album: String,
    val durationSec: Int,
    val thumbnail: String,
) {
    fun toJS(): JSObject {
        val o = JSObject()
        o.put("videoId", videoId)
        o.put("title", title)
        o.put("artists", artists)
        o.put("album", album)
        o.put("duration", durationSec)
        o.put("thumbnail", thumbnail)
        return o
    }
}

data class InnerTubeStream(
    val url: String,
    val headers: Map<String, String>,
    val kind: String,
    val mimeType: String,
    val codecs: String,
    val bitrate: Int,
    val sampleRate: Int,
    val client: String,
) {
    fun toJS(): JSObject {
        val o = JSObject()
        o.put("url", url)
        val h = JSObject()
        headers.forEach { (k, v) -> h.put(k, v) }
        o.put("headers", h)
        o.put("kind", kind)
        o.put("mimeType", mimeType)
        o.put("codecs", codecs)
        o.put("bitrate", bitrate)
        o.put("sampleRate", sampleRate)
        o.put("client", client)
        return o
    }
}

/**
 * Kotlin source adapter backed by InnerTubeX (MetrolistGroup/innertubex, GPL-3.0,
 * https://github.com/MetrolistGroup/innertubex). It provides YouTube Music search
 * and stream resolution to the app. Credentials are never stored here.
 */
class InnerTubeSource(context: Context) : Closeable {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val http = HttpClient(OkHttp) { expectSuccess = false }
    private val innerTube = InnerTube(httpClient = http)
    private val appContext = context.applicationContext
    private val tokenProvider by lazy { WebViewTokenProvider(appContext) }
    private val streams by lazy { YouTubeStreams(innerTube, tokenProvider = tokenProvider) }

    suspend fun search(query: String, limit: Int): List<InnerTubeTrack> {
        val text = innerTube.search(YouTubeClient.WEB_REMIX, query = query).bodyAsText()
        val root = json.parseToJsonElement(text)
        val out = ArrayList<InnerTubeTrack>()
        val seen = HashSet<String>()
        collect(root, out, seen, limit)
        return out
    }

    suspend fun resolve(videoId: String): InnerTubeStream {
        val playable = streams.resolve(videoId, ContentHints(wantVideo = false))
        return when (playable) {
            is PlayableStream.Direct -> {
                val s = playable.stream
                InnerTubeStream(
                    url = playable.audioUrl,
                    headers = s.headers,
                    kind = "direct",
                    mimeType = s.mimeType ?: "",
                    codecs = s.codecs ?: "",
                    bitrate = s.bitrate ?: -1,
                    sampleRate = s.sampleRate ?: -1,
                    client = s.clientName,
                )
            }

            is PlayableStream.Hls -> {
                val s = playable.stream
                InnerTubeStream(
                    url = playable.url,
                    headers = s.headers,
                    kind = "hls",
                    mimeType = s.mimeType ?: "application/x-mpegURL",
                    codecs = s.codecs ?: "",
                    bitrate = s.bitrate ?: -1,
                    sampleRate = s.sampleRate ?: -1,
                    client = s.clientName,
                )
            }

            is PlayableStream.Sabr -> throw IllegalStateException(
                "This track uses YouTube's segmented (SABR) stream, which this player version cannot play yet.",
            )
        }
    }

    private fun collect(el: JsonElement, out: MutableList<InnerTubeTrack>, seen: MutableSet<String>, limit: Int) {
        if (out.size >= limit) return
        when (el) {
            is JsonObject -> {
                val renderer = el["musicResponsiveListItemRenderer"] as? JsonObject
                if (renderer != null) {
                    parseRenderer(renderer)?.let { track ->
                        if (track.title.isNotBlank() && seen.add(track.videoId)) out.add(track)
                    }
                }
                if (out.size < limit) {
                    for ((key, value) in el) {
                        if (key == "musicResponsiveListItemRenderer") continue
                        collect(value, out, seen, limit)
                        if (out.size >= limit) break
                    }
                }
            }

            is JsonArray -> {
                for (item in el) {
                    collect(item, out, seen, limit)
                    if (out.size >= limit) break
                }
            }

            else -> Unit
        }
    }

    private fun parseRenderer(r: JsonObject): InnerTubeTrack? {
        val columns = r["flexColumns"] as? JsonArray ?: return null
        val texts = ArrayList<String>()
        for (column in columns) {
            val renderer = (column as? JsonObject)?.get("musicResponsiveListItemFlexColumnRenderer") as? JsonObject
            val runs = (renderer?.get("text") as? JsonObject)?.get("runs") as? JsonArray ?: continue
            val sb = StringBuilder()
            for (run in runs) {
                val text = ((run as? JsonObject)?.get("text") as? JsonPrimitive)?.contentOrNull
                if (text != null) sb.append(text)
            }
            val value = sb.toString().trim()
            if (value.isNotEmpty()) texts.add(value)
        }
        val title = texts.firstOrNull() ?: return null
        val subtitle = texts.drop(1).joinToString(" ")
        val videoId = findVideoId(r) ?: return null
        val parts = subtitle.split(" • ", " · ", "•").map { it.trim() }.filter { it.isNotEmpty() }
        var duration = 0
        val rest = ArrayList<String>()
        for (part in parts) {
            val d = parseDuration(part)
            if (d > 0) duration = d else rest.add(part)
        }
        val typeWords = setOf(
            "Song", "Video", "Album", "Single", "EP", "Playlist", "Artist", "Podcast", "Episode",
        )
        val meta = rest.dropWhile { it in typeWords }
        val artists = meta.getOrNull(0) ?: ""
        val album = if (meta.size > 1) meta.drop(1).joinToString(", ") else ""
        val thumbnail = findThumbnail(r)
        return InnerTubeTrack(videoId, title, artists, album, duration, thumbnail)
    }

    private fun findThumbnail(r: JsonObject): String {
        val thumbnail = r["thumbnail"] as? JsonObject ?: return ""
        var best = ""
        fun walk(el: JsonElement) {
            when (el) {
                is JsonObject -> {
                    val url = (el["url"] as? JsonPrimitive)?.contentOrNull
                    if (url != null && url.startsWith("http")) best = url
                    for ((_, v) in el) walk(v)
                }
                is JsonArray -> for (v in el) walk(v)
                else -> Unit
            }
        }
        walk(thumbnail)
        return best
    }

    private fun findVideoId(obj: JsonObject): String? {
        (obj["playlistItemData"] as? JsonObject)?.let { data ->
            (data["videoId"] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }?.let { return it }
        }
        (obj["navigationEndpoint"] as? JsonObject)?.let { nav ->
            ((nav["watchEndpoint"] as? JsonObject)?.get("videoId") as? JsonPrimitive)?.contentOrNull
                ?.takeIf { it.isNotBlank() }?.let { return it }
        }
        for ((key, value) in obj) {
            if (key == "thumbnail") continue
            when (value) {
                is JsonObject -> findVideoId(value)?.let { return it }
                is JsonArray -> for (item in value) {
                    if (item is JsonObject) findVideoId(item)?.let { return it }
                }
                else -> Unit
            }
        }
        return null
    }

    private fun parseDuration(text: String): Int {
        val m = Regex("^(\\d{1,2}:)?(\\d{1,2}):(\\d{2})$").matchEntire(text.trim()) ?: return 0
        val hours = m.groupValues[1].removeSuffix(":").toIntOrNull() ?: 0
        val minutes = m.groupValues[2].toIntOrNull() ?: 0
        val seconds = m.groupValues[3].toIntOrNull() ?: 0
        return hours * 3600 + minutes * 60 + seconds
    }

    override fun close() {
        try {
            http.close()
        } catch (_: Throwable) {
            // ignore
        }
    }
}
