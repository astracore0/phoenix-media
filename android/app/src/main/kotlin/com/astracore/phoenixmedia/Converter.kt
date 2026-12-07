package com.astracore.phoenixmedia

import android.content.Context
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.effect.Brightness
import androidx.media3.effect.Contrast
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.HslAdjustment
import androidx.media3.effect.Presentation
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.transformer.Composition
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * Makes a copy of a video that this phone plays smoothly: H.264, 8-bit, optional lower frame rate / size / baked-in picture filters.
 * Uses the phone's hardware encoder (Media3 Transformer), so the APK does not grow. The original file is never touched.
 * Output: Android/data/<app>/files/converted/
 */
class Converter(private val ctx: Context, private val resolve: (String) -> File?) {
    private val main = Handler(Looper.getMainLooper())
    private val dir = File(Storage.base(ctx), "converted").also { it.mkdirs() }

    class Job(val id: String, val file: File, val rel: String, val out: File) {
        @Volatile var state = "queued"      // queued, running, done, error, cancelled
        @Volatile var pct = 0
        @Volatile var msg = ""
        @Volatile var startedAt = System.currentTimeMillis()
        @Volatile var endedAt = 0L
        @Volatile var height = 0
        @Volatile var tr: Transformer? = null
    }
    private val jobs = LinkedHashMap<String, Job>()

    // ---------- what the phone can do ----------
    /** Looks at the first video track and asks the phone's decoders whether they can play it in hardware. */
    fun probe(rel: String): JSONObject {
        val f = resolve(rel) ?: return JSONObject().put("error", "File not found")
        val ex = MediaExtractor()
        return try {
            ex.setDataSource(f.absolutePath)
            var fmt: MediaFormat? = null
            for (i in 0 until ex.trackCount) { val t = ex.getTrackFormat(i); if ((t.getString(MediaFormat.KEY_MIME) ?: "").startsWith("video/")) { fmt = t; break } }
            if (fmt == null) return JSONObject().put("error", "No video track")
            val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
            val w = if (fmt.containsKey(MediaFormat.KEY_WIDTH)) fmt.getInteger(MediaFormat.KEY_WIDTH) else 0
            val h = if (fmt.containsKey(MediaFormat.KEY_HEIGHT)) fmt.getInteger(MediaFormat.KEY_HEIGHT) else 0
            val fps = if (fmt.containsKey(MediaFormat.KEY_FRAME_RATE)) try { fmt.getInteger(MediaFormat.KEY_FRAME_RATE) } catch (e: Exception) { Math.round(fmt.getFloat(MediaFormat.KEY_FRAME_RATE)) } else 0
            val prof = if (fmt.containsKey(MediaFormat.KEY_PROFILE)) fmt.getInteger(MediaFormat.KEY_PROFILE) else -1
            val tenBit = (mime == MimeTypes.VIDEO_H265 && prof == 2) || (mime == MimeTypes.VIDEO_H264 && prof == 16) || (mime == MimeTypes.VIDEO_AV1 && prof == 2)
            var hw = false; var sw = false
            for (ci in MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos) {
                if (ci.isEncoder || !ci.supportedTypes.any { it.equals(mime, true) }) continue
                val ok = try { ci.getCapabilitiesForType(mime).isFormatSupported(fmt) } catch (e: Exception) { false }
                val isHw = if (android.os.Build.VERSION.SDK_INT >= 29) ci.isHardwareAccelerated else !ci.name.startsWith("OMX.google.") && !ci.name.startsWith("c2.android.")
                if (ok && isHw) hw = true else if (ok) sw = true
            }
            val smooth = hw
            JSONObject().put("codec", mime.removePrefix("video/")).put("width", w).put("height", h).put("fps", fps).put("tenBit", tenBit)
                .put("hwDecode", hw).put("swDecode", sw).put("smooth", smooth)
                .put("advice", if (smooth) "Plays in hardware on this phone." else if (sw) "This phone plays it with software decoding, so it can stutter or heat up. A converted copy will play smoothly." else "This phone cannot decode this video by itself. The app uses its built-in decoder; a converted copy may fail for the same reason.")
        } catch (e: Exception) { JSONObject().put("error", e.message ?: "Could not read the file") } finally { try { ex.release() } catch (e: Exception) { } }
    }

    // ---------- converting ----------
    /** o: fps (0 = keep, 24, 30), height (0 = keep, 1080, 720, 480), quality (low, balanced, high), filters {b,c,s} (percent, 100 = unchanged) or none. */
    fun start(rel: String, o: JSONObject): JSONObject {
        val f = resolve(rel) ?: return JSONObject().put("error", "File not found")
        synchronized(jobs) { jobs.values.firstOrNull { it.rel == rel && (it.state == "queued" || it.state == "running") }?.let { return pub(it) } }
        val fps = o.optInt("fps", 0); val height = o.optInt("height", 0); val q = o.optString("quality", "balanced")
        val tag = (if (height > 0) "${height}p" else "src") + (if (fps > 0) "-${fps}fps" else "") + "-" + q + (if (o.optJSONObject("filters") != null) "-fx" else "")
        val out = File(dir, f.nameWithoutExtension + " [" + tag + "].mp4")
        val j = Job(UUID.randomUUID().toString().take(8), f, rel, out); j.height = height
        synchronized(jobs) { jobs[j.id] = j }
        main.post { runJob(j, fps, height, q, o.optJSONObject("filters")) }
        return pub(j)
    }

