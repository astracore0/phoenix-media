package com.astracore.phoenixmedia

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import java.net.HttpURLConnection
import java.net.URL

/** Checks the repo for a newer version about once a day (needs network) and shows a notification. Nothing is downloaded or installed. */
class UpdateJob : JobService() {
    @Volatile private var thread: Thread? = null

    override fun onStartJob(p: JobParameters): Boolean {
        thread = Thread {
            try { check(this) } catch (e: Exception) { }
            jobFinished(p, false)
        }.also { it.start() }
        return true
    }
    override fun onStopJob(p: JobParameters): Boolean = true

    companion object {
        private const val ID = 7421
        private const val URL_GRADLE = "https://raw.githubusercontent.com/astracore0/phoenix-media/main/android/app/build.gradle.kts"

        fun schedule(c: Context, on: Boolean) {
            try {
                val js = c.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
                if (!on) { js.cancel(ID); return }
                if (js.allPendingJobs.any { it.id == ID }) return
                js.schedule(JobInfo.Builder(ID, ComponentName(c, UpdateJob::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(24L * 60 * 60 * 1000)
                    .setPersisted(true).build())
            } catch (e: Exception) { }
        }

        private fun ver(s: String): List<Int> = Regex("\\d+").findAll(s).map { it.value.toInt() }.toList()
        private fun newer(a: String, b: String): Boolean {
            val x = ver(a); val y = ver(b)
            for (i in 0 until maxOf(x.size, y.size)) { val d = x.getOrElse(i) { 0 } - y.getOrElse(i) { 0 }; if (d != 0) return d > 0 }
            return false
        }

        fun check(c: Context) {
            val con = URL(URL_GRADLE).openConnection() as HttpURLConnection
            con.connectTimeout = 15000; con.readTimeout = 15000
            val body = try { con.inputStream.bufferedReader().readText() } finally { con.disconnect() }
            val remote = Regex("versionName\\s*=\\s*\"([^\"]+)\"").find(body)?.groupValues?.get(1) ?: return
            val local = c.packageManager.getPackageInfo(c.packageName, 0).versionName ?: return
            if (!newer(remote, local)) return
            val sp = c.getSharedPreferences("astra_upd", Context.MODE_PRIVATE)
            if (sp.getString("notified", "") == remote) return
            if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) return
            val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("astra_upd") == null)
                nm.createNotificationChannel(NotificationChannel("astra_upd", "App updates", NotificationManager.IMPORTANCE_DEFAULT))
            val pi = PendingIntent.getActivity(c, 90, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, "astra_upd") else @Suppress("DEPRECATION") Notification.Builder(c)
            nm.notify(9001, b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("Phoenix Media $remote is available").setContentText("Open the app to update.").setContentIntent(pi).setAutoCancel(true).build())
            sp.edit().putString("notified", remote).apply()
        }
    }
}
