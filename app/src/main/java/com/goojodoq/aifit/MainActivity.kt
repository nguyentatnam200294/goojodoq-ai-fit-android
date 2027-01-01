package com.goojodoq.aifit

import android.Manifest
import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.TextUtils
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import org.json.JSONObject

class MainActivity : AppCompatActivity(), WatchStateBus.Listener {

    private lateinit var webView: WebView

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result.values.all { it }
        WatchStateBus.addLog(
            if (granted) "ok" else "warn",
            if (granted) "Đã cấp đầy đủ quyền Bluetooth & Thông báo!" else "Một số quyền chưa được cấp — có thể cấp lại trong Cài đặt."
        )
        if (granted) {
            WatchBleService.dispatch(this, WatchBleService.ACTION_START)
        }
        WatchStateBus.emitState()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            setBackgroundColor(0xFF0B1117.toInt())
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    refreshNotifAccessFlag()
                    onStateChanged(WatchStateBus.toJsonString())
                }
            }
            addJavascriptInterface(AndroidWatchBridge(), "AndroidWatch")
        }
        setContentView(webView)
        WatchStateBus.setListener(this)

        requestNeededPermissions()
        WatchBleService.dispatch(this, WatchBleService.ACTION_START)
        webView.loadUrl("file:///android_asset/www/index.html")
    }

    override fun onResume() {
        super.onResume()
        refreshNotifAccessFlag()
        WatchStateBus.emitState()
    }

    override fun onDestroy() {
        WatchStateBus.setListener(null)
        webView.destroy()
        super.onDestroy()
    }

    override fun onStateChanged(json: String) {
        val quoted = JSONObject.quote(json)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("if(window.onNativeWatchState){window.onNativeWatchState($quoted);}", null)
            }
        }
    }

    override fun onLog(level: String, message: String, time: String) {
        val payload = JSONObject().apply {
            put("level", level)
            put("message", message)
            put("time", time)
        }.toString()
        val quoted = JSONObject.quote(payload)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("if(window.onNativeWatchLog){window.onNativeWatchLog($quoted);}", null)
            }
        }
    }

    private fun refreshNotifAccessFlag() {
        WatchStateBus.notifAccessEnabled = checkNotificationListenerEnabled()
    }

    private fun checkNotificationListenerEnabled(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
        if (TextUtils.isEmpty(flat)) return false
        val names = flat.split(":")
        for (name in names) {
            val cn = ComponentName.unflattenFromString(name)
            if (cn != null && TextUtils.equals(packageName, cn.packageName)) return true
        }
        return false
    }

    private fun requestNeededPermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            needed += Manifest.permission.BLUETOOTH_SCAN
            needed += Manifest.permission.BLUETOOTH_CONNECT
        } else {
            needed += Manifest.permission.ACCESS_FINE_LOCATION
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed += Manifest.permission.POST_NOTIFICATIONS
        }
        val missing = needed.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }

    @Suppress("unused")
    inner class AndroidWatchBridge {
        @JavascriptInterface
        fun isNative(): Boolean = true

        @JavascriptInterface
        fun getStateJson(): String {
            refreshNotifAccessFlag()
            return WatchStateBus.toJsonString()
        }

        @JavascriptInterface
        fun requestPermissions() {
            runOnUiThread { requestNeededPermissions() }
        }

        @JavascriptInterface
        fun isNotificationAccessEnabled(): Boolean = checkNotificationListenerEnabled()

        @JavascriptInterface
        fun openNotificationAccessSettings() {
            runOnUiThread {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
        }

        @JavascriptInterface
        fun startScan(allDevices: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SCAN) {
                putExtra(WatchBleService.EXTRA_ALL_DEVICES, allDevices)
            }
        }

        @JavascriptInterface
        fun connectDevice(address: String) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_CONNECT) {
                putExtra(WatchBleService.EXTRA_ADDRESS, address)
            }
        }

        @JavascriptInterface
        fun disconnect() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_DISCONNECT)
        }

        @JavascriptInterface
        fun syncTime() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_TIME)
        }

        @JavascriptInterface
        fun findWatch() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_FIND_WATCH)
        }

        @JavascriptInterface
        fun startHeartRate() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_START_HR)
        }

        @JavascriptInterface
        fun stopHeartRate() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_STOP_HR)
        }

        @JavascriptInterface
        fun setDynamicHr(enable: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_DYNAMIC_HR) {
                putExtra(WatchBleService.EXTRA_ENABLED, enable)
            }
        }

        @JavascriptInterface
        fun startSpO2() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_START_SPO2)
        }

        @JavascriptInterface
        fun stopSpO2() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_STOP_SPO2)
        }

        @JavascriptInterface
        fun startBloodPressure() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_START_BP)
        }

        @JavascriptInterface
        fun readSteps() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_READ_STEPS)
        }

        @JavascriptInterface
        fun setAutoHrInterval(minutes: Int) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_AUTO_HR) {
                putExtra(WatchBleService.EXTRA_MINUTES, minutes)
            }
        }

        @JavascriptInterface
        fun setGoalSteps(steps: Int) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_GOAL_STEPS) {
                putExtra(WatchBleService.EXTRA_STEPS, steps)
            }
        }

        @JavascriptInterface
        fun sendNotification(title: String, body: String) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SEND_NOTIF) {
                putExtra(WatchBleService.EXTRA_TITLE, title)
                putExtra(WatchBleService.EXTRA_BODY, body)
                putExtra(WatchBleService.EXTRA_TYPE, MoyoungProtocol.NOTIFY_OTHER)
            }
        }

        @JavascriptInterface
        fun setForwardNotifications(enabled: Boolean) {
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_FORWARD_NOTIF, enabled)
                .apply()
            WatchStateBus.forwardNotifications = enabled
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun sendRawHex(hex: String) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SEND_RAW) {
                putExtra(WatchBleService.EXTRA_HEX, hex)
            }
        }
    }
}
