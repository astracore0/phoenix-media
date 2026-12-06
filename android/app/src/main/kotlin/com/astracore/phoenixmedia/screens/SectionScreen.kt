package com.astracore.phoenixmedia.screens

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.CompoundButton
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject

/**
 * A settings page drawn with native views. The rows (title, hint, switch / choice and current value)
 * are read from the web settings page for [sec]; changing one sets the same control, so every
 * existing setting keeps working and nothing is duplicated.
 */
class SectionScreen(
    private val act: Activity,
    private val sec: String,
    private val title: String,
    private val js: (String, (String) -> Unit) -> Unit,
    private val onBack: () -> Unit
) : NativeScreen {

    private val orange = Color.parseColor("#E5383B")
    private val bg = Color.parseColor("#0a0a0c")
    private val card = Color.parseColor("#141417")
    private val dm = act.resources.displayMetrics
    private fun dp(v: Int) = (v * dm.density).toInt()

    private val root = LinearLayout(act)
    private val list = LinearLayout(act)

    init {
        root.orientation = LinearLayout.VERTICAL
        root.setBackgroundColor(bg)
        val bar = LinearLayout(act)
        bar.gravity = Gravity.CENTER_VERTICAL
        bar.setPadding(dp(8), dp(12), dp(16), dp(12))
        val back = TextView(act)
        back.text = "‹"; back.textSize = 30f; back.setTextColor(Color.WHITE); back.gravity = Gravity.CENTER
        back.setOnClickListener { onBack() }
        bar.addView(back, LinearLayout.LayoutParams(dp(44), dp(44)))
        val t = TextView(act)
        t.text = title; t.textSize = 20f; t.setTextColor(Color.WHITE); t.typeface = android.graphics.Typeface.DEFAULT_BOLD
        bar.addView(t, LinearLayout.LayoutParams(0, -2, 1f))
        root.addView(bar, LinearLayout.LayoutParams(-1, -2))
        val sv = ScrollView(act)
        list.orientation = LinearLayout.VERTICAL
        list.setPadding(dp(16), dp(4), dp(16), dp(24))
        sv.addView(list, -1, -2)
        root.addView(sv, LinearLayout.LayoutParams(-1, 0, 1f))
        load()
    }

    override fun view(): View = root

    private fun load() {
        js("JSON.stringify(window.astraNc&&astraNc.section?astraNc.section('$sec'):[])") { r ->
            val arr = try {
                // evaluateJavascript hands back a JSON string literal of the JSON text
                JSONArray(org.json.JSONTokener(r).nextValue().toString())
            } catch (e: Exception) { JSONArray() }
            act.runOnUiThread { build(arr) }
        }
    }

    private fun build(rows: JSONArray) {
        list.removeAllViews()
        if (rows.length() == 0) { list.addView(text("Nothing here yet.", 14f, 0x99FFFFFF.toInt())); return }
        val box = LinearLayout(act)
        box.orientation = LinearLayout.VERTICAL
        box.background = GradientDrawable().also { it.cornerRadius = dp(16).toFloat(); it.setColor(card) }
        for (i in 0 until rows.length()) {
            val o = rows.getJSONObject(i)
            box.addView(row(o), LinearLayout.LayoutParams(-1, -2))
            if (i < rows.length() - 1) {
                val d = View(act); d.setBackgroundColor(0x14FFFFFF)
                box.addView(d, LinearLayout.LayoutParams(-1, 1).also { it.setMargins(dp(16), 0, 0, 0) })
            }
        }
        list.addView(box, LinearLayout.LayoutParams(-1, -2))
    }

    private fun text(s: String, size: Float, color: Int): TextView {
        val t = TextView(act); t.text = s; t.textSize = size; t.setTextColor(color); return t
    }

    private fun row(o: JSONObject): View {
        val id = o.getString("id")
        val type = o.getString("type")
        val r = LinearLayout(act)
        r.gravity = Gravity.CENTER_VERTICAL
        r.setPadding(dp(16), dp(14), dp(16), dp(14))
        val tx = LinearLayout(act); tx.orientation = LinearLayout.VERTICAL
        tx.addView(text(o.getString("title"), 16f, Color.WHITE))
        val desc = o.optString("desc")
        if (desc.isNotEmpty()) tx.addView(text(desc, 12f, 0x99FFFFFF.toInt()).also { it.setPadding(0, dp(2), 0, 0) })
        r.addView(tx, LinearLayout.LayoutParams(0, -2, 1f))

        if (type == "toggle") {
            val sw = Switch(act)
            sw.isChecked = o.optBoolean("value")
            sw.setOnCheckedChangeListener { _: CompoundButton, c: Boolean -> set(id, c.toString()) }
            r.addView(sw)
            r.setOnClickListener { sw.toggle() }
        } else {
            val opts = o.getJSONArray("options")
            val cur = TextView(act)
            cur.setTextColor(orange); cur.textSize = 14f
            cur.setPadding(dp(12), 0, 0, 0)
            fun label(v: String): String { for (k in 0 until opts.length()) { val p = opts.getJSONArray(k); if (p.getString(0) == v) return p.getString(1) }; return v }
            var value = o.optString("value")
            cur.text = label(value) + "  ›"
            r.addView(cur)
            r.setOnClickListener {
                // dropdown anchored under the row (not a dialog)
                val names = Array(opts.length()) { opts.getJSONArray(it).getString(1) }
                val pw = android.widget.ListPopupWindow(act)
                pw.anchorView = cur
                pw.width = dp(200)
                pw.isModal = true
                pw.setBackgroundDrawable(GradientDrawable().also { it.cornerRadius = dp(12).toFloat(); it.setColor(Color.parseColor("#1b2230")) })
                pw.setAdapter(object : android.widget.BaseAdapter() {
                    override fun getCount() = names.size
                    override fun getItem(i: Int) = names[i]
                    override fun getItemId(i: Int) = i.toLong()
                    override fun getView(i: Int, v: View?, p: android.view.ViewGroup?): View {
                        val t = TextView(act); t.text = names[i]; t.textSize = 15f
                        t.setPadding(dp(16), dp(12), dp(16), dp(12))
                        t.setTextColor(if (opts.getJSONArray(i).getString(0) == value) orange else Color.WHITE)
                        return t
                    }
                })
                pw.setOnItemClickListener { _, _, which, _ ->
                    value = opts.getJSONArray(which).getString(0)
                    cur.text = label(value) + "  ›"
                    set(id, value); pw.dismiss()
                }
                pw.show()
            }
        }
        return r
    }

    private fun set(id: String, v: String) {
        val q = org.json.JSONObject.quote(v)
        js("(window.astraNc&&astraNc.setPref)?astraNc.setPref('$id',$q):''") { }
    }
}
