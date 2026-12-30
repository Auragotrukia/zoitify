package app.zoitify.music.auth

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JsResult
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import app.zoitify.music.R

/**
 * In-app Discord sign-in, the same method BitChord uses.
 *
 * Loads the real https://discord.com/login page in an Android WebView, so 2FA,
 * passkeys and captchas work as on the Discord page. Once the page leaves the
 * sign-in flow, a small script drops a same-origin iframe into the page, reads
 * `localStorage.token` from it and sends it back with `alert()` (Discord takes
 * localStorage away from the top-level window once the app boots, but a fresh
 * same-origin iframe still sees the key). The alert arrives in
 * [WebChromeClient.onJsAlert], is checked for Discord host and token shape,
 * and is returned to the caller. The WebView is stopped and blanked before the
 * activity finishes so the web client does not open a second gateway session
 * on the same token.
 *
 * There is no OAuth scope that lets a third-party app set a user's presence, so
 * the account's own token is the only credential that can drive Rich Presence.
 * The token is returned to the app only; it is never sent anywhere except
 * Discord.
 */
class DiscordLoginActivity : ComponentActivity() {

    companion object {
        const val EXTRA_TOKEN = "discord_token"
        const val EXTRA_ERROR = "discord_login_error"

        private const val LOGIN_URL = "https://discord.com/login"
        private const val MAX_TOKEN_ATTEMPTS = 12
        private const val TOKEN_RETRY_MS = 500L
        private const val FALLBACK_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) " +
                "Chrome/131.0.0.0 Mobile Safari/537.36"

        private val WEBVIEW_VERSION = Regex("""Version/[\d.]+\s*""")
        private val SPACES = Regex("""\s{2,}""")

        private val DISCORD_ORIGINS = listOf("https://discord.com", "https://discordapp.com")

        /** Reads the token from a fresh same-origin iframe and alerts it. */
        private const val TOKEN_SNIPPET = """(function(){try{var f=document.createElement('iframe');document.body.appendChild(f);var t=f.contentWindow.localStorage.token;document.body.removeChild(f);alert(t?t.slice(1,-1):'');}catch(e){alert('');}})()"""

        @Volatile
        var isRunning: Boolean = false
            private set

        /** Only Discord's own hosts may be loaded in the login WebView. */
        fun isAllowedDiscordWebUrl(url: String?): Boolean {
            val host = runCatching { Uri.parse(url ?: return false).host?.lowercase() }.getOrNull() ?: return false
            return host == "discord.com" || host.endsWith(".discord.com") ||
                host == "discordapp.com" || host.endsWith(".discordapp.com")
        }

        /**
         * Discord user tokens are three dot-separated segments. This is a shape
         * check, not authentication: it keeps arbitrary alert text out of the
         * credential store and away from the caller.
         */
        fun isDiscordTokenShape(token: String): Boolean {
            if (token.length < 50 || token.length > 300) return false
            if (token.any { it.isWhitespace() }) return false
            return token.count { it == '.' } == 2
        }

        /**
         * Strips the two markers (`; wv` and `Version/x`) that make Discord read
         * the browser as the dropped "Android Browser 4.0" and serve a blank
         * shell. The real device and Chrome version stay in the string.
         */
        fun browserUserAgent(platformUserAgent: String?): String {
            val stripped = platformUserAgent
                ?.replace("; wv", "")
                ?.replace(WEBVIEW_VERSION, "")
                ?.replace(SPACES, " ")
                ?.trim()
            return stripped?.takeIf { it.contains("Chrome/") } ?: FALLBACK_USER_AGENT
        }

        /**
         * True once the page has left the sign-in flow, which is the point the
         * token is in localStorage. Discord lands on `/app` or `/channels/@me`
         * depending on how the session was made, so no single path is matched.
         */
        private fun isSignedIn(url: String?): Boolean =
            url != null && url.startsWith("https://discord.com/") &&
                !url.contains("/login") && !url.contains("/register")

