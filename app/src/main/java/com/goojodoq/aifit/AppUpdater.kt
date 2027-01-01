package com.goojodoq.aifit

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * In-app APK self-updater backed by GitHub Releases.
 * Uses FileProvider + persistent release keystore so updates install cleanly in-place
 * while preserving 100% of user data and paired watch settings.
 */
object AppUpdater {

    private const val REPO_API_LATEST =
        "https://api.github.com/repos/nguyentatnam200294/goojodoq-ai-fit-android/releases/latest"

    fun isNewerVersion(remote: String, local: String): Boolean {
        fun parts(v: String): List<Int> =
            v.trim().removePrefix("v").removePrefix("V")
                .split(".")
                .map { it.takeWhile { ch -> ch.isDigit() }.toIntOrNull() ?: 0 }

        val r = parts(remote)
        val l = parts(local)
        val maxLen = maxOf(r.size, l.size)
        for (i in 0 until maxLen) {
            val rv = r.getOrElse(i) { 0 }
            val lv = l.getOrElse(i) { 0 }
            if (rv != lv) return rv > lv
        }
        return false
    }

    fun checkForUpdate(
        context: Context,
        currentVersion: String,
        onResult: (String) -> Unit
    ) {
        Thread {
            val out = JSONObject().apply {
                put("hasUpdate", false)
                put("currentVersion", currentVersion)
            }
            try {
                val conn = (URL(REPO_API_LATEST).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "GOOJODOQ-AI-Fit-Updater")
                }
                val code = conn.responseCode
                if (code == 200) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    val tag = json.optString("tag_name", "").trim()
                    val notes = json.optString("body", "").trim().take(220)
                    val assets = json.optJSONArray("assets")
                    var apkUrl = ""
                    if (assets != null) {
                        for (i in 0 until assets.length()) {
                            val asset = assets.optJSONObject(i) ?: continue
                            val name = asset.optString("name", "")
                            if (name.endsWith(".apk", ignoreCase = true)) {
                                apkUrl = asset.optString("browser_download_url", "")
                                break
                            }
                        }
                    }
                    val latestClean = tag.removePrefix("v").removePrefix("V")
                    val newer = latestClean.isNotEmpty() && apkUrl.isNotEmpty() && isNewerVersion(latestClean, currentVersion)
                    out.put("hasUpdate", newer)
                    out.put("latestVersion", latestClean)
                    out.put("notes", notes)
                    out.put("downloadUrl", apkUrl)
                } else {
                    out.put("error", "HTTP $code")
                }
                conn.disconnect()
            } catch (e: Exception) {
                out.put("error", e.message ?: "network_error")
            }
            onResult(out.toString())
        }.start()
    }

    fun downloadAndInstall(
        activity: Activity,
        downloadUrl: String,
        onProgress: (Int) -> Unit,
        onStatus: (String) -> Unit
    ) {
        if (downloadUrl.isBlank()) {
            onStatus("Không tìm thấy đường dẫn tải APK.")
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            onStatus("Hãy bật 'Cho phép cài từ nguồn này' cho GOOJODOQ AI Fit rồi bấm Cập nhật lại!")
            activity.runOnUiThread {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")
                )
                activity.startActivity(intent)
            }
            return
        }

        onStatus("Đang tải bản cập nhật APK...")
        Thread {
            try {
                val updateDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updateDir, "GOOJODOQ-AI-Fit-update.apk")
                if (apkFile.exists()) apkFile.delete()

                var url = downloadUrl
                var conn: HttpURLConnection? = null
                var redirects = 0
                while (redirects < 5) {
                    conn = (URL(url).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 12000
                        readTimeout = 30000
                        instanceFollowRedirects = true
                        setRequestProperty("User-Agent", "GOOJODOQ-AI-Fit-Updater")
                    }
                    val code = conn.responseCode
                    if (code in 300..399) {
                        val loc = conn.getHeaderField("Location")
                        conn.disconnect()
                        if (loc.isNullOrBlank()) throw IllegalStateException("Redirect rỗng")
                        url = loc
                        redirects++
                    } else if (code == 200) {
                        break
                    } else {
                        conn.disconnect()
                        throw IllegalStateException("HTTP $code khi tải APK")
                    }
                }

                val activeConn = conn ?: throw IllegalStateException("Không kết nối được máy chủ tải")
                val totalLen = activeConn.contentLengthLong
                BufferedInputStream(activeConn.inputStream).use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        var downloaded = 0L
                        var lastPct = -1
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            if (totalLen > 0) {
                                val pct = ((downloaded * 100L) / totalLen).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    onProgress(pct)
                                }
                            }
                        }
                        output.flush()
                    }
                }
                activeConn.disconnect()

                if (!apkFile.exists() || apkFile.length() < 100_000L) {
                    throw IllegalStateException("File APK tải về bị lỗi (${apkFile.length()} bytes)")
                }

                onProgress(100)
                onStatus("Tải xong! Đang mở trình cập nhật Android...")

                activity.runOnUiThread {
                    val apkUri = FileProvider.getUriForFile(
                        activity,
                        "${activity.packageName}.fileprovider",
                        apkFile
                    )
                    val installIntent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(apkUri, "application/vnd.android.package-archive")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    activity.startActivity(installIntent)
                }
            } catch (e: Exception) {
                onStatus("Lỗi cập nhật: ${e.message}")
            }
        }.start()
    }
}
