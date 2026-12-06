package com.astracore.phoenixmedia

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.view.LayoutInflater
import android.view.TextureView
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.webkit.ValueCallback
import android.content.SharedPreferences
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.C
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import io.github.anilbeesetti.nextlib.media3ext.ffdecoder.NextRenderersFactory
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var playerView: PlayerView
    private lateinit var api: Api
    private var player: ExoPlayer? = null
    private lateinit var rootView: FrameLayout
    private lateinit var nc: NativeControls
    private lateinit var screens: com.astracore.phoenixmedia.screens.ScreenHost
    private lateinit var prefs: SharedPreferences
    private var uiScale = 1f
    @Volatile private var fsLock = false                      // fullscreen player: always 100%, whatever the UI size setting says
    private val curScale: Float get() = uiScale        // UI size now applies in fullscreen too
    private var vx = 0.0
    private var vy = 0.0   // the player box in page (document) coordinates, CSS px
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var metaSent = false
    private var pendingAudio = 0
    private val audioFx = AudioFx()
    private var filt = floatArrayOf(100f, 100f, 100f, 0f, 0f)
    private var needReload = false
    private val ui = Handler(Looper.getMainLooper())
    // helper threads run at background priority, so the video decoder and the UI get the CPU first
    private val pool = Executors.newFixedThreadPool(Runtime.getRuntime().availableProcessors().coerceIn(3, 6)) { r ->
        Thread { try { android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND) } catch (e: Exception) { }; r.run() }
    }
    private val host = "https://appassets.androidplatform.net"
    companion object { @Volatile var alive = false }

    private val ticker = object : Runnable {
        override fun run() {
            val p = player
            if (p != null && p.isPlaying) js("window.__astraState&&window.__astraState(${stateJson()})")
            ui.postDelayed(this, 250)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        api = Api(this)
        alive = true
        // Foreground service while the app exists: Android treats the process as "in use" and does not kill it for memory.
        if (AiSubs.liveCount() > 0) try { val si = Intent(this, KeepAliveService::class.java); if (Build.VERSION.SDK_INT >= 26) startForegroundService(si) else startService(si) } catch (e: Exception) {}
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            try { requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 2) } catch (e: Exception) {}

        prefs = getSharedPreferences("astra", MODE_PRIVATE)
        perfMode = getSharedPreferences("astra_ai", MODE_PRIVATE).getString("perf", "fast") ?: "fast"
        uiScale = prefs.getInt("ui", 100) / 100f
        if (Build.VERSION.SDK_INT >= 28) {
            val lp = window.attributes
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = lp
        }
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT   // upright everywhere except the fullscreen player
        rootView = FrameLayout(this)
        rootView.setBackgroundColor(Color.BLACK)
        // Plain SurfaceView by default (like MX Player: frames go straight to the screen, lightest on weak phones).
        // It switches to a TextureView only while a colour filter or zoom is active, because those need to touch the picture.
        playerView = LayoutInflater.from(this).inflate(R.layout.player_view_surface, rootView, false) as PlayerView
        try { UpdateJob.schedule(this, getSharedPreferences("astra_upd", MODE_PRIVATE).getBoolean("off", false).not()) } catch (e: Exception) { }
        playerView.visibility = View.GONE   // shown only while a video plays, placed over the web page's player box
        rootView.addView(playerView, FrameLayout.LayoutParams(-1, -1))

        web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        rootView.addView(web, FrameLayout.LayoutParams(-1, -1))
        nc = buildNc()
        rootView.addView(nc, FrameLayout.LayoutParams(-1, -1))   // above the WebView; only visible in fullscreen
        val screenBox = FrameLayout(this); screenBox.visibility = View.GONE
        screenBox.isClickable = true
        rootView.addView(screenBox, FrameLayout.LayoutParams(-1, -1))
        screens = com.astracore.phoenixmedia.screens.ScreenHost(this, screenBox) { code, done ->
            ui.post { web.evaluateJavascript(code) { r -> done(r ?: "null") } }
        }
        setContentView(rootView)
        // System bars: shown (and the page padded clear of them) in normal use, hidden only while the player is fullscreen.
        androidx.core.view.WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.parseColor("#0a0a0c")
        window.navigationBarColor = Color.parseColor("#0a0a0c")
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(rootView) { v, ins ->
            val bars = ins.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or androidx.core.view.WindowInsetsCompat.Type.displayCutout())
            if (fsLock) v.setPadding(0, 0, 0, 0) else v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            ui.postDelayed({ applyUiScale() }, 150)   // rotation changes the bars: lay the page out again for the new width
            ins
        }
        web.setOnScrollChangeListener { _, _, _, _, _ -> placeVideo() }
        rootView.addOnLayoutChangeListener { _, l, t, r, b, ol, ot, orr, ob -> if (r - l != orr - ol || b - t != ob - ot) ui.post { applyUiScale() } }
        web.addOnLayoutChangeListener { _, l, t, r, b, ol, ot, orr, ob -> if (r - l != orr - ol || b - t != ob - ot) ui.post { applyUiScale() } }

        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val s = web.settings
        s.javaScriptEnabled = true
        s.useWideViewPort = true
        s.loadWithOverviewMode = false
        s.domStorageEnabled = true
        s.mediaPlaybackRequiresUserGesture = false
        s.allowFileAccess = false
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                val i = Intent(Intent.ACTION_GET_CONTENT)
                i.addCategory(Intent.CATEGORY_OPENABLE)
                i.type = "*/*"
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                try { startActivityForResult(i, 77) } catch (e: Exception) { fileCb = null; cb.onReceiveValue(null); return false }
                return true
            }
        }
        web.addJavascriptInterface(Bridge(), "AstraNative")
        val shim = assets.open("native-shim.js").bufferedReader().use { r -> r.readText() }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val u = request.url
                if (u.path == "/api/meta/online/img") {
                    val b = Artwork.img(this@MainActivity, u.getQueryParameter("slug") ?: "")
                    return if (b != null) WebResourceResponse(Artwork.mime(b), null, ByteArrayInputStream(b))
                    else WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                }
                if (u.path == "/api/frame") {
                    val bytes = api.frame(u.getQueryParameter("file") ?: "", (u.getQueryParameter("t") ?: "0").toDoubleOrNull() ?: 0.0)
                    return if (bytes != null) WebResourceResponse("image/jpeg", null, ByteArrayInputStream(bytes))
                    else WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                }
                if (u.path == "/api/thumb") {
                    val file = u.getQueryParameter("file") ?: ""
                    // online mode: a YouTube file gets YouTube's own thumbnail
                    val yt = if (u.getQueryParameter("online") == "1") Artwork.ytId(file.substringAfterLast('/')) else null
                    val yb = if (yt != null) Artwork.ytThumb(this@MainActivity, yt)
                        else if (u.getQueryParameter("online") == "1") Artwork.ytByName(this@MainActivity, file.substringAfterLast('/')) else null
                    if (yb != null) return WebResourceResponse("image/jpeg", null, ByteArrayInputStream(yb))
                    val bytes = api.thumb(file)
                    return if (bytes != null) WebResourceResponse("image/jpeg", null, ByteArrayInputStream(bytes))
                    else WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                }
                return loader.shouldInterceptRequest(u)
            }
            // audit #11: the page may only navigate inside the app's own origin; anything else is blocked
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                return !(u.scheme == "https" && u.host == "appassets.androidplatform.net")
            }
            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) view.evaluateJavascript(shim, null)
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, shim, setOf(host))
        }
        web.loadUrl("$host/assets/www/index.html")
        takeGo(intent); if (pendingGo != null) ui.postDelayed({ runGo() }, 800)
        takeView(intent); if (pendingOpen != null) ui.postDelayed({ runOpen() }, 800)
        ui.post(ticker)
        askStorage()
    }

    // Keeps the picture exactly under the web player box while the page scrolls (WebView scroll offset is in device px).
    private fun placeVideo() {
        val d = resources.displayMetrics.density
        if (fsLock) {
            // fullscreen: always the full screen, whatever box the page last reported
            playerView.translationX = 0f; playerView.translationY = 0f
            val cur = playerView.layoutParams
            if (cur == null || cur.width != -1 || cur.height != -1) playerView.layoutParams = FrameLayout.LayoutParams(-1, -1)
            return
        }
        playerView.translationX = (vx * d * curScale).toFloat()
        playerView.translationY = (vy * d * curScale - web.scrollY).toFloat()
    }

    /** UI size: the page gets a wider (or narrower) layout viewport and the WebView scales it natively, so touch and 100vh stay exact. */
    private fun viewportCssWidth(): Float {
        // the WebView's real width (the root view minus the system bars / cutout), not the root width
        val w = if (web.width > 0) web.width else if (rootView.width > 0) rootView.width - rootView.paddingLeft - rootView.paddingRight else resources.displayMetrics.widthPixels
        return w / (resources.displayMetrics.density * curScale)
    }

    /** The fullscreen controls. Rebuilt when the UI size setting changes, so every size and text scales with it. */
    private fun buildNc(): NativeControls = NativeControls(this, uiScale, { player }, object : NativeControls.Callbacks {
            override fun next() = js("window.astraNc&&astraNc.next()")
            override fun prev() = js("window.astraNc&&astraNc.prev()")
            override fun back() = js("window.astraNc&&astraNc.back()")
            override fun synced(paused: Boolean) = js("window.__astraPaused&&__astraPaused($paused)")
            override fun mute() { js("window.astraNc&&astraNc.mute()"); ui.postDelayed({ nc.refreshInfo() }, 150) }
            override fun cast() { nc.suspend(); js("window.astraNc&&astraNc.cast()") }
            override fun panel(name: String) { nc.suspend(); js("window.astraNc&&astraNc.panel('$name')") }
            override fun info(done: (String, String, String, Boolean, String) -> Unit) {
                ui.post {
                    web.evaluateJavascript("(window.astraNc?JSON.stringify(astraNc.info()):'{}')") { r ->
                        val o = try { JSONObject(org.json.JSONTokener(r ?: "\"{}\"").nextValue().toString()) } catch (e: Exception) { JSONObject() }
                        done(o.optString("t"), o.optString("s"), o.optString("q"), o.optBoolean("m"), o.optString("k"))
                    }
                }
            }
            override fun chapters(done: (LongArray, List<String>) -> Unit) {
                ui.post {
                    web.evaluateJavascript("(window.astraNc?JSON.stringify(astraNc.chapters()):'[]')") { r ->
                        val arr = try { org.json.JSONArray(org.json.JSONTokener(r ?: "\"[]\"").nextValue().toString()) } catch (e: Exception) { org.json.JSONArray() }
                        val starts = LongArray(arr.length()) { (arr.getJSONObject(it).optDouble("s") * 1000).toLong() }
                        val names = List(arr.length()) { arr.getJSONObject(it).optString("t") }
                        done(starts, names)
                    }
                }
            }
            override fun skip() = js("window.astraNc&&astraNc.skip()")
            override fun ui(shown: Boolean) = js("document.documentElement.classList.toggle('astra-nc-ui',$shown)")
        })

    private fun applyUiScale() {
        // rebuild the native fullscreen bar at the new size
        run { val i = rootView.indexOfChild(nc); val was = fsLock; rootView.removeView(nc); nc = buildNc(); rootView.addView(nc, if (i >= 0) i else rootView.childCount, FrameLayout.LayoutParams(-1, -1)); if (was) nc.open() }
        web.scaleX = 1f; web.scaleY = 1f
        web.layoutParams = FrameLayout.LayoutParams(-1, -1)
        js("window.__astraViewport && window.__astraViewport(${viewportCssWidth()}); window.__astraSyncRect && setTimeout(window.__astraSyncRect, 60)")
        placeVideo()
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != 77) return
        val cb = fileCb
        fileCb = null
        var out: Array<Uri>? = null
        if (resultCode == RESULT_OK && data != null) {
            val clip = data.clipData
            out = if (clip != null) Array(clip.itemCount) { i -> clip.getItemAt(i).uri } else data.data?.let { u -> arrayOf(u) }
        }
        cb?.onReceiveValue(out)
    }

    private fun hasStorage(): Boolean =
        if (Build.VERSION.SDK_INT >= 30) Environment.isExternalStorageManager()
        else checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == android.content.pm.PackageManager.PERMISSION_GRANTED

    private fun askStorage() {
        if (hasStorage()) return
        needReload = true
        if (Build.VERSION.SDK_INT >= 30) {
            try { startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName"))) }
            catch (e: Exception) { startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)) }
        } else requestPermissions(arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE), 1)
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, res: IntArray) {
        if (hasStorage() && needReload) { needReload = false; web.reload() }
    }

    private var pendingGo: String? = null
    private fun takeGo(i: Intent?) { val g = i?.getStringExtra("go"); if (!g.isNullOrEmpty()) { pendingGo = g; i?.removeExtra("go") } }
    /** Home screen shortcuts / widget: tell the web UI where to go once it is ready. */
    private fun runGo(tries: Int = 0) {
        val g = pendingGo ?: return
        web.evaluateJavascript("(function(){return !!(window.astraGo&&astraGo('" + g.replace(Regex("[^a-z]"), "") + "'))})()") { r ->
            if (r == "true") pendingGo = null else if (tries < 12) ui.postDelayed({ runGo(tries + 1) }, 700)
        }
    }
    // "Open with Phoenix Media" from a file manager or another app.
    private var pendingOpen: String? = null
    private fun takeView(i: Intent?) {
        if (i == null || i.action != Intent.ACTION_VIEW) return
        val u = i.data ?: return
        i.action = null   // handle it only once
        val p = uriToPath(u)
        if (p == null) android.widget.Toast.makeText(this, "Could not open that file. Open it from Files inside the app.", android.widget.Toast.LENGTH_LONG).show()
        else pendingOpen = p
    }
    private fun uriToPath(u: Uri): String? {
        if (u.scheme == "file") return u.path
        if (u.scheme != "content") return null
        try {
            if (android.provider.DocumentsContract.isDocumentUri(this, u) && u.authority == "com.android.externalstorage.documents") {
                val parts = android.provider.DocumentsContract.getDocumentId(u).split(":", limit = 2)
                val base = if (parts[0] == "primary") Environment.getExternalStorageDirectory().absolutePath else "/storage/" + parts[0]
                val f = java.io.File(base, parts.getOrElse(1) { "" })
                if (f.isFile) return f.absolutePath
            }
        } catch (e: Exception) { }
        try {
            contentResolver.query(u, arrayOf("_data"), null, null, null)?.use {
                if (it.moveToFirst()) { val v = it.getString(0); if (!v.isNullOrEmpty() && java.io.File(v).isFile) return v }
            }
        } catch (e: Exception) { }
        return null
    }
    private fun runOpen(tries: Int = 0) {
        val p = pendingOpen ?: return
        web.evaluateJavascript("(function(){return !!(window.astraOpenFile&&astraOpenFile(" + JSONObject.quote(p) + "))})()") { r ->
            if (r == "true") pendingOpen = null else if (tries < 20) ui.postDelayed({ runOpen(tries + 1) }, 700)
        }
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); takeGo(intent); runGo(); takeView(intent); runOpen() }

    override fun onResume() {
        super.onResume()
        hideBars()
        if (needReload && hasStorage()) { needReload = false; web.reload() }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideBars()
    }

    private fun hideBars() {
        val c = androidx.core.view.WindowCompat.getInsetsController(window, window.decorView)
        val t = androidx.core.view.WindowInsetsCompat.Type.systemBars()
        c.systemBarsBehavior = androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        c.isAppearanceLightStatusBars = false
        c.isAppearanceLightNavigationBars = false
        if (fsLock) c.hide(t) else c.show(t)
        androidx.core.view.ViewCompat.requestApplyInsets(rootView)
    }

    /** Back goes to the page first (close menus, step back through settings and views, leave fullscreen); only when nothing is left it sends the app to the background instead of closing it. */
    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (screens.isOpen()) { screens.close(); return }
        web.evaluateJavascript("(function(){try{return window.astraBack?astraBack():false}catch(e){return false}})()") { r ->
            if (r != "true") moveTaskToBack(true)
        }
    }

    @Volatile private var pipOn = false
    private fun enterPip(): Boolean {
        if (Build.VERSION.SDK_INT < 26 || player == null || playerView.visibility != View.VISIBLE) return false
        return try {
            pipOn = true
            val vs = player?.videoSize
            val w = (vs?.width ?: 16).coerceAtLeast(1); val h = (vs?.height ?: 9).coerceAtLeast(1)
            var r = android.util.Rational(w, h)
            val f = w.toFloat() / h; if (f > 2.39f) r = android.util.Rational(239, 100) else if (f < 0.42f) r = android.util.Rational(100, 239)
            val ok = enterPictureInPictureMode(android.app.PictureInPictureParams.Builder().setAspectRatio(r).build())
            if (!ok) pipOn = false
            ok
        } catch (e: Exception) { pipOn = false; false }
    }
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (pipAuto && player?.isPlaying == true) enterPip()
    }
    override fun onPictureInPictureModeChanged(inPip: Boolean, cfg: android.content.res.Configuration) {
        super.onPictureInPictureModeChanged(inPip, cfg)
        pipOn = inPip
        js("document.documentElement.classList.toggle('in-pip'," + inPip + ");window.__astraPip&&window.__astraPip(" + inPip + ")")
        if (inPip) ui.postDelayed({ applyUiScale() }, 200) else ui.postDelayed({ applyUiScale(); hideBars() }, 200)
    }
    @Volatile private var pipAuto = true

    override fun onPause() {
        super.onPause()
        if (!pipOn) player?.playWhenReady = false
        ContinueWidget.refresh(this)
        // Leaving the app while AI subtitles are being made: a small foreground service keeps the process (and the work) alive.
        if (AiSubs.liveCount() > 0) try { val si = Intent(this, KeepAliveService::class.java); if (Build.VERSION.SDK_INT >= 26) startForegroundService(si) else startService(si) } catch (e: Exception) {}
    }

    override fun onDestroy() {
        alive = false
        ui.removeCallbacks(ticker)
        ui.removeCallbacksAndMessages(null)
        pool.shutdownNow()
        web.stopLoading()
        audioFx.release()
        player?.release()
        player = null
        web.destroy()
        super.onDestroy()
    }

    // ---------- player ----------
    private fun js(code: String) { ui.post { web.evaluateJavascript(code, null) } }

    private fun stateJson(): String {
        val p = player ?: return "{}"
        val o = JSONObject()
        o.put("t", p.currentPosition / 1000.0)
        o.put("d", if (p.duration == C.TIME_UNSET) 0.0 else p.duration / 1000.0)
        o.put("b", p.bufferedPosition / 1000.0)
        o.put("w", p.videoSize.width)
        o.put("h", p.videoSize.height)
        o.put("paused", !p.playWhenReady)
        o.put("ended", p.playbackState == Player.STATE_ENDED)
        return o.toString()
    }

    private fun evt(name: String, err: String? = null) {
        val o = try { JSONObject(stateJson()) } catch (e: Exception) { JSONObject() }
        if (err != null) o.put("err", err)
        js("window.__astraEvt&&window.__astraEvt('$name',$o)")
    }

    private var perfMode = "fast"
    private var decoderMode = "auto"
    private var decoderDirty = false
    private var autoFfFull = false
    private var autoHwOnly = false       // last step of the fallback ladder: phone decoders only
    private var fallbackStep = 0
    private var texSurface = false
    private var zoomOn = false
    private var lastSubStyle: Runnable? = null
    private fun filtersActive() = !(filt[0] == 100f && filt[1] == 100f && filt[2] == 100f && filt[3] == 0f && filt[4] == 0f)

    /** Swap the video surface between SurfaceView (fast) and TextureView (needed for filters / zoom) without stopping playback. */
    private fun swapSurface(texture: Boolean) {
        if (texture == texSurface) return
        val old = playerView
        try {
            val nv = LayoutInflater.from(this).inflate(if (texture) R.layout.player_view else R.layout.player_view_surface, rootView, false) as PlayerView
            nv.layoutParams = old.layoutParams
            nv.visibility = old.visibility
            nv.translationX = old.translationX; nv.translationY = old.translationY
            nv.resizeMode = old.resizeMode
            nv.clipToOutline = old.clipToOutline; nv.outlineProvider = old.outlineProvider
            val idx = rootView.indexOfChild(old)
            rootView.addView(nv, idx)
            val p = player
            if (p != null) PlayerView.switchTargetView(p, old, nv) else old.player = null
            rootView.removeView(old)
            playerView = nv
            texSurface = texture
            nv.invalidateOutline()
            lastSubStyle?.let { ui.post(it) }
        } catch (e: Exception) { }
    }
    @Volatile private var videoDecName = ""
    @Volatile private var dropBad = 0

    private fun restartWithFfmpeg() {
        val old = player ?: return
        val item = old.currentMediaItem ?: return
        val pos = old.currentPosition; val go = old.playWhenReady
        autoFfFull = true
        old.release(); player = null
        val np = ensurePlayer()
        metaSent = false
        np.setMediaItem(item, pos); np.prepare(); np.playWhenReady = go
    }
    private val audioDelay = AudioDelayProcessor()
    private val channelMode = ChannelModeProcessor()

    private var playbackThread: android.os.HandlerThread? = null

    private fun ensurePlayer(): ExoPlayer {
        player?.let { return it }
        // Hardware decoders first; the bundled FFmpeg takes over when the phone's chip can't decode the stream (e.g. 10-bit HEVC).
        // "sw" = FFmpeg for video and audio. In auto mode we switch to that too once FFmpeg had to take over the video (autoFfFull).
        val ffFirst = decoderMode == "sw" || (decoderMode == "auto" && autoFfFull && !autoHwOnly)
        val rf = AstraRenderersFactory(this, audioDelay, channelMode)
            .setExtensionRendererMode(when {
                decoderMode == "hw" || autoHwOnly -> DefaultRenderersFactory.EXTENSION_RENDERER_MODE_OFF   // phone decoders only
                ffFirst -> DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER            // FFmpeg first (video + audio)
                else -> DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON                   // phone first, FFmpeg when the chip can't
            })
            .setEnableDecoderFallback(true)
            .setAllowedVideoJoiningTimeMs(3000)            // start fast, catch up on frames instead of waiting
            .forceEnableMediaCodecAsynchronousQueueing()   // feeds the decoder from a separate thread: fewer late frames
        // Buffer: 20 s ahead and 15 s behind. High-bitrate video gets less than 20 s when the byte budget (from this phone's RAM) runs out.
        val mem = (getSystemService(ACTIVITY_SERVICE) as android.app.ActivityManager).memoryClass
        val balanced = perfMode == "balanced" || mem < 128
        val budget = (mem * 1024 * 1024 / 6).coerceIn(16 * 1024 * 1024, 64 * 1024 * 1024)
        val lc = androidx.media3.exoplayer.DefaultLoadControl.Builder()
            .setBufferDurationsMs(if (balanced) 8000 else 15000, if (balanced) 12000 else 20000, 1500, 3000)
            .setTargetBufferBytes(budget)
            .setPrioritizeTimeOverSizeThresholds(false)
            .setBackBuffer(if (balanced) 0 else 15000, !balanced)
            .build()
        // The player's own thread runs at a higher priority than helper work (like a media app's playback thread), so frames are not late when the UI or other tasks are busy.
        val pt = playbackThread ?: android.os.HandlerThread("phoenix-playback", android.os.Process.THREAD_PRIORITY_DISPLAY).also { it.start(); playbackThread = it }
        val p = ExoPlayer.Builder(this, rf).setLoadControl(lc).setPlaybackLooper(pt.looper).build()
        p.addAnalyticsListener(object : androidx.media3.exoplayer.analytics.AnalyticsListener {
            override fun onVideoDecoderInitialized(eventTime: androidx.media3.exoplayer.analytics.AnalyticsListener.EventTime, decoderName: String, initializedTimestampMs: Long, initializationDurationMs: Long) {
                videoDecName = decoderName
                // FFmpeg had to decode the video: let it decode the audio too (one quick restart at the same position)
                dropBad = 0
                if (decoderMode == "auto" && !autoFfFull && decoderName.contains("ffmpeg", ignoreCase = true)) ui.post { restartWithFfmpeg() }
            }
            // (No drop-based switch to the software decoder: dropped frames are usually the screen/compositing, not the decoder, and FFmpeg is much slower than a working phone decoder.)
        })
        p.setSeekParameters(androidx.media3.exoplayer.SeekParameters.CLOSEST_SYNC)   // jump to the nearest keyframe: instant, even with software decoding
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build()   // subtitles only when the page asks
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                when (state) {
                    Player.STATE_BUFFERING -> evt("waiting")
                    Player.STATE_READY -> { if (!metaSent) { metaSent = true; evt("loadedmetadata") }; evt("canplay") }
                    Player.STATE_ENDED -> evt("ended")
                }
            }
            override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) { evt(if (playWhenReady) "play" else "pause") }
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (isPlaying) evt("playing") }
            override fun onPositionDiscontinuity(o: Player.PositionInfo, n: Player.PositionInfo, reason: Int) {
                if (reason == Player.DISCONTINUITY_REASON_SEEK) evt("seeked")
            }
            override fun onAudioSessionIdChanged(audioSessionId: Int) { audioFx.attach(audioSessionId) }
            override fun onTracksChanged(tracks: Tracks) { selectAudio(pendingAudio); if (pendingText >= 0) selectText(pendingText) }
            override fun onVideoSizeChanged(v: androidx.media3.common.VideoSize) { evt("resize") }
            override fun onPlayerError(e: androidx.media3.common.PlaybackException) {
                // Fallback ladder for any kind of video: phone decoder -> FFmpeg (video + audio) -> phone decoders only. Each step once per video.
                val c = e.errorCode
                val decodeFail = c == androidx.media3.common.PlaybackException.ERROR_CODE_DECODER_INIT_FAILED ||
                    c == androidx.media3.common.PlaybackException.ERROR_CODE_DECODING_FAILED ||
                    c == androidx.media3.common.PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES ||
                    c == androidx.media3.common.PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED
                if (decodeFail && decoderMode == "auto" && fallbackStep < 2) {
                    fallbackStep++
                    ui.post { if (!autoFfFull) restartWithFfmpeg() else { autoHwOnly = true; restartWithFfmpeg() } }
                    return
                }
                evt("error", e.errorCodeName + ": " + (e.cause?.message ?: e.message ?: ""))
            }
        })
        playerView.player = p
        player = p
        audioFx.attach(p.audioSessionId)
        applyFilters()
        return p
    }

    private var pendingText = -1
    private fun selectText(ord: Int) {
        pendingText = ord
        val p = player ?: return
        val b = p.trackSelectionParameters.buildUpon()
        if (ord < 0) { p.trackSelectionParameters = b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true).build(); return }
        val groups = p.currentTracks.groups.filter { g -> g.type == C.TRACK_TYPE_TEXT }
        if (ord >= groups.size) return
        p.trackSelectionParameters = b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            .setOverrideForType(TrackSelectionOverride(groups[ord].mediaTrackGroup, 0)).build()
    }

    private fun selectAudio(n: Int) {
        pendingAudio = n
        val p = player ?: return
        val groups = p.currentTracks.groups.filter { g -> g.type == C.TRACK_TYPE_AUDIO }
        if (n < 0 || n >= groups.size) return
        if (groups[n].isSelected) return
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setOverrideForType(TrackSelectionOverride(groups[n].mediaTrackGroup, 0)).build()
    }

    // CSS-like brightness / contrast / saturation / hue / sepia, as one colour matrix on the video layer.
    private fun applyFilters() {
        swapSurface(filtersActive() || zoomOn)
        val tv = playerView.videoSurfaceView as? TextureView ?: return
        val b = filt[0] / 100f
        val c = filt[1] / 100f
        val sat = filt[2] / 100f
        val hue = Math.toRadians(filt[3].toDouble())
        val sep = (filt[4] / 100f).coerceIn(0f, 1f)
        if (filt[0] == 100f && filt[1] == 100f && filt[2] == 100f && filt[3] == 0f && filt[4] == 0f) {
            tv.setLayerType(View.LAYER_TYPE_NONE, null); return
        }
        val m = ColorMatrix(floatArrayOf(b, 0f, 0f, 0f, 0f, 0f, b, 0f, 0f, 0f, 0f, 0f, b, 0f, 0f, 0f, 0f, 0f, 1f, 0f))
        val t = 255f * 0.5f * (1f - c)
        m.postConcat(ColorMatrix(floatArrayOf(c, 0f, 0f, 0f, t, 0f, c, 0f, 0f, t, 0f, 0f, c, 0f, t, 0f, 0f, 0f, 1f, 0f)))
        val sm = ColorMatrix(); sm.setSaturation(sat); m.postConcat(sm)
        if (filt[3] != 0f) {
            val cs = Math.cos(hue).toFloat(); val sn = Math.sin(hue).toFloat()
            m.postConcat(ColorMatrix(floatArrayOf(
                0.213f + cs * 0.787f - sn * 0.213f, 0.715f - cs * 0.715f - sn * 0.715f, 0.072f - cs * 0.072f + sn * 0.928f, 0f, 0f,
                0.213f - cs * 0.213f + sn * 0.143f, 0.715f + cs * 0.285f + sn * 0.140f, 0.072f - cs * 0.072f - sn * 0.283f, 0f, 0f,
                0.213f - cs * 0.213f - sn * 0.787f, 0.715f - cs * 0.715f + sn * 0.715f, 0.072f + cs * 0.928f + sn * 0.072f, 0f, 0f,
                0f, 0f, 0f, 1f, 0f)))
        }
        if (sep > 0f) {
            val k = 1f - sep
            m.postConcat(ColorMatrix(floatArrayOf(
                0.393f + 0.607f * k, 0.769f - 0.769f * k, 0.189f - 0.189f * k, 0f, 0f,
                0.349f - 0.349f * k, 0.686f + 0.314f * k, 0.168f - 0.168f * k, 0f, 0f,
                0.272f - 0.272f * k, 0.534f - 0.534f * k, 0.131f + 0.869f * k, 0f, 0f,
                0f, 0f, 0f, 1f, 0f)))
        }
        val paint = Paint()
        paint.colorFilter = ColorMatrixColorFilter(m)
        tv.setLayerType(View.LAYER_TYPE_HARDWARE, paint)
    }

    private fun toast(m: String) { android.widget.Toast.makeText(this, m, android.widget.Toast.LENGTH_LONG).show() }

    inner class Bridge {
        @JavascriptInterface fun hasStorage(): Boolean = this@MainActivity.hasStorage()
        @JavascriptInterface fun grantStorage() { ui.post { this@MainActivity.askStorage() } }
        private val kv get() = getSharedPreferences("astra_kv", MODE_PRIVATE)
        @JavascriptInterface fun kvAll(): String { val o = JSONObject(); for ((k, v) in kv.all) if (v is String) o.put(k, v); return o.toString() }
        @JavascriptInterface fun kvSet(k: String, v: String) { if (v.length < 300000) kv.edit().putString(k, v).apply() }
        @JavascriptInterface fun watchLog(j: String) { if (j.length < 200000) Thread { try { java.io.File(Storage.data(this@MainActivity), "watch.json").writeText(j); Wdg.refreshSoon(this@MainActivity) } catch (e: Exception) { } }.start() }
        @JavascriptInterface fun notifyUpdate(title: String, text: String) {
            try {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) return
                val nm = getSystemService(android.content.Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
                if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("astra_upd") == null)
                    nm.createNotificationChannel(android.app.NotificationChannel("astra_upd", "App updates", android.app.NotificationManager.IMPORTANCE_DEFAULT))
                val pi = android.app.PendingIntent.getActivity(this@MainActivity, 90, Intent(this@MainActivity, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                    android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE)
                val b = if (Build.VERSION.SDK_INT >= 26) android.app.Notification.Builder(this@MainActivity, "astra_upd") else @Suppress("DEPRECATION") android.app.Notification.Builder(this@MainActivity)
                nm.notify(9001, b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle(title.take(80)).setContentText(text.take(160)).setContentIntent(pi).setAutoCancel(true).build())
            } catch (e: Exception) { }
        }
        /** Live numbers for the Playback stats window: format, frames, buffer. */
        @androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
        @JavascriptInterface fun playerStats(): String {
            val o = JSONObject()
            val latch = java.util.concurrent.CountDownLatch(1)
            ui.post {
                try {
                    val p = player
                    if (p != null) {
                        o.put("playing", p.isPlaying).put("speed", p.playbackParameters.speed.toDouble()).put("pos", p.currentPosition / 1000.0)
                            .put("ahead", maxOf(0L, p.bufferedPosition - p.currentPosition) / 1000.0)
                        for (g in p.currentTracks.groups) {
                            for (i in 0 until g.length) {
                                if (!g.isTrackSelected(i)) continue
                                val f = g.getTrackFormat(i)
                                if (g.type == C.TRACK_TYPE_VIDEO) {
                                    o.put("vw", f.width).put("vh", f.height).put("fps", f.frameRate.toDouble()).put("vbr", maxOf(f.bitrate, f.averageBitrate))
                                        .put("vmime", f.sampleMimeType ?: "").put("vcodec", f.codecs ?: "")
                                    val ci = f.colorInfo
                                    if (ci != null) o.put("tr", ci.colorTransfer).put("bits", ci.lumaBitdepth)
                                } else if (g.type == C.TRACK_TYPE_AUDIO) {
                                    o.put("amime", f.sampleMimeType ?: "").put("acodec", f.codecs ?: "").put("ach", f.channelCount).put("asr", f.sampleRate).put("abr", maxOf(f.bitrate, f.averageBitrate))
                                }
                            }
                        }
                        o.put("vdec", videoDecName)
                        val c = p.videoDecoderCounters
                        if (c != null) {
                            c.ensureUpdated()
                            o.put("rendered", c.renderedOutputBufferCount).put("dropped", c.droppedBufferCount).put("skipped", c.skippedOutputBufferCount).put("maxConsec", c.maxConsecutiveDroppedBufferCount)
                        }
                    }
                } catch (e: Exception) { }
                latch.countDown()
            }
            try { latch.await(600, java.util.concurrent.TimeUnit.MILLISECONDS) } catch (e: Exception) { }
            return o.toString()
        }
        @JavascriptInterface fun kvDel(k: String) { kv.edit().remove(k).apply() }
        @JavascriptInterface fun kvClear() { kv.edit().clear().apply() }
        @JavascriptInterface fun pinGo(label: String, go: String) {
            ui.post {
                try {
                    if (!androidx.core.content.pm.ShortcutManagerCompat.isRequestPinShortcutSupported(this@MainActivity)) { toast("Your launcher does not support adding icons from apps"); return@post }
                    val i = Intent(this@MainActivity, MainActivity::class.java).setAction("com.astracore.phoenixmedia.GO").putExtra("go", go)
                    val sc = androidx.core.content.pm.ShortcutInfoCompat.Builder(this@MainActivity, "astra-go-" + go)
                        .setShortLabel(label).setLongLabel(label)
                        .setIcon(androidx.core.graphics.drawable.IconCompat.createWithResource(this@MainActivity, R.mipmap.ic_launcher))
                        .setIntent(i).build()
                    androidx.core.content.pm.ShortcutManagerCompat.requestPinShortcut(this@MainActivity, sc, null)
                } catch (e: Exception) { toast("Could not add the icon") }
            }
        }
        @JavascriptInterface fun pinShortcut(name: String) {
            ui.post {
                try {
                    val label = name.trim().ifEmpty { "Phoenix Media" }
                    if (!androidx.core.content.pm.ShortcutManagerCompat.isRequestPinShortcutSupported(this@MainActivity)) { toast("Your launcher does not support adding icons from apps"); return@post }
                    val i = Intent(this@MainActivity, MainActivity::class.java).setAction(Intent.ACTION_MAIN)
                    val sc = androidx.core.content.pm.ShortcutInfoCompat.Builder(this@MainActivity, "astra-" + label.hashCode())
                        .setShortLabel(label).setLongLabel(label)
                        .setIcon(androidx.core.graphics.drawable.IconCompat.createWithResource(this@MainActivity, R.mipmap.ic_launcher))
                        .setIntent(i).build()
                    androidx.core.content.pm.ShortcutManagerCompat.requestPinShortcut(this@MainActivity, sc, null)
                } catch (e: Exception) { toast("Could not add the icon") }
            }
        }
        @JavascriptInterface
        fun api(id: Int, method: String, url: String, body: String) {
            pool.execute {
                val r = api.handle(method, url, body)
                js("window.__astraResp($id,${r.first},${JSONObject.quote(r.second)})")
            }
        }
        @JavascriptInterface
        fun play(file: String, audioIdx: Int) {
            ui.post {
                val f = api.resolve(file)
                if (f == null) { evt("error"); return@post }
                if (autoFfFull || autoHwOnly || fallbackStep > 0) { autoFfFull = false; autoHwOnly = false; fallbackStep = 0; decoderDirty = true }   // each new video starts with the phone decoders again
                if (decoderDirty) { decoderDirty = false; player?.release(); player = null }   // new decoder choice: rebuild the player for this video
                val p = ensurePlayer()
                metaSent = false
                pendingAudio = audioIdx
                pendingText = -1
                api.currentFile = f
                p.setMediaItem(MediaItem.fromUri(Uri.fromFile(f)))
                p.prepare()
                p.playWhenReady = true
            }
        }
        @JavascriptInterface fun decoder(mode: String) {
            val m = if (mode == "hw" || mode == "sw") mode else "auto"
            if (m != decoderMode) { decoderMode = m; decoderDirty = true }
        }
        @JavascriptInterface fun subTrack(extractorIndex: Int) {
            pool.execute {
                val ord = if (extractorIndex < 0) -1 else api.textOrdinal(extractorIndex)
                ui.post { selectText(ord) }
            }
        }
        @JavascriptInterface fun audioTrack(n: Int) { ui.post { selectAudio(n) } }
        @JavascriptInterface fun fx(json: String) { ui.post { try { audioFx.applyFx(JSONObject(json)) } catch (e: Exception) { } } }
        @JavascriptInterface fun filters(b: Double, c: Double, s: Double, h: Double, w: Double) {
            ui.post { filt = floatArrayOf(b.toFloat(), c.toFloat(), s.toFloat(), h.toFloat(), w.toFloat()); applyFilters() }
        }
        @JavascriptInterface fun rect(l: Double, t: Double, w: Double, h: Double, show: Boolean) {
            ui.post {
                if (!show) { playerView.visibility = View.GONE; return@post }
                val d = resources.displayMetrics.density * curScale
                // fullscreen: the picture always fills the whole screen (the page's reported box can be off by the header / insets)
                val lp = if (fsLock) FrameLayout.LayoutParams(-1, -1) else FrameLayout.LayoutParams((w * d).toInt().coerceAtLeast(1), (h * d).toInt().coerceAtLeast(1))
                playerView.layoutParams = lp
                // Round the picture's corners like the web player box (12px) so it lines up with the border; square in fullscreen.
                playerView.clipToOutline = true
                playerView.outlineProvider = object : android.view.ViewOutlineProvider() {
                    override fun getOutline(v: View, o: android.graphics.Outline) {
                        o.setRoundRect(0, 0, v.width, v.height, if (fsLock) 0f else 12f * d)
                    }
                }
                playerView.invalidateOutline()
                vx = l; vy = t
                placeVideo()
                playerView.visibility = View.VISIBLE
            }
        }
        @JavascriptInterface fun orientation(mode: String) {
            ui.post {
                // Only the fullscreen player may rotate; everywhere else the screen stays upright.
                requestedOrientation = if (mode == "landscape") ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
            }
        }
        @JavascriptInterface fun fit(zoom: Boolean) {
            ui.post { playerView.resizeMode = if (zoom) AspectRatioFrameLayout.RESIZE_MODE_ZOOM else AspectRatioFrameLayout.RESIZE_MODE_FIT }
        }
        @JavascriptInterface fun playerFs(on: Boolean) {
            fsLock = on
            ui.post {
                // fullscreen is always landscape, even with the phone's auto-rotate switched off (sensor-landscape ignores that lock)
                requestedOrientation = if (!on) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT else ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                hideBars(); placeVideo(); playerView.invalidateOutline()
                web.evaluateJavascript("document.documentElement.classList.toggle('astra-nc',$on);setTimeout(function(){window.__astraSyncRect&&window.__astraSyncRect()},120)", null)
                if (on) nc.open() else nc.close()
            }
        }
        /** Opens a native page if one exists for [name]; returns false so the web page handles it otherwise. */
        @JavascriptInterface fun openScreen(name: String): Boolean {
            if (!screens.has(name)) return false
            ui.post { screens.open(name) }
            return true
        }
        @JavascriptInterface fun ncResume() { ui.post { if (fsLock) nc.resumeFromMenu() } }
        @JavascriptInterface fun viewportWidth(): String = viewportCssWidth().toString()
        @JavascriptInterface fun getUiScale(): Int = (uiScale * 100).toInt()
        @JavascriptInterface fun uiScale(pct: Int) {
            ui.post {
                val p = pct.coerceIn(50, 130)
                prefs.edit().putInt("ui", p).apply()
                uiScale = p / 100f
                applyUiScale()
            }
        }
        /** Saves a text file into Download/<folder>/ (for example Download/PhoenixMedia-subtitles/). Returns the short path, or "" on failure. */
        @JavascriptInterface fun saveTextIn(folder: String, name: String, text: String): String {
            return try {
                val fol = folder.replace(Regex("[^A-Za-z0-9._-]"), "_").trim('.').ifEmpty { "PhoenixMedia" }
                val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), fol)
                dir.mkdirs()
                val f = File(dir, name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").trim().ifEmpty { "file" })
                f.writeText(text)
                "Download/" + fol + "/" + f.name
            } catch (e: Exception) { "" }
        }
        @JavascriptInterface fun saveText(name: String, text: String): String = saveTextIn("PhoenixMedia-backup", name, text)
        /** Opens Android's own battery-saving list so the user can set Phoenix Media to "Unrestricted" (no special permission needed). */
        @JavascriptInterface fun batteryInfo(): String = try {
            val pm = getSystemService(android.content.Context.POWER_SERVICE) as android.os.PowerManager
            JSONObject().put("saver", pm.isPowerSaveMode).put("ignoring", if (Build.VERSION.SDK_INT >= 23) pm.isIgnoringBatteryOptimizations(packageName) else true).toString()
        } catch (e: Exception) { "{}" }
        @JavascriptInterface fun openBattery() { ui.post { try { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (e: Exception) { try { startActivity(Intent(Settings.ACTION_SETTINGS)) } catch (e2: Exception) {} } } }
        /** Opens a GitHub page in the browser (only github.com links, nothing else). */
        /** Update button: downloads the release APK and opens the installer (asks for the install permission first). */
        @JavascriptInterface fun openUrl(url: String) { if (url.startsWith("https://github.com/") || url.startsWith("https://anilist.co/")) ui.post { try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (e: Exception) {} } }
        @JavascriptInterface fun appInfo(): String = try {
            val pi = packageManager.getPackageInfo(packageName, 0)
            val am = getSystemService(android.content.Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val mi = android.app.ActivityManager.MemoryInfo(); am.getMemoryInfo(mi)
            val df = java.text.SimpleDateFormat("d MMM yyyy, HH:mm", java.util.Locale.getDefault())
            @Suppress("DEPRECATION") val code = if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else pi.versionCode.toLong()
            org.json.JSONObject().put("version", pi.versionName).put("code", code).put("pkg", packageName)
                .put("android", "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")")
                .put("device", Build.MANUFACTURER + " " + Build.MODEL).put("abi", Build.SUPPORTED_ABIS.firstOrNull() ?: "")
                .put("chap", Chapters.lastDebug).put("ram", (mi.totalMem / 1048576).toString() + " MB total, " + (mi.availMem / 1048576) + " MB free")
                .put("dataDir", (getExternalFilesDir(null) ?: filesDir).absolutePath)
                .put("installed", df.format(java.util.Date(pi.firstInstallTime))).put("updated", df.format(java.util.Date(pi.lastUpdateTime))).toString()
        } catch (e: Exception) { "{}" }
        @JavascriptInterface fun perf(mode: String) {
            getSharedPreferences("astra_ai", MODE_PRIVATE).edit().putString("perf", if (mode == "balanced") "balanced" else "fast").apply()
            perfMode = if (mode == "balanced") "balanced" else "fast"
        }
        @JavascriptInterface fun pip(): Boolean = enterPip()
        @JavascriptInterface fun pipAuto(on: Boolean) { this@MainActivity.pipAuto = on }
        @JavascriptInterface fun bgUpdate(on: Boolean) { getSharedPreferences("astra_upd", MODE_PRIVATE).edit().putBoolean("off", !on).apply(); UpdateJob.schedule(this@MainActivity, on) }
        @JavascriptInterface fun brightness(v: Double) { ui.post { try { val lp = window.attributes; lp.screenBrightness = if (v < 0) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else v.toFloat().coerceIn(0.01f, 1f); window.attributes = lp } catch (e: Exception) { } } }
        @JavascriptInterface fun getBrightness(): Double {
            val cur = window.attributes.screenBrightness
            if (cur >= 0f) return cur.toDouble()
            return try { Settings.System.getInt(contentResolver, Settings.System.SCREEN_BRIGHTNESS) / 255.0 } catch (e: Exception) { 0.5 }
        }
        /** Style for embedded (native) subtitles: size in sp-ish fraction, colours as #rrggbb, bg opacity 0-100, edge: 0 none 1 outline 2 shadow. */
        @JavascriptInterface fun subStyle(size: Double, color: String, bg: String, bgOp: Int, edge: Int, edgeColor: String, bold: Boolean, bottom: Double) {
            val run = Runnable {
                try {
                    val sv = playerView.subtitleView ?: return@Runnable
                    fun col(h: String, d: Int) = try { Color.parseColor(h) } catch (e: Exception) { d }
                    val bgc = if (bgOp <= 0) Color.TRANSPARENT else (col(bg, Color.BLACK) and 0x00FFFFFF) or ((bgOp.coerceIn(0, 100) * 255 / 100) shl 24)
                    sv.setApplyEmbeddedStyles(false); sv.setApplyEmbeddedFontSizes(false)
                    sv.setStyle(androidx.media3.ui.CaptionStyleCompat(col(color, Color.WHITE), bgc, Color.TRANSPARENT,
                        when (edge) { 1 -> androidx.media3.ui.CaptionStyleCompat.EDGE_TYPE_OUTLINE; 2 -> androidx.media3.ui.CaptionStyleCompat.EDGE_TYPE_DROP_SHADOW; else -> androidx.media3.ui.CaptionStyleCompat.EDGE_TYPE_NONE },
                        col(edgeColor, Color.BLACK), if (bold) android.graphics.Typeface.DEFAULT_BOLD else android.graphics.Typeface.DEFAULT))
                    sv.setFixedTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, size.toFloat().coerceIn(8f, 60f))
                    sv.setBottomPaddingFraction((0.08 + bottom / 100.0).toFloat().coerceIn(0f, 0.8f))
                } catch (e: Exception) { }
            }
            lastSubStyle = run; ui.post(run)
        }
        @JavascriptInterface fun resume() { ui.post { player?.playWhenReady = true } }
        @JavascriptInterface fun pause() { ui.post { player?.playWhenReady = false } }
        @JavascriptInterface fun seek(sec: Double) { ui.post { player?.seekTo((sec * 1000).toLong()) } }
        @JavascriptInterface fun channels(mode: String) { this@MainActivity.channelMode.mode = when (mode) { "mono" -> 1; "left" -> 2; "right" -> 3; else -> 0 } }
        @JavascriptInterface fun audioDelay(ms: Int) { this@MainActivity.audioDelay.targetMs = ms.coerceIn(-5000, 5000) }
        @JavascriptInterface fun volume(v: Double) { ui.post { player?.volume = v.toFloat().coerceIn(0f, 1f) } }
        @JavascriptInterface fun boost(pct: Int) { ui.post { audioFx.setBoost(pct.coerceIn(0, 100) * 15) } }   // 0-100% -> up to +15 dB
        @JavascriptInterface fun zoom(s: Double, tx: Double, ty: Double) {
            ui.post {
                zoomOn = s > 1.01
                applyFilters()   // zoom needs the TextureView; this swaps to it (and back to the fast SurfaceView at 1x)
                val v = playerView.videoSurfaceView ?: return@post
                val d = resources.displayMetrics.density * curScale
                v.scaleX = s.toFloat(); v.scaleY = s.toFloat()
                v.translationX = (tx * d).toFloat(); v.translationY = (ty * d).toFloat()
            }
        }
        /** Saves the picture at [sec] (full size) to Pictures/PhoenixMedia. Returns the file name, or "" on failure. */
        @JavascriptInterface fun screenshot(sec: Double): String {
            val f = api.currentFile ?: return ""
            return try {
                val r = android.media.MediaMetadataRetriever()
                r.setDataSource(f.absolutePath)
                val bmp = r.getFrameAtTime((sec * 1_000_000).toLong(), android.media.MediaMetadataRetriever.OPTION_CLOSEST) ?: run { r.release(); return "" }
                r.release()
                val name = f.nameWithoutExtension.take(40) + "_" + (sec * 1000).toLong() + ".jpg"
                val cv = android.content.ContentValues().apply {
                    put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, name)
                    put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                    if (Build.VERSION.SDK_INT >= 29) put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/PhoenixMedia")
                }
                val uri = contentResolver.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv) ?: return ""
                contentResolver.openOutputStream(uri)?.use { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 95, it) }
                bmp.recycle()
                name
            } catch (e: Exception) { "" }
        }
        @JavascriptInterface fun speed(v: Double) { ui.post { player?.playbackParameters = PlaybackParameters(v.toFloat()) } }
        @JavascriptInterface fun stop() { ui.post { player?.stop(); player?.clearMediaItems() } }
    }
}