        /**
         * Forgets the Discord web login held by the in-app WebView (cookies and
         * web storage for Discord's origins only, nothing else in the shared jar).
         */
        fun clearWebSession() {
            try {
                val cookies = CookieManager.getInstance()
                for (origin in DISCORD_ORIGINS) {
                    val names = cookies.getCookie(origin)
                        ?.split(";")
                        ?.map { it.substringBefore("=").trim() }
                        ?.filter { it.isNotEmpty() }
                        .orEmpty()
                    for (name in names) {
                        val expired = "$name=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/"
                        cookies.setCookie(origin, expired)
                        cookies.setCookie(origin, "$expired; Domain=.discord.com")
                        cookies.setCookie(origin, "$expired; Domain=.discordapp.com")
                    }
                }
                runCatching { cookies.flush() }
            } catch (_: Throwable) {
                // ignore: nothing to clear
            }
            try {
                val storage = WebStorage.getInstance()
                for (origin in DISCORD_ORIGINS) storage.deleteOrigin(origin)
            } catch (_: Throwable) {
                // ignore
            }
        }
    }

    private var webView: WebView? = null
    private var captured = false
    private var finished = false
    private var attempts = 0

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        isRunning = true
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(11, 11, 16))
        }

        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(6), dp(8), dp(6))
        }
        val title = TextView(this).apply {
            text = getString(R.string.discord_login_title)
            setTextColor(Color.WHITE)
            textSize = 17f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val cancel = Button(this).apply {
            text = getString(R.string.discord_login_cancel)
            setOnClickListener { finishWith(Activity.RESULT_CANCELED, null, null) }
        }
        bar.addView(title)
        bar.addView(cancel)

        val web = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.userAgentString = browserUserAgent(settings.userAgentString)
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val url = request.url?.toString() ?: return true
                    if (!isAllowedDiscordWebUrl(url)) return true
                    if (isSignedIn(url)) harvest()
                    return false
                }

                // Also fires for pushState: Discord routes from the login form
                // to the app without a full navigation.
                override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                    if (isAllowedDiscordWebUrl(url) && isSignedIn(url)) harvest()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    if (isAllowedDiscordWebUrl(url) && isSignedIn(url)) harvest()
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onJsAlert(view: WebView, url: String?, message: String, result: JsResult): Boolean {
                    result.confirm()
                    if (captured) return true
                    // Any page can call alert(). Only a Discord page and a
                    // token-shaped payload may be captured.
                    if (!isAllowedDiscordWebUrl(view.url) || !isDiscordTokenShape(message)) {
                        scheduleHarvest()
                        return true
                    }
                    finishWith(Activity.RESULT_OK, message, null)
                    return true
                }
            }

            loadUrl(LOGIN_URL)
        }
        webView = web
        root.addView(bar)
        root.addView(web)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(0, bars.top, 0, bars.bottom)
            insets
        }
        setContentView(root)

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    val w = webView
                    if (w != null && w.canGoBack()) w.goBack() else finishWith(Activity.RESULT_CANCELED, null, null)
                }
            },
        )
    }

    private fun harvest() {
        if (captured || finished) return
        val w = webView ?: return
        if (attempts >= MAX_TOKEN_ATTEMPTS) {
            giveUp()
            return
        }
        attempts += 1
        w.evaluateJavascript(TOKEN_SNIPPET, null)
    }

    private fun scheduleHarvest() {
        if (captured || finished) return
        val w = webView ?: return
        if (attempts >= MAX_TOKEN_ATTEMPTS) {
            giveUp()
            return
        }
        w.postDelayed({ harvest() }, TOKEN_RETRY_MS)
    }

    private fun giveUp() {
        finishWith(
            Activity.RESULT_CANCELED,
            null,
            getString(R.string.discord_login_no_token),
        )
    }

    private fun finishWith(code: Int, token: String?, error: String?) {
        if (finished) return
        finished = true
        captured = true
        val w = webView
        webView = null
        if (w != null) {
            try {
                w.stopLoading()
                w.loadUrl("about:blank")
            } catch (_: Throwable) {
                // ignore
            }
        }
        val data = Intent()
        if (token != null) data.putExtra(EXTRA_TOKEN, token)
        if (error != null) data.putExtra(EXTRA_ERROR, error)
        setResult(code, data)
        finish()
    }

    override fun onDestroy() {
        isRunning = false
        val w = webView
        webView = null
        if (w != null) {
            try {
                w.stopLoading()
                (w.parent as? ViewGroup)?.removeView(w)
                w.destroy()
            } catch (_: Throwable) {
                // ignore
            }
        }
        super.onDestroy()
    }
}
