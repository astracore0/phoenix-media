package com.astracore.phoenixmedia

import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.DefaultTimeBar
import androidx.media3.ui.TimeBar
import org.json.JSONObject
import kotlin.math.abs

/**
 * Native player controls (plain Android Views) over the fullscreen video, laid out like a streaming app:
 * top: title + episode, then Video / Audio & Subtitles / Next Episode;  middle: replay 10, play/pause, forward 10;
 * bottom: thin seekbar with time, then play + volume (left), Episodes (centre), lock + cast + exit fullscreen (right).
 * The panels those buttons open (settings tabs, episode list) are the page's own, restyled to match.
 *
 * Gestures: tap shows/hides, double tap left/right = -10 s / +10 s, horizontal drag = seek,
 * vertical drag on the left half = brightness, on the right half = volume (indicator on the opposite side).
 */
@UnstableApi
class NativeControls(
    private val act: Activity,
    private val scale: Float,
    private val player: () -> ExoPlayer?,
    private val cb: Callbacks
) : FrameLayout(act) {

    interface Callbacks {
        fun next()
        fun prev()
        fun back()
        fun panel(name: String)          // "video" | "subs" | "episodes"
        fun synced(paused: Boolean)      // tell the page the player was paused / resumed
        fun mute()
        fun cast()
        fun info(done: (title: String, sub: String, quality: String, muted: Boolean, skip: String) -> Unit)
        fun chapters(done: (LongArray, List<String>) -> Unit)
        fun skip()                       // skip opening / ending / next chapter (whatever the page offers)
        fun ui(shown: Boolean)           // controls shown or hidden (the page shows the pause info only while they are hidden)
    }

    private val accent = Color.parseColor("#E5383B")
    private val h = Handler(Looper.getMainLooper())
    private val dm = act.resources.displayMetrics
    private fun dp(v: Int) = (v * dm.density * scale).toInt()

    private val topBar = FrameLayout(act)
    private val titleBox = LinearLayout(act)
    private val btnBox = LinearLayout(act)
    private val labels = ArrayList<TextView>()
    private val titleTv = TextView(act)
    private val subTv = TextView(act)
    private val qualTv = TextView(act)
    private val mid = LinearLayout(act)
    private val bottom = LinearLayout(act)
    private val timeTv = TextView(act)
    private val bar = DefaultTimeBar(act)
    private val playBtn: ImageButton
    private val bigPlay: ImageButton
    private val volBtn: ImageButton
    private val lockBtn: ImageButton
    private val btnRow = FrameLayout(act)
    private val seekToast = TextView(act)
    private val ind = LinearLayout(act)
    private val indIcon = ImageView(act)
    private val indFill = View(act)
    private val indTrack = FrameLayout(act)
    private val indTv = TextView(act)
    private val chapTv = TextView(act)
    private val skipPill = TextView(act)
    private val allLabels = ArrayList<TextView>()
    private lateinit var chapBtn: View
    private var chapStarts = LongArray(0)
    private var chapNames: List<String> = emptyList()
    private var skipLabel = ""
    private lateinit var smartBtn: View
    private var smartHidden = ""     // label the user hid with a long press; it comes back when the label changes
    private fun smartTv() = (smartBtn as LinearLayout).getChildAt(1) as TextView
    private fun nextChapterStart(): Long? { val p = player() ?: return null; val pos = p.currentPosition; return chapStarts.firstOrNull { it > pos + 800 } }
    private fun smartClick() {
        if (skipLabel.isNotEmpty()) { cb.skip(); return }
        nextChapterStart()?.let { seekToMs(it) }
    }
    /** Decides what the top-right smart button says (or hides it). */
    private fun updateSmart() {
        val label = if (skipLabel.isNotEmpty()) skipLabel else if (nextChapterStart() != null) "Next chapter" else ""
        val want = label.isNotEmpty() && label != smartHidden && !locked
        if (label != smartHidden && smartHidden.isNotEmpty()) smartHidden = ""
        val t = smartTv()
        if (label.isNotEmpty() && t.text.toString() != label) { t.text = label; t.tag = label }
        val vis = if (want) VISIBLE else GONE
        if (smartBtn.visibility != vis) { smartBtn.visibility = vis; post { fitTop() } }
    }

    private var shown = true
    private var locked = false
    private var scrubbing = false
    private var remaining = true

    private val tick = object : Runnable {
        private var n = 0
        override fun run() { refresh(); if (++n % 4 == 0) loadInfo(); h.postDelayed(this, 250) }
    }
    private val hide = Runnable { if (!scrubbing) setShown(false) }

    init {
        visibility = GONE
        val touch = View(act)
        addView(touch, LayoutParams(-1, -1))
        setupGestures(touch)

        // ---- top: title block left, text buttons right ----
        topBar.setPadding(dp(24), dp(14), dp(24), dp(30))
        topBar.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xB3000000.toInt(), 0))
        val tl = titleBox; tl.orientation = LinearLayout.VERTICAL
        titleTv.setTextColor(Color.WHITE); titleTv.textSize = 20f * scale; titleTv.typeface = Typeface.DEFAULT_BOLD; titleTv.maxLines = 1
        titleTv.ellipsize = android.text.TextUtils.TruncateAt.END
        subTv.setTextColor(0xCCFFFFFF.toInt()); subTv.textSize = 12f * scale
        tl.addView(titleTv); tl.addView(subTv)
        topBar.addView(tl, LayoutParams(-2, -2, Gravity.START or Gravity.TOP).also { it.marginEnd = dp(360) })
        val tr = btnBox; tr.gravity = Gravity.CENTER_VERTICAL
        tr.addView(textBtn(R.drawable.nc_video, "Video", qualTv) { cb.panel("video") })
        chapBtn = textBtn(R.drawable.nc_chapters, "Chapters", null) { cb.panel("chapters") }
        chapBtn.visibility = GONE
        tr.addView(chapBtn)
        tr.addView(textBtn(R.drawable.nc_cc, "Audio & Subtitles", null) { cb.panel("subs") })
        // one smart button: "Skip Opening / Skip Ending / Next chapter" when there is one; hold it to hide it
        smartBtn = textBtn(R.drawable.nc_next, "Next chapter", null) { smartClick() }
        smartBtn.setOnLongClickListener { smartHidden = smartTv().text.toString(); smartBtn.visibility = GONE; fitTop(); true }
        smartBtn.visibility = GONE
        tr.addView(smartBtn)
        topBar.addView(tr, LayoutParams(-2, -2, Gravity.END or Gravity.TOP))
        // the title never runs under the buttons: it gets exactly the room that is left
        tr.addOnLayoutChangeListener { _, l, _, r, _, _, _, _, _ ->
            if (width < (600 * dm.density)) return@addOnLayoutChangeListener
            val lp = tl.layoutParams as LayoutParams; val m = (r - l) + dp(16)
            if (lp.marginEnd != m) { lp.marginEnd = m; tl.layoutParams = lp }
        }
        addView(topBar, LayoutParams(-1, -2, Gravity.TOP))

        // ---- middle: replay 10 / play / forward 10 ----
        mid.gravity = Gravity.CENTER
        mid.addView(skipBtn(false) { seekBy(-10_000) }, LinearLayout.LayoutParams(dp(44), dp(44)))
        bigPlay = icon(R.drawable.nc_pause) { togglePlay() }
        bigPlay.scaleType = ImageView.ScaleType.FIT_CENTER   // scale the small vector up to the button size
        bigPlay.setPadding(dp(14), dp(14), dp(14), dp(14))
        mid.addView(bigPlay, LinearLayout.LayoutParams(dp(104), dp(104)).also { it.setMargins(dp(44), 0, dp(44), 0) })
        mid.addView(skipBtn(true) { seekBy(10_000) }, LinearLayout.LayoutParams(dp(44), dp(44)))
        addView(mid, LayoutParams(-2, -2, Gravity.CENTER))

        // ---- bottom: seekbar + time, then the button row ----
        bottom.orientation = LinearLayout.VERTICAL
        bottom.setPadding(dp(24), dp(30), dp(24), dp(10))
        bottom.background = GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, intArrayOf(0xB3000000.toInt(), 0))
        val line = LinearLayout(act); line.gravity = Gravity.CENTER_VERTICAL
        bar.setPlayedColor(accent); bar.setScrubberColor(accent)
        bar.setBufferedColor(0x66FFFFFF); bar.setUnplayedColor(0x33FFFFFF)
        bar.addListener(object : TimeBar.OnScrubListener {
            override fun onScrubStart(t: TimeBar, position: Long) { scrubbing = true; h.removeCallbacks(hide) }
            override fun onScrubMove(t: TimeBar, position: Long) { timeTv.text = fmt(position); val c = chapterAt(position); flash(if (c != null) fmt(position) + "  \u00b7  " + c else fmt(position)) }
            override fun onScrubStop(t: TimeBar, position: Long, canceled: Boolean) {
                scrubbing = false
                if (!canceled) seekToMs(position)
                poke()
            }
        })
        line.addView(bar, LinearLayout.LayoutParams(0, dp(30), 1f))
        timeTv.setTextColor(Color.WHITE); timeTv.textSize = 14f * scale; timeTv.setPadding(dp(14), 0, 0, 0)
        timeTv.setOnClickListener { remaining = !remaining; refresh() }
        line.addView(timeTv, LinearLayout.LayoutParams(-2, -2))
        bottom.addView(line, LinearLayout.LayoutParams(-1, -2))

        // row: [play][volume] ...... [Episodes ^] ...... [lock][cast][exit]
        val left = LinearLayout(act); left.gravity = Gravity.CENTER_VERTICAL
        playBtn = big(icon(R.drawable.nc_pause) { togglePlay() })
        volBtn = big(icon(R.drawable.nc_vol) { cb.mute() })
        left.addView(playBtn, LinearLayout.LayoutParams(dp(46), dp(46)))
        left.addView(big(icon(R.drawable.nc_prev) { cb.prev() }), LinearLayout.LayoutParams(dp(46), dp(46)))
        left.addView(big(icon(R.drawable.nc_next) { cb.next() }), LinearLayout.LayoutParams(dp(46), dp(46)))
        left.addView(volBtn, LinearLayout.LayoutParams(dp(46), dp(46)))
        btnRow.addView(left, LayoutParams(-2, -2, Gravity.START or Gravity.CENTER_VERTICAL))
        val ep = LinearLayout(act); ep.gravity = Gravity.CENTER
        val epT = TextView(act); epT.text = "Episodes"; epT.setTextColor(Color.WHITE); epT.textSize = 15f * scale; epT.typeface = Typeface.DEFAULT_BOLD
        val epI = ImageView(act); epI.setImageResource(R.drawable.nc_chev_up)
        ep.addView(epT); ep.addView(epI, LinearLayout.LayoutParams(dp(22), dp(22)).also { it.marginStart = dp(4) })
        ep.setPadding(dp(14), dp(10), dp(14), dp(10))
        ep.setOnClickListener { cb.panel("episodes") }
        btnRow.addView(ep, LayoutParams(-2, -2, Gravity.CENTER))
        val right = LinearLayout(act); right.gravity = Gravity.CENTER_VERTICAL
        lockBtn = icon(R.drawable.nc_unlock) { setLocked(true) }
        right.addView(lockBtn, LinearLayout.LayoutParams(dp(46), dp(46)))
        right.addView(icon(R.drawable.nc_cast) { cb.cast() }, LinearLayout.LayoutParams(dp(46), dp(46)))
        right.addView(icon(R.drawable.nc_fsexit) { cb.back() }, LinearLayout.LayoutParams(dp(46), dp(46)))
        btnRow.addView(right, LayoutParams(-2, -2, Gravity.END or Gravity.CENTER_VERTICAL))
        bottom.addView(btnRow, LinearLayout.LayoutParams(-1, dp(48)))
        addView(bottom, LayoutParams(-1, -2, Gravity.BOTTOM))
        chapTv.setTextColor(0xE6FFFFFF.toInt()); chapTv.textSize = 12f * scale; chapTv.maxLines = 1; chapTv.visibility = GONE
        chapTv.setPadding(dp(10), dp(4), dp(10), dp(4)); chapTv.ellipsize = android.text.TextUtils.TruncateAt.END
        chapTv.background = GradientDrawable().also { it.cornerRadius = dp(10).toFloat(); it.setColor(0x66000000) }
        addView(chapTv, LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.START).also { it.bottomMargin = dp(104); it.marginStart = dp(26) })
        skipPill.setTextColor(Color.WHITE); skipPill.textSize = 14f * scale; skipPill.typeface = Typeface.DEFAULT_BOLD; skipPill.visibility = GONE
        skipPill.setPadding(dp(18), dp(10), dp(18), dp(10))
        skipPill.background = GradientDrawable().also { it.cornerRadius = dp(22).toFloat(); it.setColor(0xCC141417.toInt()); it.setStroke(dp(1), 0x55FFFFFF) }
        skipPill.setOnClickListener { cb.skip() }
        addView(skipPill, LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.END).also { it.bottomMargin = dp(104); it.marginEnd = dp(26) })

        // ---- seek toast + brightness/volume indicator ----
        seekToast.setTextColor(Color.WHITE); seekToast.textSize = 22f * scale; seekToast.gravity = Gravity.CENTER
        seekToast.setPadding(dp(16), dp(8), dp(16), dp(8)); seekToast.visibility = GONE
        seekToast.background = GradientDrawable().also { it.cornerRadius = dp(12).toFloat(); it.setColor(0xAA000000.toInt()) }
        addView(seekToast, LayoutParams(-2, -2, Gravity.CENTER_HORIZONTAL or Gravity.TOP).also { it.topMargin = dp(80) })

        ind.orientation = LinearLayout.VERTICAL; ind.gravity = Gravity.CENTER_HORIZONTAL
        ind.setPadding(dp(10), dp(12), dp(10), dp(12)); ind.visibility = GONE
        ind.background = GradientDrawable().also { it.cornerRadius = dp(16).toFloat(); it.setColor(0xAA000000.toInt()) }
        indTv.setTextColor(Color.WHITE); indTv.textSize = 12f * scale; indTv.gravity = Gravity.CENTER
        ind.addView(indTv, LinearLayout.LayoutParams(-2, -2))
        indTrack.background = GradientDrawable().also { it.cornerRadius = dp(3).toFloat(); it.setColor(0x44FFFFFF) }
        indFill.background = GradientDrawable().also { it.cornerRadius = dp(3).toFloat(); it.setColor(accent) }
        indTrack.addView(indFill, LayoutParams(-1, 0, Gravity.BOTTOM))
        ind.addView(indTrack, LinearLayout.LayoutParams(dp(6), dp(120)).also { it.setMargins(0, dp(8), 0, dp(8)) })
        ind.addView(indIcon, LinearLayout.LayoutParams(dp(22), dp(22)))
        addView(ind, LayoutParams(-2, -2, Gravity.CENTER_VERTICAL))
    }

    /** Landscape: title left, buttons right on one line. Portrait: buttons drop under the title and the labels shorten. */
    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
        super.onSizeChanged(w, h, ow, oh)
        val portrait = w < (600 * dm.density)
        val tl = titleBox.layoutParams as LayoutParams
        val tr = btnBox.layoutParams as LayoutParams
        if (portrait) {
            tl.marginEnd = 0
            tr.gravity = Gravity.START or Gravity.TOP; tr.topMargin = dp(52); tr.marginStart = 0
            qualTv.visibility = GONE
            for (t in labels) t.textSize = 12f * scale
        } else {
            tl.marginEnd = dp(360)
            tr.gravity = Gravity.END or Gravity.TOP; tr.topMargin = 0
            qualTv.visibility = VISIBLE
            for (t in labels) t.textSize = 14f * scale
        }
        titleBox.layoutParams = tl; btnBox.layoutParams = tr
        if (!portrait) post { fitTop() }
        for (i in 0 until mid.childCount) { val c = mid.getChildAt(i); val lp = c.layoutParams as LinearLayout.LayoutParams
            if (i == 1) { val m = if (portrait) dp(22) else dp(44); lp.setMargins(m, 0, m, 0); c.layoutParams = lp } }
    }

    /** Not enough room for the words (small screen / big UI size)? Drop the long quality text first, then show icons only. */
    private fun fitTop() {
        val w = width; if (w < (600 * dm.density)) return
        for (t in allLabels) t.visibility = VISIBLE
        qualTv.visibility = VISIBLE
        val spec = View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
        fun need(): Int { btnBox.measure(spec, spec); return btnBox.measuredWidth + dp(48) + dp(190) }
        if (need() > w) qualTv.visibility = GONE
        if (need() > w) for (t in allLabels) t.visibility = GONE
    }

    /** Bottom-row buttons: a little larger glyph so play / previous / next / volume read at the same size. */
    private fun big(b: ImageButton): ImageButton { b.scaleType = ImageView.ScaleType.FIT_CENTER; b.setPadding(dp(11), dp(11), dp(11), dp(11)); return b }
    private fun icon(res: Int, click: () -> Unit): ImageButton {
        val b = ImageButton(act)
        b.setImageResource(res)
        b.setBackgroundColor(Color.TRANSPARENT)
        b.scaleType = ImageView.ScaleType.CENTER_INSIDE
        b.setPadding(dp(10), dp(10), dp(10), dp(10))
        b.setOnClickListener { click(); poke() }
        return b
    }

    /** Text button with a small icon, like "[ ] Video  Auto". [extra] is an optional dim value shown after the label. */
    private fun textBtn(res: Int, label: String, extra: TextView?, click: () -> Unit): View {
        val l = LinearLayout(act); l.gravity = Gravity.CENTER_VERTICAL
        l.setPadding(dp(12), dp(8), dp(12), dp(8))
        val i = ImageView(act); i.setImageResource(res)
        l.addView(i, LinearLayout.LayoutParams(dp(20), dp(20)))
        val t = TextView(act); t.text = label; t.setTextColor(Color.WHITE); t.textSize = 14f * scale; t.typeface = Typeface.DEFAULT_BOLD
        t.setPadding(dp(8), 0, 0, 0)
        l.addView(t)
        allLabels.add(t); t.tag = label
        if (label != "Video") labels.add(t)
        if (extra != null) { extra.setTextColor(0xAAFFFFFF.toInt()); extra.textSize = 12f * scale; extra.setPadding(dp(8), 0, 0, 0); extra.maxLines = 1; extra.maxWidth = dp(120); extra.ellipsize = android.text.TextUtils.TruncateAt.END; l.addView(extra) }
        l.setOnClickListener { click(); poke() }
        return l
    }

    /** Replay-10 / forward-10: a circular arrow with "10" in the middle (forward = mirrored arrow). */
    private fun skipBtn(fwd: Boolean, click: () -> Unit): View {
        val f = FrameLayout(act)
        val i = ImageView(act); i.setImageResource(R.drawable.nc_replay)
        i.scaleType = ImageView.ScaleType.FIT_CENTER
        if (fwd) i.scaleX = -1f
        f.addView(i, LayoutParams(-1, -1))
        val t = TextView(act); t.text = "10"; t.setTextColor(Color.WHITE); t.textSize = 10f * scale; t.typeface = Typeface.DEFAULT_BOLD
        t.gravity = Gravity.CENTER
        f.addView(t, LayoutParams(-1, -1).also { it.topMargin = dp(3) })
        f.setPadding(dp(2), dp(2), dp(2), dp(2))
        f.setOnClickListener { click(); poke() }
        return f
    }

    // ---------- show / hide ----------
    fun open() {
        visibility = VISIBLE
        setLocked(false)
        setShown(true)
        loadInfo(); loadChapters()
        h.removeCallbacks(tick); h.post(tick)
    }

    fun close() {
        visibility = GONE
        h.removeCallbacks(tick); h.removeCallbacks(hide)
        ind.visibility = GONE; seekToast.visibility = GONE
    }

    /** A page panel (settings, episodes) is open: step aside so the page gets the touches. */
    fun suspend() { visibility = GONE; h.removeCallbacks(hide) }
    fun resumeFromMenu() { if (parent != null) { visibility = VISIBLE; setShown(true); loadInfo(); loadChapters() } }

    fun refreshInfo() = loadInfo()

    private fun loadInfo() {
        cb.info { t, s, q, muted, skip ->
            act.runOnUiThread {
                val short = q.removePrefix("Quality").trim(' ', ':').substringBefore('\u00b7').trim()
                if (titleTv.text.toString() != t || qualTv.text.toString() != short) { titleTv.text = t; subTv.text = s; qualTv.text = short; if (width > 0) post { fitTop() } }
                volBtn.setImageResource(if (muted) R.drawable.nc_mute else R.drawable.nc_vol)
                skipLabel = skip
                updateSmart()
            }
        }
    }

    private fun loadChapters() {
        cb.chapters { starts, names ->
            act.runOnUiThread {
                chapStarts = starts; chapNames = names
                chapBtn.visibility = if (starts.isNotEmpty()) VISIBLE else GONE
                updateSmart()
                val n = starts.size
                // markers on the seekbar (the first chapter starts at 0, no marker needed there)
                val marks = starts.filter { it > 0 }.toLongArray()
                bar.setAdGroupTimesMs(marks, BooleanArray(marks.size), marks.size)
                if (n == 0) chapTv.visibility = GONE
                refresh()
            }
        }
    }

    private fun chapterAt(ms: Long): String? {
        var r: String? = null
        for (i in chapStarts.indices) if (ms >= chapStarts[i] - 50) r = chapNames.getOrNull(i)
        return r
    }

    private fun setShown(on: Boolean) {
        shown = on
        val show = on && !locked
        topBar.visibility = if (show) VISIBLE else GONE
        mid.visibility = if (show) VISIBLE else GONE
        bottom.visibility = if (on) VISIBLE else GONE
        (bottom.getChildAt(0)).visibility = if (locked) GONE else VISIBLE
        for (i in 0 until btnRow.childCount) btnRow.getChildAt(i).visibility = if (locked && i != 2) GONE else VISIBLE
        if (locked) { val r = btnRow.getChildAt(2) as LinearLayout; for (i in 0 until r.childCount) r.getChildAt(i).visibility = if (r.getChildAt(i) === lockBtn) VISIBLE else GONE }
        else { val r = btnRow.getChildAt(2) as LinearLayout; for (i in 0 until r.childCount) r.getChildAt(i).visibility = VISIBLE }
        chapTv.visibility = if (show && chapStarts.isNotEmpty() && chapTv.text.isNotEmpty()) VISIBLE else GONE
        cb.ui(show)
        h.removeCallbacks(hide)
        if (on) h.postDelayed(hide, if (locked) 2500 else 3500)
    }

    private fun poke() { if (shown) setShown(true) }

    private fun setLocked(l: Boolean) {
        locked = l
        lockBtn.setImageResource(if (l) R.drawable.nc_lock else R.drawable.nc_unlock)
        lockBtn.setOnClickListener { setLocked(!locked) }
        updateSmart()
        setShown(true)
    }

    // ---------- actions ----------
    /** Play / pause straight on the player (the real source of truth), then tell the page. */
    private fun togglePlay() {
        val p = player() ?: return
        if (p.playbackState == Player.STATE_ENDED) { p.seekTo(0); p.playWhenReady = true }
        else p.playWhenReady = !p.playWhenReady
        val playing = p.playWhenReady
        cb.synced(!playing)
        val icon = if (playing) R.drawable.nc_pause else R.drawable.nc_play
        playBtn.setImageResource(icon); bigPlay.setImageResource(icon)
        titleBox.visibility = if (playing) VISIBLE else INVISIBLE
    }

    private fun seekBy(ms: Long) {
        val p = player() ?: return
        val d = if (p.duration == C.TIME_UNSET) Long.MAX_VALUE else p.duration
        p.seekTo((p.currentPosition + ms).coerceIn(0, d))
        flash(if (ms > 0) "+${ms / 1000}s" else "${ms / 1000}s")
    }

    private fun seekToMs(ms: Long) { player()?.seekTo(ms.coerceAtLeast(0)) }

    private fun flash(text: String) {
        seekToast.text = text; seekToast.visibility = VISIBLE
        h.removeCallbacks(hideToast); h.postDelayed(hideToast, 700)
    }
    private val hideToast = Runnable { seekToast.visibility = GONE }
    private val hideInd = Runnable { ind.visibility = GONE }

    private fun refresh() {
        val p = player() ?: return
        val icon = if (p.playWhenReady && p.playbackState != Player.STATE_ENDED) R.drawable.nc_pause else R.drawable.nc_play
        playBtn.setImageResource(icon); bigPlay.setImageResource(icon)
        titleBox.visibility = if (icon == R.drawable.nc_pause) VISIBLE else INVISIBLE
        if (scrubbing) return
        val d = if (p.duration == C.TIME_UNSET) 0L else p.duration
        bar.setDuration(d)
        bar.setPosition(p.currentPosition)
        bar.setBufferedPosition(p.bufferedPosition)
        timeTv.text = if (remaining && d > 0) fmt(d - p.currentPosition) else fmt(p.currentPosition)
        val ch = if (chapStarts.isEmpty()) null else chapterAt(p.currentPosition)
        if (ch != null) { if (chapTv.text.toString() != ch) chapTv.text = ch; if (shown && !locked) chapTv.visibility = VISIBLE } else chapTv.visibility = GONE
    }

    private fun fmt(ms: Long): String {
        val s = (ms / 1000).coerceAtLeast(0)
        val hh = s / 3600; val mm = (s % 3600) / 60; val ss = s % 60
        return if (hh > 0) String.format("%d:%02d:%02d", hh, mm, ss) else String.format("%d:%02d", mm, ss)
    }

    // ---------- gestures ----------
    private fun setupGestures(v: View) {
        val slop = ViewConfiguration.get(act).scaledTouchSlop
        val am = act.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        var downX = 0f; var downY = 0f
        var mode = 0 // 0 none, 1 seek, 2 brightness, 3 volume
        var startPos = 0L; var startBright = 0f; var startVol = 0f
        var lastTapT = 0L; var lastTapX = 0f
        var pendingTap: Runnable? = null
        var target = 0L

        v.setOnTouchListener { view, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = e.x; downY = e.y; mode = 0
                    startPos = player()?.currentPosition ?: 0
                    startBright = currentBrightness()
                    startVol = am.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    if (locked) return@setOnTouchListener true
                    val dx = e.x - downX; val dy = e.y - downY
                    if (mode == 0 && (abs(dx) > slop * 2 || abs(dy) > slop * 2)) {
                        mode = if (abs(dx) > abs(dy)) 1 else if (downX < view.width / 2f) 2 else 3
                        pendingTap?.let { h.removeCallbacks(it) }
                    }
                    when (mode) {
                        1 -> {
                            val p = player() ?: return@setOnTouchListener true
                            val d = if (p.duration == C.TIME_UNSET) 0L else p.duration
                            target = (startPos + (dx / view.width * 120_000f).toLong()).coerceIn(0, d)
                            val diff = (target - startPos) / 1000
                            flash(fmt(target) + "  (" + (if (diff >= 0) "+" else "") + diff + "s)")
                        }
                        2 -> {
                            val f = (startBright - dy / (view.height * 0.8f)).coerceIn(0.01f, 1f)
                            setBrightness(f); showInd(true, f)
                        }
                        3 -> {
                            val f = (startVol - dy / (view.height * 0.8f)).coerceIn(0f, 1f)
                            am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(f * am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)), 0)
                            showInd(false, f)
                        }
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (mode == 1) { seekToMs(target); h.removeCallbacks(hideToast); h.postDelayed(hideToast, 500) }
                    else if (mode == 0 && abs(e.x - downX) < slop * 2 && abs(e.y - downY) < slop * 2) {
                        val now = System.currentTimeMillis()
                        if (!locked && now - lastTapT < 350 && abs(e.x - lastTapX) < dp(80)) {
                            pendingTap?.let { h.removeCallbacks(it) }
                            if (e.x > view.width * 0.35f && e.x < view.width * 0.65f) togglePlay()
                            else seekBy(if (e.x < view.width / 2f) -10_000 else 10_000)
                            lastTapT = 0
                        } else {
                            lastTapT = now; lastTapX = e.x
                            val r = Runnable { setShown(!shown) }
                            pendingTap = r
                            h.postDelayed(r, 350)
                        }
                    }
                    mode = 0
                    true
                }
                else -> true
            }
        }
    }

    /** Indicator on the opposite side of the finger: brightness (left drag) → right edge, volume (right drag) → left edge. */
    private fun showInd(brightness: Boolean, f: Float) {
        indIcon.setImageResource(if (brightness) R.drawable.nc_bright else R.drawable.nc_vol)
        indTv.text = "${Math.round(f * 100)}%"
        val lp = ind.layoutParams as LayoutParams
        lp.gravity = Gravity.CENTER_VERTICAL or (if (brightness) Gravity.END else Gravity.START)
        lp.marginStart = dp(24); lp.marginEnd = dp(24)
        ind.layoutParams = lp
        val fl = indFill.layoutParams; fl.height = (dp(120) * f).toInt(); indFill.layoutParams = fl
        ind.visibility = VISIBLE
        h.removeCallbacks(hideInd); h.postDelayed(hideInd, 900)
    }

    private fun currentBrightness(): Float {
        val b = act.window.attributes.screenBrightness
        if (b >= 0) return b
        return try { Settings.System.getInt(act.contentResolver, Settings.System.SCREEN_BRIGHTNESS) / 255f } catch (e: Exception) { 0.5f }
    }

    private fun setBrightness(f: Float) {
        val lp = act.window.attributes
        lp.screenBrightness = f
        act.window.attributes = lp
    }
}