    private fun runJob(j: Job, fps: Int, height: Int, q: String, fx: JSONObject?) {
        try {
            j.state = "running"; j.msg = "Starting"
            val fl = ArrayList<Effect>()
            if (fps > 0) fl.add(FrameDropEffect.createDefaultFrameDropEffect(fps.toFloat()))   // drops frames evenly, so 60 -> 30 keeps the motion smooth
            if (height > 0) fl.add(Presentation.createForHeight(height))
            if (fx != null) {
                val b = fx.optDouble("b", 100.0); val c = fx.optDouble("c", 100.0); val s = fx.optDouble("s", 100.0)
                if (Math.abs(b - 100) > 0.5) fl.add(Brightness(((b - 100) / 100.0).coerceIn(-1.0, 1.0).toFloat()))
                if (Math.abs(c - 100) > 0.5) fl.add(Contrast(((c - 100) / 100.0).coerceIn(-1.0, 1.0).toFloat()))
                if (Math.abs(s - 100) > 0.5) fl.add(HslAdjustment.Builder().adjustSaturation((s - 100).coerceIn(-100.0, 100.0).toFloat()).build())
            }
            val edited = EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(j.file))).setEffects(Effects(emptyList<AudioProcessor>(), fl)).build()
            val bits = when (q) { "low" -> 1_500_000; "high" -> 6_000_000; else -> 3_000_000 }.let { b0 -> if (height in 1..480) b0 / 2 else if (height >= 1080) b0 * 2 else b0 }
            val enc = DefaultEncoderFactory.Builder(ctx)
                .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bits).build())
                .setEnableFallback(true).build()
            val tr = Transformer.Builder(ctx)
                .setVideoMimeType(MimeTypes.VIDEO_H264).setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(enc)
                .addListener(object : Transformer.Listener {
                    override fun onCompleted(composition: Composition, exportResult: ExportResult) { j.pct = 100; j.state = "done"; j.msg = ""; j.endedAt = System.currentTimeMillis(); j.tr = null }
                    override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                        j.state = if (j.state == "cancelled") "cancelled" else "error"
                        j.msg = if (j.state == "cancelled") "Stopped" else (exportException.message ?: "Conversion failed") + " (error " + exportException.errorCodeName + ")"
                        j.endedAt = System.currentTimeMillis(); j.tr = null; try { j.out.delete() } catch (e: Exception) { }
                    }
                }).build()
            j.tr = tr
            if (j.out.exists()) j.out.delete()
            tr.start(edited, j.out.absolutePath)
            poll(j)
        } catch (e: Exception) { j.state = "error"; j.msg = e.message ?: "Could not start"; j.endedAt = System.currentTimeMillis() }
    }

    private fun poll(j: Job) {
        val tr = j.tr ?: return
        val ph = ProgressHolder()
        if (tr.getProgress(ph) == Transformer.PROGRESS_STATE_AVAILABLE) { j.pct = ph.progress.coerceIn(0, 99); j.msg = "" }
        if (j.state == "running") main.postDelayed({ poll(j) }, 700)
    }

    fun stop(id: String): Boolean {
        var any = false
        synchronized(jobs) { jobs.values.filter { id == "all" || id == "cv:" + it.id }.forEach { j ->
            if (j.state == "running" || j.state == "queued") { j.state = "cancelled"; j.msg = "Stopped"; j.endedAt = System.currentTimeMillis(); val t = j.tr; main.post { try { t?.cancel() } catch (e: Exception) { }; try { j.out.delete() } catch (e: Exception) { } }; any = true }
        } }
        return any
    }

    fun clear() { synchronized(jobs) { jobs.entries.removeAll { it.value.state != "running" && it.value.state != "queued" } } }

    private fun pub(j: Job): JSONObject {
        val live = j.state == "running" || j.state == "queued"
        val end = if (live) System.currentTimeMillis() else (if (j.endedAt > 0) j.endedAt else System.currentTimeMillis())
        return JSONObject().put("id", "cv:" + j.id).put("type", "transcode").put("title", j.file.nameWithoutExtension).put("file", j.rel)
            .put("label", "CONVERT - H.264 8-bit").put("state", if (j.state == "done") "done" else j.state).put("pct", j.pct)
            .put("height", j.height).put("elapsed", (end - j.startedAt) / 1000).put("msg", j.msg)
            .put("out", if (j.state == "done") j.out.absolutePath else "").put("canPause", false).put("canStop", live).put("canClear", !live).put("created", j.startedAt)
    }

    fun tasks(): JSONArray { val a = JSONArray(); synchronized(jobs) { jobs.values.sortedByDescending { it.startedAt }.forEach { a.put(pub(it)) } }; return a }

    fun list(): JSONArray {
        val a = JSONArray()
        (dir.listFiles() ?: emptyArray()).filter { it.isFile && it.extension == "mp4" }.sortedByDescending { it.lastModified() }
            .forEach { a.put(JSONObject().put("name", it.name).put("path", it.absolutePath).put("bytes", it.length())) }
        return a
    }

    fun delete(name: String, all: Boolean): Int {
        var n = 0
        if (all) (dir.listFiles() ?: emptyArray()).forEach { if (it.isFile && it.delete()) n++ }
        else if (name.isNotEmpty() && !name.contains('/') && !name.contains('\\')) { val f = File(dir, name); if (f.isFile && f.delete()) n++ }
        return n
    }

    fun size(): Long = Storage.size(dir)
}
