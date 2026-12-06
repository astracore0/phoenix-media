package com.astracore.phoenixmedia.screens

import android.app.Activity
import android.view.View
import android.widget.FrameLayout

/** One native screen. Created only when first opened, dropped when closed, so unused screens cost nothing. */
interface NativeScreen {
    fun view(): View
    fun onClose() {}
}

/**
 * Holds the native screens. Add a screen by adding one line to [factories];
 * its code is not touched until the user opens it.
 */
class ScreenHost(
    private val act: Activity,
    private val container: FrameLayout,
    private val js: (code: String, done: (String) -> Unit) -> Unit
) {
    private val factories: Map<String, () -> NativeScreen> = mapOf(
        "general" to { SectionScreen(act, "general", "General", js) { close() } },
        "player" to { SectionScreen(act, "player", "Player", js) { close() } },
        "custom" to { SectionScreen(act, "custom", "Customize", js) { close() } }
    )
    private var current: NativeScreen? = null

    fun has(name: String) = factories.containsKey(name)
    fun isOpen() = current != null

    fun open(name: String): Boolean {
        val f = factories[name] ?: return false
        close()
        val s = f()
        current = s
        container.removeAllViews()
        container.addView(s.view(), FrameLayout.LayoutParams(-1, -1))
        container.visibility = View.VISIBLE
        container.post {
            container.translationX = container.width.toFloat()
            container.animate().translationX(0f).setDuration(260).setInterpolator(android.view.animation.DecelerateInterpolator(1.6f)).start()
        }
        return true
    }

    fun close() {
        if (current == null) return
        current?.onClose()
        current = null
        container.animate().translationX(container.width.toFloat()).setDuration(200)
            .setInterpolator(android.view.animation.AccelerateInterpolator(1.4f))
            .withEndAction { if (current == null) { container.removeAllViews(); container.visibility = View.GONE; container.translationX = 0f } }.start()
    }
}
