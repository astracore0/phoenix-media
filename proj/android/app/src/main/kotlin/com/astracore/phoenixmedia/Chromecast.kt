package com.astracore.phoenixmedia

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.mediarouter.media.MediaRouter
import com.google.android.gms.cast.CastMediaControlIntent
import com.google.android.gms.cast.MediaInfo
import com.google.android.gms.cast.MediaLoadRequestData
import com.google.android.gms.cast.MediaMetadata
import com.google.android.gms.cast.MediaSeekOptions
import com.google.android.gms.cast.framework.CastContext
import com.google.android.gms.cast.framework.OptionsProvider
import com.google.android.gms.cast.framework.SessionProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Tells the Cast framework which receiver to use: Google's default media receiver, no registration needed. */
class CastOpts : OptionsProvider {
    override fun getCastOptions(c: Context): com.google.android.gms.cast.framework.CastOptions =
        com.google.android.gms.cast.framework.CastOptions.Builder().setReceiverApplicationId(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID).build()
    override fun getAdditionalSessionProviders(c: Context): MutableList<SessionProvider>? = null
}

/** Chromecast / Google TV casting through the Google Cast framework (needs Google Play services on the phone). */
object Chromecast {
    private val main = Handler(Looper.getMainLooper())
    private var cc: CastContext? = null
    private var router: MediaRouter? = null
    private var cb: MediaRouter.Callback? = null
    @Volatile private var err = ""
    private val stopScanRun = Runnable { stopScan() }

    private fun <T> onMain(d: T, f: () -> T): T {
        if (Looper.myLooper() == Looper.getMainLooper()) return try { f() } catch (e: Throwable) { err = e.message ?: e.toString(); d }
        val l = CountDownLatch(1); var r = d
        main.post { try { r = f() } catch (e: Throwable) { err = e.message ?: e.toString() }; l.countDown() }
        l.await(5, TimeUnit.SECONDS)
        return r
    }

    private fun init(ctx: Context): Boolean {
        if (cc != null) return true
        return try {
            @Suppress("DEPRECATION") val c = CastContext.getSharedInstance(ctx.applicationContext)
            cc = c; router = MediaRouter.getInstance(ctx.applicationContext); true
        } catch (e: Throwable) { err = "Google Play services is missing or too old on this phone"; false }
    }

    fun scan(ctx: Context, on: Boolean): JSONObject = onMain(JSONObject().put("ok", false).put("error", err.ifEmpty { "Cast is not available" })) {
        if (!init(ctx)) return@onMain JSONObject().put("ok", false).put("error", err)
        main.removeCallbacks(stopScanRun)
        if (on) {
            if (cb == null) {
                val c = object : MediaRouter.Callback() {}
                cb = c
                router!!.addCallback(cc!!.mergedSelector ?: return@onMain JSONObject().put("ok", false).put("error", "Cast is not available"), c, MediaRouter.CALLBACK_FLAG_REQUEST_DISCOVERY)
            }
            main.postDelayed(stopScanRun, 60000)
        } else stopScan()
        JSONObject().put("ok", true)
    }

    private fun stopScan() { try { cb?.let { router?.removeCallback(it) } } catch (e: Throwable) { }; cb = null }

    fun devices(ctx: Context): JSONObject = onMain(JSONObject().put("devices", JSONArray()).put("error", err)) {
        if (!init(ctx)) return@onMain JSONObject().put("devices", JSONArray()).put("error", err)
        val sel = cc!!.mergedSelector
        val arr = JSONArray()
        router!!.routes.forEach { r ->
            if (!r.isDefault && sel != null && r.matchesSelector(sel))
                arr.put(JSONObject().put("id", r.id).put("name", r.name).put("connecting", r.isConnecting).put("selected", r.isSelected))
        }
        JSONObject().put("devices", arr)
    }

    fun connect(ctx: Context, id: String): JSONObject = onMain(JSONObject().put("ok", false).put("error", "Cast is not available")) {
        if (!init(ctx)) return@onMain JSONObject().put("ok", false).put("error", err)
        val r = router!!.routes.firstOrNull { it.id == id } ?: return@onMain JSONObject().put("ok", false).put("error", "Device not found. Scan again")
        router!!.selectRoute(r)
        JSONObject().put("ok", true)
    }

    fun disconnect(ctx: Context): JSONObject = onMain(JSONObject().put("ok", false)) {
        if (!init(ctx)) return@onMain JSONObject().put("ok", false)
        cc!!.sessionManager.endCurrentSession(true)
        try { router!!.unselect(MediaRouter.UNSELECT_REASON_DISCONNECTED) } catch (e: Throwable) { }
        JSONObject().put("ok", true)
    }

    fun status(ctx: Context): JSONObject = onMain(JSONObject().put("connected", false).put("error", err)) {
        if (!init(ctx)) return@onMain JSONObject().put("connected", false).put("error", err)
        val s = cc!!.sessionManager.currentCastSession
        val o = JSONObject()
        if (s == null || !s.isConnected) return@onMain o.put("connected", false).put("connecting", router!!.selectedRoute.let { !it.isDefault && it.isConnecting })
        val rmc = s.remoteMediaClient
        o.put("connected", true).put("name", s.castDevice?.friendlyName ?: "Chromecast")
        if (rmc != null) o.put("state", rmc.playerState).put("pos", rmc.approximateStreamPosition / 1000).put("dur", rmc.streamDuration / 1000).put("idle", rmc.idleReason)
        o
    }

    fun play(ctx: Context, f: File, title: String, startSec: Int): JSONObject {
        val url = Dlna.urlFor(f) ?: return JSONObject().put("ok", false).put("error", "Connect to Wi-Fi (or turn on the hotspot) first")
        return onMain(JSONObject().put("ok", false).put("error", err.ifEmpty { "Could not cast" })) {
            if (!init(ctx)) return@onMain JSONObject().put("ok", false).put("error", err)
            val s = cc!!.sessionManager.currentCastSession
            val rmc = s?.remoteMediaClient
            if (s == null || !s.isConnected || rmc == null) return@onMain JSONObject().put("ok", false).put("error", "Connect to a Chromecast first")
            val md = MediaMetadata(MediaMetadata.MEDIA_TYPE_MOVIE); md.putString(MediaMetadata.KEY_TITLE, title)
            val mi = MediaInfo.Builder(url).setStreamType(MediaInfo.STREAM_TYPE_BUFFERED).setContentType(Dlna.mimeOf(f.name)).setMetadata(md).build()
            rmc.load(MediaLoadRequestData.Builder().setMediaInfo(mi).setAutoplay(true).setCurrentTime(maxOf(0, startSec) * 1000L).build())
            JSONObject().put("ok", true).put("name", s.castDevice?.friendlyName ?: "Chromecast")
        }
    }

    fun ctl(ctx: Context, action: String, pos: Int): JSONObject = onMain(JSONObject().put("ok", false)) {
        val rmc = cc?.sessionManager?.currentCastSession?.remoteMediaClient ?: return@onMain JSONObject().put("ok", false)
        when (action) {
            "pause" -> rmc.pause(); "play" -> rmc.play(); "stop" -> rmc.stop()
            "seek" -> rmc.seek(MediaSeekOptions.Builder().setPosition(maxOf(0, pos) * 1000L).build())
        }
        JSONObject().put("ok", true)
    }
}
