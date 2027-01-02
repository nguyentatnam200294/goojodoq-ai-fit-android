package com.goojodoq.aifit

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.speech.RecognizerIntent
import android.text.TextUtils
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import org.json.JSONObject

class MainActivity : AppCompatActivity(), WatchStateBus.Listener {

    companion object {
        const val LIVE_UI_URL = "https://nguyentatnam200294.github.io/goojodoq-ai-fit-android/index.html"
        const val LOCAL_UI_URL = "file:///android_asset/www/index.html"
        const val LIVE_UI_HOST = "nguyentatnam200294.github.io"
    }

    private lateinit var webView: WebView
    private val mainHandler = Handler(Looper.getMainLooper())
    private var fellBackToLocal = false
    private var didAutoCheckUpdate = false
    private var pendingShortcutAction: String? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    @Volatile
    private var workoutKeyControlEnabled = false

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cb = fileChooserCallback
        fileChooserCallback = null
        if (cb == null) return@registerForActivityResult
        val uris: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK) {
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        } else {
            null
        }
        cb.onReceiveValue(uris)
    }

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

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        WatchStateBus.addLog(
            if (granted) "ok" else "warn",
            if (granted) "Đã cấp quyền Camera cho chụp ảnh từ xa!" else "Bạn chưa cấp quyền Camera."
        )
    }

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        WatchStateBus.addLog(
            if (granted) "ok" else "warn",
            if (granted) "Đã cấp quyền Vị trí GPS cho bản đồ đi bộ/chạy!" else "Bạn chưa cấp quyền Vị trí GPS."
        )
    }

    private val voiceInputLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val spoken = matches?.firstOrNull()?.trim().orEmpty()
            if (spoken.isNotEmpty()) {
                val quoted = JSONObject.quote(spoken)
                runOnUiThread {
                    if (::webView.isInitialized) {
                        webView.evaluateJavascript("if(window.onNativeVoiceResult){window.onNativeVoiceResult($quoted);}", null)
                    }
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            setBackgroundColor(0xFF05070A.toInt())
            overScrollMode = View.OVER_SCROLL_ALWAYS
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest?) {
                    if (request == null) return
                    val originStr = request.origin?.toString()?.lowercase() ?: ""
                    val allowedOrigin = originStr.startsWith("file://") || originStr.contains(LIVE_UI_HOST)
                    val wantsCamera = request.resources?.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) == true
                    runOnUiThread {
                        if (allowedOrigin && wantsCamera) {
                            request.grant(request.resources)
                        } else {
                            request.deny()
                        }
                    }
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent()
                            ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "image/*"
                            }
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        fileChooserCallback?.onReceiveValue(null)
                        fileChooserCallback = null
                        false
                    }
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme?.lowercase() ?: ""
                    val host = uri.host?.lowercase() ?: ""
                    if (scheme == "file" || (scheme == "https" && host == LIVE_UI_HOST)) {
                        return false
                    }
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    } catch (_: Exception) {
                        // ignore
                    }
                    return true
                }

                override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true && !fellBackToLocal && request.url.toString().startsWith("https://")) {
                        fellBackToLocal = true
                        view?.loadUrl(LOCAL_UI_URL)
                    }
                }

                override fun onReceivedHttpError(view: WebView?, request: WebResourceRequest?, errorResponse: WebResourceResponse?) {
                    super.onReceivedHttpError(view, request, errorResponse)
                    val code = errorResponse?.statusCode ?: 200
                    if (request?.isForMainFrame == true && code >= 400 && !fellBackToLocal && request.url.toString().startsWith("https://")) {
                        fellBackToLocal = true
                        view?.loadUrl(LOCAL_UI_URL)
                    }
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    refreshNotifAccessFlag()
                    onStateChanged(WatchStateBus.toJsonString())
                    if (!didAutoCheckUpdate) {
                        didAutoCheckUpdate = true
                        mainHandler.postDelayed({ triggerApkUpdateCheck() }, 3000L)
                    }
                    dispatchPendingShortcut()
                }
            }
            addJavascriptInterface(AndroidWatchBridge(), "AndroidWatch")
        }
        setContentView(webView)
        WatchStateBus.setListener(this)

        requestNeededPermissions()
        WatchBleService.dispatch(this, WatchBleService.ACTION_START)
        handleShortcutIntent(intent)
        webView.loadUrl(LIVE_UI_URL)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleShortcutIntent(intent)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (workoutKeyControlEnabled && ::webView.isInitialized) {
            if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
                webView.evaluateJavascript("if(window.onNativeVolumeKey){window.onNativeVolumeKey('up');}", null)
                return true
            }
            if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
                webView.evaluateJavascript("if(window.onNativeVolumeKey){window.onNativeVolumeKey('down');}", null)
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun handleShortcutIntent(inIntent: Intent?) {
        val action = inIntent?.getStringExtra("shortcut_action") ?: return
        if (action.isBlank()) return
        pendingShortcutAction = action
        if (action == "hr") {
            WatchBleService.dispatch(this, WatchBleService.ACTION_START_HR)
        }
        if (::webView.isInitialized) {
            mainHandler.postDelayed({ dispatchPendingShortcut() }, 250L)
        }
    }

    private fun dispatchPendingShortcut() {
        val act = pendingShortcutAction ?: return
        if (!::webView.isInitialized) return
        val quoted = JSONObject.quote(act)
        pendingShortcutAction = null
        runOnUiThread {
            webView.evaluateJavascript("if(window.onNativeShortcut){window.onNativeShortcut($quoted);}", null)
        }
    }

    override fun onResume() {
        super.onResume()
        refreshNotifAccessFlag()
        WatchStateBus.emitState()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        WatchStateBus.setListener(null)
        webView.destroy()
        super.onDestroy()
    }

    private fun getInstalledVersionName(): String {
        return try {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, 0).versionName ?: "2.2.0"
        } catch (_: Exception) {
            "2.2.0"
        }
    }

    private fun triggerApkUpdateCheck() {
        AppUpdater.checkForUpdate(this, getInstalledVersionName()) { json ->
            val quoted = JSONObject.quote(json)
            runOnUiThread {
                if (::webView.isInitialized) {
                    webView.evaluateJavascript("if(window.onNativeApkUpdate){window.onNativeApkUpdate($quoted);}", null)
                }
            }
        }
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

    override fun onCameraShutter() {
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("if(window.onNativeWatchShutter){window.onNativeWatchShutter();}", null)
            }
        }
    }

    override fun onCameraClosed() {
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("if(window.onNativeWatchCameraClosed){window.onNativeWatchCameraClosed();}", null)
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
        fun getAppVersionName(): String = getInstalledVersionName()

        @JavascriptInterface
        fun checkApkUpdate() {
            triggerApkUpdateCheck()
        }

        @JavascriptInterface
        fun installApkUpdate(downloadUrl: String) {
            AppUpdater.downloadAndInstall(
                activity = this@MainActivity,
                downloadUrl = downloadUrl,
                onProgress = { pct ->
                    runOnUiThread {
                        if (::webView.isInitialized) {
                            webView.evaluateJavascript("if(window.onNativeApkProgress){window.onNativeApkProgress($pct);}", null)
                        }
                    }
                },
                onStatus = { msg ->
                    val quoted = JSONObject.quote(msg)
                    runOnUiThread {
                        if (::webView.isInitialized) {
                            webView.evaluateJavascript("if(window.onNativeApkInstallStatus){window.onNativeApkInstallStatus($quoted);}", null)
                        }
                    }
                }
            )
        }

        @JavascriptInterface
        fun reloadLiveUi() {
            runOnUiThread {
                fellBackToLocal = false
                webView.clearCache(true)
                webView.loadUrl(LIVE_UI_URL + "?t=" + System.currentTimeMillis())
            }
        }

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

        @JavascriptInterface
        fun mediaControl(op: String) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_MEDIA_CONTROL) {
                putExtra(WatchBleService.EXTRA_OP, op)
            }
        }

        @JavascriptInterface
        fun pushMusicToWatch(title: String, artist: String, playing: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_MUSIC_INFO) {
                putExtra(WatchBleService.EXTRA_TITLE, title)
                putExtra(WatchBleService.EXTRA_ARTIST, artist)
                putExtra(WatchBleService.EXTRA_PLAYING, playing)
            }
        }

        @JavascriptInterface
        fun refreshActiveMusic(): Boolean {
            return WatchNotificationListener.syncCurrentMediaNow(this@MainActivity, forcePush = true)
        }

        @JavascriptInterface
        fun setMusicAutoPopup(enabled: Boolean) {
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_MUSIC_AUTO_POPUP, enabled)
                .apply()
            WatchStateBus.musicAutoPopup = enabled
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun setMapsNavEnabled(enabled: Boolean) {
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_MAPS_NAV, enabled)
                .apply()
            WatchStateBus.mapsNavEnabled = enabled
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun setMapsVibrateEnabled(enabled: Boolean) {
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_MAPS_VIBRATE, enabled)
                .apply()
            WatchStateBus.mapsVibrateEnabled = enabled
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun setHrAlertMax(bpm: Int) {
            val safe = bpm.coerceIn(130, 210)
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putInt(WatchBleService.KEY_HR_ALERT_MAX, safe)
                .apply()
            WatchStateBus.hrAlertMax = safe
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun queryPastHeartRate() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_QUERY_PAST_HR)
        }

        @JavascriptInterface
        fun syncWeather(city: String) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_WEATHER) {
                putExtra(WatchBleService.EXTRA_CITY, city)
            }
        }

        @JavascriptInterface
        fun stopFindPhone() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_STOP_FIND_PHONE)
        }

        @JavascriptInterface
        fun setWatchAlarm(id: Int, enabled: Boolean, hour: Int, minute: Int, label: String) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_ALARM) {
                putExtra(WatchBleService.EXTRA_ALARM_ID, id)
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
                putExtra(WatchBleService.EXTRA_HOUR, hour)
                putExtra(WatchBleService.EXTRA_MINUTE, minute)
                putExtra(WatchBleService.EXTRA_LABEL, label)
            }
        }

        @JavascriptInterface
        fun syncSleep() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_SLEEP)
        }

        @JavascriptInterface
        fun setWaterReminder(minutes: Int) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_WATER_INTERVAL) {
                putExtra(WatchBleService.EXTRA_MINUTES, minutes)
            }
        }

        @JavascriptInterface
        fun setAutoWalkEnabled(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_AUTO_WALK) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun startWalkSession() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_START_WALK)
        }

        @JavascriptInterface
        fun stopWalkSession() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_STOP_WALK)
        }

        @JavascriptInterface
        fun setDndSettings(enabled: Boolean, startHour: Int, endHour: Int) {
            val s = startHour.coerceIn(0, 23)
            val e = endHour.coerceIn(0, 23)
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_DND_ENABLED, enabled)
                .putInt(WatchBleService.KEY_DND_START_HOUR, s)
                .putInt(WatchBleService.KEY_DND_END_HOUR, e)
                .apply()
            WatchStateBus.dndEnabled = enabled
            WatchStateBus.dndStartHour = s
            WatchStateBus.dndEndHour = e
            WatchStateBus.emitState()
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_HW_DND) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
                putExtra(WatchBleService.EXTRA_START_HOUR, s)
                putExtra(WatchBleService.EXTRA_END_HOUR, e)
            }
        }

        @JavascriptInterface
        fun setNotifFilterMode(mode: String) {
            val clean = if (mode == "all") "all" else "smart"
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putString(WatchBleService.KEY_NOTIF_FILTER_MODE, clean)
                .apply()
            WatchStateBus.notifFilterMode = clean
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun setSedentaryEnabled(enabled: Boolean) {
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_SEDENTARY_ENABLED, enabled)
                .apply()
            WatchStateBus.sedentaryEnabled = enabled
            WatchStateBus.emitState()
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_HW_SEDENTARY) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun setDailySummaryEnabled(enabled: Boolean) {
            getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE).edit()
                .putBoolean(WatchBleService.KEY_DAILY_SUMMARY_ENABLED, enabled)
                .apply()
            WatchStateBus.dailySummaryEnabled = enabled
            WatchStateBus.emitState()
        }

        @JavascriptInterface
        fun setWatchCameraMode(open: Boolean) {
            WatchBleService.dispatch(
                this@MainActivity,
                if (open) WatchBleService.ACTION_OPEN_CAMERA else WatchBleService.ACTION_CLOSE_CAMERA
            )
        }

        @JavascriptInterface
        fun requestCameraPermission() {
            runOnUiThread {
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                }
            }
        }

        @JavascriptInterface
        fun syncUserInfoToWatch(heightCm: Int, weightKg: Int, age: Int, female: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_USER_INFO) {
                putExtra(WatchBleService.EXTRA_HEIGHT_CM, heightCm)
                putExtra(WatchBleService.EXTRA_WEIGHT_KG, weightKg)
                putExtra(WatchBleService.EXTRA_AGE, age)
                putExtra(WatchBleService.EXTRA_FEMALE, female)
            }
        }

        @JavascriptInterface
        fun setDominantHand(rightHand: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_DOMINANT_HAND) {
                putExtra(WatchBleService.EXTRA_RIGHT_HAND, rightHand)
            }
        }

        @JavascriptInterface
        fun setPowerSaving(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_POWER_SAVING) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun setAntiLostEnabled(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_ANTI_LOST) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun setGpsWalkEnabled(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_GPS_WALK) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun requestLocationPermission() {
            runOnUiThread {
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                    locationPermissionLauncher.launch(Manifest.permission.ACCESS_FINE_LOCATION)
                }
            }
        }

        @JavascriptInterface
        fun syncAllWatch() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_ALL)
        }

        @JavascriptInterface
        fun startVoiceInput() {
            runOnUiThread {
                try {
                    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
                        putExtra(RecognizerIntent.EXTRA_PROMPT, "Nói yêu cầu với HLV AI GOOJODOQ...")
                    }
                    voiceInputLauncher.launch(intent)
                } catch (_: Exception) {
                    WatchStateBus.addLog("warn", "Máy chưa hỗ trợ nhận diện giọng nói Google.")
                }
            }
        }

        @JavascriptInterface
        fun dialEmergency(phone: String) {
            runOnUiThread {
                val clean = phone.filter { it.isDigit() || it == '+' }.ifEmpty { "115" }
                try {
                    val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    WatchStateBus.addLog("warn", "Không mở được trình gọi điện cho số $clean")
                }
            }
        }

        @JavascriptInterface
        fun setQuickViewEnabled(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_QUICK_VIEW) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun setQuickViewNightOff(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_QUICK_VIEW_NIGHT_OFF) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun setTime24h(is24h: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_TIME_24H) {
                putExtra(WatchBleService.EXTRA_ENABLED, is24h)
            }
        }

        @JavascriptInterface
        fun setWatchFaceSlot(slot: Int) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_WATCH_FACE_SLOT) {
                putExtra(WatchBleService.EXTRA_SLOT, slot)
            }
        }

        @JavascriptInterface
        fun queryWatchSports() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_QUERY_WATCH_SPORTS)
        }

        @JavascriptInterface
        fun syncStress() {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SYNC_STRESS)
        }

        @JavascriptInterface
        fun setBreathingLight(enabled: Boolean) {
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SET_BREATHING_LIGHT) {
                putExtra(WatchBleService.EXTRA_ENABLED, enabled)
            }
        }

        @JavascriptInterface
        fun isBatteryOptimizationIgnored(): Boolean {
            return try {
                val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
                pm?.isIgnoringBatteryOptimizations(packageName) == true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun openBatteryOptimizationSettings() {
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    } catch (_: Exception) { /* ignore */ }
                }
            }
        }

        @JavascriptInterface
        fun shareText(title: String, text: String) {
            runOnUiThread {
                try {
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, title)
                        putExtra(Intent.EXTRA_TEXT, text)
                    }
                    startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (_: Exception) {
                    WatchStateBus.addLog("warn", "Không mở được bảng chia sẻ Android.")
                }
            }
        }

        @JavascriptInterface
        fun setWorkoutKeyControl(enabled: Boolean) {
            workoutKeyControlEnabled = enabled
        }

        @JavascriptInterface
        fun vibratePhone(ms: Int) {
            val dur = ms.coerceIn(10, 400).toLong()
            try {
                val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                }
                if (vib != null && vib.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && ms <= 16) {
                        vib.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK))
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val amp = if (ms <= 20) 55 else VibrationEffect.DEFAULT_AMPLITUDE
                        vib.vibrate(VibrationEffect.createOneShot(dur, amp))
                    } else {
                        @Suppress("DEPRECATION")
                        vib.vibrate(dur)
                    }
                }
            } catch (_: Exception) {
                // ignore haptic error
            }
        }

        @JavascriptInterface
        fun setKeepScreenOn(enable: Boolean) {
            runOnUiThread {
                if (enable) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun openGoogleMapsNav(destination: String) {
            runOnUiThread {
                val dest = destination.trim().ifEmpty { "Phòng gym gần đây" }
                try {
                    val navUri = Uri.parse("google.navigation:q=" + Uri.encode(dest))
                    val intent = Intent(Intent.ACTION_VIEW, navUri).apply {
                        setPackage("com.google.android.apps.maps")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    val webUri = Uri.parse("https://www.google.com/maps/dir/?api=1&destination=" + Uri.encode(dest))
                    startActivity(Intent(Intent.ACTION_VIEW, webUri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    })
                }
            }
        }

        @JavascriptInterface
        fun sendTestMapsTurn(direction: String) {
            val (instr, sub, vib) = when (direction.lowercase()) {
                "left" -> Triple("⬅ Rẽ trái 120m", "Nguyễn Chí Thanh • Còn 3 phút", 1)
                "arrive" -> Triple("🏁 Đã đến điểm đến", "GOOJODOQ AI Fit dẫn đường", 3)
                else -> Triple("➡ Rẽ phải 150m", "Đường Láng • Còn 4 phút", 2)
            }
            WatchStateBus.navActive = true
            WatchStateBus.navInstruction = instr
            WatchStateBus.navSubtext = sub
            WatchStateBus.navUpdatedAt = java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault()).format(java.util.Date())
            WatchStateBus.emitState()
            WatchBleService.dispatch(this@MainActivity, WatchBleService.ACTION_SEND_MAPS_NAV) {
                putExtra(WatchBleService.EXTRA_TITLE, "Maps")
                putExtra(WatchBleService.EXTRA_BODY, "$instr\n$sub")
                putExtra(WatchBleService.EXTRA_VIBRATE_COUNT, vib)
            }
        }

        @JavascriptInterface
        fun sendTestMapsDirection() {
            sendTestMapsTurn("right")
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            val trimmed = url.trim()
            if (!trimmed.startsWith("https://")) return
            runOnUiThread {
                try {
                    startActivity(
                        Intent(Intent.ACTION_VIEW, Uri.parse(trimmed)).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                    )
                } catch (_: Exception) {
                    // ignore if no browser handles url
                }
            }
        }
    }
}
