package com.goojodoq.aifit

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.ParcelUuid
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.KeyEvent
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.ArrayDeque
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * 24/7 Foreground BLE Service replacing Da Fit for GOOJODOQ FB058 (MoYoung V2 0xFEEA).
 */
class WatchBleService : Service() {

    companion object {
        const val CHANNEL_ID = "goojodoq_ble_channel"
        const val ALERT_CHANNEL_ID = "goojodoq_alerts_channel"
        const val NOTIF_ID = 1058
        const val PREFS_NAME = "goojodoq_native_prefs"
        const val KEY_MAC = "saved_mac"
        const val KEY_NAME = "saved_name"
        const val KEY_AUTO_HR = "auto_hr_min"
        const val KEY_HR_ALERT_MAX = "hr_alert_max"
        const val KEY_FORWARD_NOTIF = "forward_notif"
        const val KEY_MAPS_NAV = "maps_nav_enabled"
        const val KEY_MAPS_VIBRATE = "maps_vibrate_enabled"
        const val KEY_MUSIC_AUTO_POPUP = "music_auto_popup"
        const val KEY_GOAL_STEPS = "goal_steps"
        const val KEY_WEATHER_CITY = "weather_city"
        const val KEY_WATER_INTERVAL = "water_interval_min"
        const val KEY_ALARMS_JSON = "watch_alarms_json"
        const val KEY_AUTO_WALK_ENABLED = "auto_walk_enabled"
        const val KEY_WALK_HISTORY_JSON = "walk_history_json"
        const val KEY_DND_ENABLED = "dnd_enabled"
        const val KEY_DND_START_HOUR = "dnd_start_hour"
        const val KEY_DND_END_HOUR = "dnd_end_hour"
        const val KEY_NOTIF_FILTER_MODE = "notif_filter_mode"
        const val KEY_SEDENTARY_ENABLED = "sedentary_enabled"
        const val KEY_DAILY_SUMMARY_ENABLED = "daily_summary_enabled"
        const val KEY_LAST_SUMMARY_DATE = "last_summary_date"
        const val KEY_POWER_SAVING = "power_saving"
        const val KEY_RIGHT_HAND = "right_hand"
        const val KEY_ANTI_LOST = "anti_lost"
        const val KEY_GPS_WALK = "gps_walk"
        const val KEY_QUICK_VIEW = "quick_view"
        const val KEY_TIME_24H = "time_24h"
        const val KEY_WATCH_FACE_SLOT = "watch_face_slot"
        const val KEY_QUICK_VIEW_NIGHT_OFF = "quick_view_night_off"
        const val KEY_STEP_LENGTH_CM = "step_length_cm"
        const val KEY_BREATHING_LIGHT = "breathing_light"
        const val DEFAULT_MAC = "AF:57:10:EA:15:F3"

        const val ACTION_START = "com.goojodoq.aifit.START"
        const val ACTION_SCAN = "com.goojodoq.aifit.SCAN"
        const val ACTION_STOP_SCAN = "com.goojodoq.aifit.STOP_SCAN"
        const val ACTION_CONNECT = "com.goojodoq.aifit.CONNECT"
        const val ACTION_DISCONNECT = "com.goojodoq.aifit.DISCONNECT"
        const val ACTION_SYNC_TIME = "com.goojodoq.aifit.SYNC_TIME"
        const val ACTION_FIND_WATCH = "com.goojodoq.aifit.FIND_WATCH"
        const val ACTION_START_HR = "com.goojodoq.aifit.START_HR"
        const val ACTION_STOP_HR = "com.goojodoq.aifit.STOP_HR"
        const val ACTION_SET_DYNAMIC_HR = "com.goojodoq.aifit.SET_DYNAMIC_HR"
        const val ACTION_START_SPO2 = "com.goojodoq.aifit.START_SPO2"
        const val ACTION_STOP_SPO2 = "com.goojodoq.aifit.STOP_SPO2"
        const val ACTION_START_BP = "com.goojodoq.aifit.START_BP"
        const val ACTION_READ_STEPS = "com.goojodoq.aifit.READ_STEPS"
        const val ACTION_SET_AUTO_HR = "com.goojodoq.aifit.SET_AUTO_HR"
        const val ACTION_SET_GOAL_STEPS = "com.goojodoq.aifit.SET_GOAL_STEPS"
        const val ACTION_SEND_NOTIF = "com.goojodoq.aifit.SEND_NOTIF"
        const val ACTION_SEND_MAPS_NAV = "com.goojodoq.aifit.SEND_MAPS_NAV"
        const val ACTION_SYNC_MUSIC_INFO = "com.goojodoq.aifit.SYNC_MUSIC_INFO"
        const val ACTION_MEDIA_CONTROL = "com.goojodoq.aifit.MEDIA_CONTROL"
        const val ACTION_QUERY_PAST_HR = "com.goojodoq.aifit.QUERY_PAST_HR"
        const val ACTION_SYNC_WEATHER = "com.goojodoq.aifit.SYNC_WEATHER"
        const val ACTION_STOP_FIND_PHONE = "com.goojodoq.aifit.STOP_FIND_PHONE"
        const val ACTION_SET_ALARM = "com.goojodoq.aifit.SET_ALARM"
        const val ACTION_SYNC_SLEEP = "com.goojodoq.aifit.SYNC_SLEEP"
        const val ACTION_SET_WATER_INTERVAL = "com.goojodoq.aifit.SET_WATER_INTERVAL"
        const val ACTION_SET_AUTO_WALK = "com.goojodoq.aifit.SET_AUTO_WALK"
        const val ACTION_START_WALK = "com.goojodoq.aifit.START_WALK"
        const val ACTION_STOP_WALK = "com.goojodoq.aifit.STOP_WALK"
        const val ACTION_OPEN_CAMERA = "com.goojodoq.aifit.OPEN_CAMERA"
        const val ACTION_CLOSE_CAMERA = "com.goojodoq.aifit.CLOSE_CAMERA"
        const val ACTION_SET_USER_INFO = "com.goojodoq.aifit.SET_USER_INFO"
        const val ACTION_SET_DOMINANT_HAND = "com.goojodoq.aifit.SET_DOMINANT_HAND"
        const val ACTION_SET_POWER_SAVING = "com.goojodoq.aifit.SET_POWER_SAVING"
        const val ACTION_SET_ANTI_LOST = "com.goojodoq.aifit.SET_ANTI_LOST"
        const val ACTION_SET_GPS_WALK = "com.goojodoq.aifit.SET_GPS_WALK"
        const val ACTION_SET_QUICK_VIEW = "com.goojodoq.aifit.SET_QUICK_VIEW"
        const val ACTION_SET_QUICK_VIEW_NIGHT_OFF = "com.goojodoq.aifit.SET_QUICK_VIEW_NIGHT_OFF"
        const val ACTION_SET_TIME_24H = "com.goojodoq.aifit.SET_TIME_24H"
        const val ACTION_SET_WATCH_FACE_SLOT = "com.goojodoq.aifit.SET_WATCH_FACE_SLOT"
        const val ACTION_QUERY_WATCH_SPORTS = "com.goojodoq.aifit.QUERY_WATCH_SPORTS"
        const val ACTION_SYNC_STRESS = "com.goojodoq.aifit.SYNC_STRESS"
        const val ACTION_SET_BREATHING_LIGHT = "com.goojodoq.aifit.SET_BREATHING_LIGHT"
        const val ACTION_SYNC_HW_DND = "com.goojodoq.aifit.SYNC_HW_DND"
        const val ACTION_SYNC_HW_SEDENTARY = "com.goojodoq.aifit.SYNC_HW_SEDENTARY"
        const val ACTION_SYNC_ALL = "com.goojodoq.aifit.SYNC_ALL"
        const val ACTION_SEND_RAW = "com.goojodoq.aifit.SEND_RAW"

        const val EXTRA_ALL_DEVICES = "all_devices"
        const val EXTRA_ADDRESS = "address"
        const val EXTRA_ENABLED = "enabled"
        const val EXTRA_MINUTES = "minutes"
        const val EXTRA_STEPS = "steps"
        const val EXTRA_TITLE = "title"
        const val EXTRA_BODY = "body"
        const val EXTRA_ARTIST = "artist"
        const val EXTRA_PLAYING = "playing"
        const val EXTRA_OP = "op"
        const val EXTRA_TYPE = "type"
        const val EXTRA_VIBRATE_COUNT = "vibrate_count"
        const val EXTRA_CITY = "city"
        const val EXTRA_ALARM_ID = "alarm_id"
        const val EXTRA_HOUR = "hour"
        const val EXTRA_MINUTE = "minute"
        const val EXTRA_LABEL = "label"
        const val EXTRA_HEIGHT_CM = "height_cm"
        const val EXTRA_WEIGHT_KG = "weight_kg"
        const val EXTRA_AGE = "age"
        const val EXTRA_FEMALE = "female"
        const val EXTRA_RIGHT_HAND = "right_hand"
        const val EXTRA_SLOT = "slot"
        const val EXTRA_START_HOUR = "start_hour"
        const val EXTRA_END_HOUR = "end_hour"
        const val EXTRA_HEX = "hex"

        fun dispatch(context: Context, action: String, extras: (Intent.() -> Unit)? = null) {
            val intent = Intent(context, WatchBleService::class.java).setAction(action)
            if (extras != null) intent.extras()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }

    private sealed class GattOp {
        data class WriteChar(val char: BluetoothGattCharacteristic, val data: ByteArray, val label: String) : GattOp()
        data class ReadChar(val char: BluetoothGattCharacteristic, val label: String) : GattOp()
        data class EnableNotify(val char: BluetoothGattCharacteristic, val label: String) : GattOp()
    }

    private val handler = Handler(Looper.getMainLooper())
    private val opQueue = ArrayDeque<GattOp>()
    private val reassembler = MoyoungProtocol.PacketReassembler()

    private var bluetoothAdapter: BluetoothAdapter? = null
    private var gatt: BluetoothGatt? = null
    private var ctrlChar: BluetoothGattCharacteristic? = null
    private var notifyChar: BluetoothGattCharacteristic? = null
    private var stepsChar: BluetoothGattCharacteristic? = null
    private var batteryChar: BluetoothGattCharacteristic? = null
    private var stdHrChar: BluetoothGattCharacteristic? = null

    private var opInFlight = false
    private var negotiatedMtu = 23
    private var userDisconnected = false
    private var isScanning = false
    private var lastPopupMusicKey = ""
    private var lastPopupMusicAt = 0L
    private var findPhoneRingtone: Ringtone? = null
    private var lastWeatherSyncAt = 0L
    private var lastWaterReminderAt = 0L
    private var lastSedentarySteps = -1
    private var lastSedentaryMoveAt = 0L
    private var lastSedentaryNotifAt = 0L
    private var lastLowBatteryAlertAt = 0L
    private var lastAntiLostAlertAt = 0L
    private var walkLocationManager: LocationManager? = null
    private var lastWalkLoc: Location? = null
    private var walkGpsDistMeters = 0f
    private val walkRoutePoints = mutableListOf<Pair<Double, Double>>()
    private val pastHrAccumulator = mutableListOf<Int>()
    private var lastWidgetPushAt = 0L

    private fun refreshHomeWidget(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (!force && now - lastWidgetPushAt < 3000L) return
        lastWidgetPushAt = now
        WatchAppWidgetProvider.updateAll(this)
    }

    private val walkLocationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            if (!WatchStateBus.walkActive) return
            if (location.hasAccuracy() && location.accuracy > 50f) return
            val prev = lastWalkLoc
            if (prev != null) {
                val dist = prev.distanceTo(location)
                if (dist < 3f || dist > 250f) return
                walkGpsDistMeters += dist
            }
            lastWalkLoc = location
            if (walkRoutePoints.size < 150) {
                walkRoutePoints.add(location.latitude to location.longitude)
            }
            WatchStateBus.walkGpsDistanceM = walkGpsDistMeters.toInt()
            val durSec = ((System.currentTimeMillis() - walkStartAt) / 1000.0).coerceAtLeast(1.0)
            if (walkGpsDistMeters >= 50f && durSec > 10.0) {
                val secPerKm = (durSec / (walkGpsDistMeters / 1000.0)).toInt()
                val pm = secPerKm / 60
                val ps = secPerKm % 60
                if (pm in 2..30) {
                    WatchStateBus.walkPaceText = "$pm'${"%02d".format(ps)}\"/km"
                }
            }
            val arr = JSONArray()
            for ((lat, lon) in walkRoutePoints) {
                arr.put(JSONArray().put(lat).put(lon))
            }
            WatchStateBus.walkRouteJson = arr.toString()
            WatchStateBus.emitState()
        }
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) {}
    }

    // Auto-detect Walking / Running cadence detector & session state
    private var lastWalkEvalSteps = -1
    private var lastWalkEvalDist = 0
    private var lastWalkEvalCal = 0
    private var lastWalkEvalAt = 0L
    private var activeWalkStreak = 0
    private var idleWalkStreak = 0
    private var candStartAt = 0L
    private var candStartSteps = 0
    private var candStartDist = 0
    private var candStartCal = 0
    private var walkStartAt = 0L
    private var walkStartSteps = 0
    private var walkStartDist = 0
    private var walkStartCal = 0
    private var walkHrSum = 0
    private var walkHrCount = 0
    private var walkStartedDynamicHr = false
    private var lastAutoTelemetrySyncAt = 0L

    private val walkTickRunnable = object : Runnable {
        override fun run() {
            if (WatchStateBus.connected && (WatchStateBus.autoWalkEnabled || WatchStateBus.walkActive)) {
                stepsChar?.let { enqueueOp(GattOp.ReadChar(it, "walk_steps_poll")) }
                if (WatchStateBus.walkActive && walkStartAt > 0L) {
                    WatchStateBus.walkDurationSec = ((System.currentTimeMillis() - walkStartAt) / 1000L).toInt().coerceAtLeast(1)
                    WatchStateBus.emitState()
                }
            }
            handler.postDelayed(this, 30_000L)
        }
    }

    private val stopFindPhoneRunnable = Runnable { stopFindPhoneAlert(sendStopToWatch = false) }

    private val periodicPoll = object : Runnable {
        override fun run() {
            if (WatchStateBus.connected) {
                enqueueStepsAndBatteryRead()
                val now = System.currentTimeMillis()
                if (now - lastWeatherSyncAt >= 30 * 60_000L) {
                    syncWeatherToWatch(WatchStateBus.weatherCity)
                }
                if (now - lastAutoTelemetrySyncAt >= 20 * 60_000L) {
                    lastAutoTelemetrySyncAt = now
                    sendCommand(MoyoungProtocol.CMD_SYNC_SLEEP, ByteArray(0), "auto_sync_sleep")
                    handler.postDelayed({
                        if (WatchStateBus.connected) sendCommand(MoyoungProtocol.CMD_ADVANCED_QUERY, MoyoungProtocol.stressSyncPayload(0), "auto_sync_stress")
                    }, 700L)
                    handler.postDelayed({
                        if (WatchStateBus.connected) sendCommand(MoyoungProtocol.CMD_QUERY_MOVEMENT_HEART_RATE, ByteArray(0), "auto_sync_sports")
                    }, 1400L)
                    handler.postDelayed({
                        if (WatchStateBus.connected) {
                            pastHrAccumulator.clear()
                            sendCommand(MoyoungProtocol.CMD_QUERY_PAST_HR_1, MoyoungProtocol.pastHrQueryPayload(0), "auto_past_hr")
                        }
                    }, 2100L)
                }
                if (WatchStateBus.waterIntervalMin > 0) {
                    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
                    if (hour in 7..21) {
                        if (lastWaterReminderAt == 0L) {
                            lastWaterReminderAt = now
                        } else if (now - lastWaterReminderAt >= WatchStateBus.waterIntervalMin * 60_000L) {
                            lastWaterReminderAt = now
                            sendCommand(
                                MoyoungProtocol.CMD_SEND_MESSAGE,
                                MoyoungProtocol.notifyPayload("💧 Uống nước!", "Uống 1 ly 250ml để đốt mỡ & giữ sức tập nhé!", MoyoungProtocol.NOTIFY_OTHER),
                                "water_reminder"
                            )
                            WatchStateBus.addLog("ok", "Đã nhắc uống nước lên đồng hồ FB058.")
                        }
                    }
                }
                val calNow = Calendar.getInstance()
                val hourNow = calNow.get(Calendar.HOUR_OF_DAY)
                // Sedentary alert: 60 minutes without >= 15 steps (08:00–21:00)
                if (WatchStateBus.sedentaryEnabled && !WatchStateBus.walkActive && hourNow in 8..21) {
                    if (lastSedentaryMoveAt == 0L) {
                        lastSedentaryMoveAt = now
                        lastSedentarySteps = WatchStateBus.steps
                    } else if (now - lastSedentaryMoveAt >= 60 * 60_000L && now - lastSedentaryNotifAt >= 60 * 60_000L) {
                        lastSedentaryNotifAt = now
                        lastSedentaryMoveAt = now
                        sendCommand(
                            MoyoungProtocol.CMD_SEND_MESSAGE,
                            MoyoungProtocol.notifyPayload("🪑 Đứng dậy nào!", "Bạn đã ngồi 60 phút — vươn vai & đi lại 2 phút nhé!", MoyoungProtocol.NOTIFY_OTHER),
                            "sedentary_alert"
                        )
                        WatchStateBus.addLog("ok", "Đã nhắc chống ngồi lâu lên FB058.")
                    }
                }
                // Daily 21:30 watch summary notification
                if (WatchStateBus.dailySummaryEnabled && hourNow == 21 && calNow.get(Calendar.MINUTE) >= 30) {
                    val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
                    val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    if (prefs.getString(KEY_LAST_SUMMARY_DATE, "") != todayStr) {
                        prefs.edit().putString(KEY_LAST_SUMMARY_DATE, todayStr).apply()
                        val summary = "${WatchStateBus.steps} bước • ${WatchStateBus.distanceM}m • ~${WatchStateBus.calories} kcal • Tuyệt vời!"
                        sendCommand(
                            MoyoungProtocol.CMD_SEND_MESSAGE,
                            MoyoungProtocol.notifyPayload("🏆 Tổng kết hôm nay", summary, MoyoungProtocol.NOTIFY_OTHER),
                            "daily_summary"
                        )
                        WatchStateBus.addLog("ok", "Đã đẩy tổng kết cuối ngày lên FB058.")
                    }
                }
            }
            handler.postDelayed(this, 60_000L)
        }
    }

    private val stopScanRunnable = Runnable { stopBleScan() }
    private val reconnectRunnable = Runnable {
        if (!userDisconnected && !WatchStateBus.connected && !WatchStateBus.connecting) {
            val mac = getSavedMac()
            if (mac.isNotBlank()) connectByAddress(mac)
        }
    }

    override fun onCreate() {
        super.onCreate()
        val mgr = getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        bluetoothAdapter = mgr?.adapter
        loadPrefsToBus()
        createNotificationChannel()
        startForegroundSafely("Chưa kết nối đồng hồ")
        handler.postDelayed(periodicPoll, 60_000L)
        handler.postDelayed(walkTickRunnable, 30_000L)
    }

    override fun onDestroy() {
        stopFindPhoneAlert(sendStopToWatch = false)
        stopWalkGps()
        handler.removeCallbacksAndMessages(null)
        stopBleScan()
        closeGatt()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        loadPrefsToBus()
        when (intent?.action) {
            ACTION_START -> {
                updateForegroundNotification(
                    if (WatchStateBus.connected) "Đã kết nối ${WatchStateBus.deviceName}" else "Sẵn sàng kết nối FB058"
                )
            }
            ACTION_SCAN -> startBleScan(intent.getBooleanExtra(EXTRA_ALL_DEVICES, false))
            ACTION_STOP_SCAN -> stopBleScan()
            ACTION_CONNECT -> {
                val addr = intent.getStringExtra(EXTRA_ADDRESS)?.takeIf { it.isNotBlank() } ?: getSavedMac()
                userDisconnected = false
                connectByAddress(addr)
            }
            ACTION_DISCONNECT -> {
                userDisconnected = true
                handler.removeCallbacks(reconnectRunnable)
                closeGatt()
                WatchStateBus.addLog("info", "Đã ngắt kết nối BLE.")
            }
            ACTION_SYNC_TIME -> sendCommand(MoyoungProtocol.CMD_SYNC_TIME, MoyoungProtocol.timePayload(), "sync_time")
            ACTION_FIND_WATCH -> sendCommand(MoyoungProtocol.CMD_FIND_MY_WATCH, ByteArray(0), "find_watch")
            ACTION_START_HR -> {
                WatchStateBus.measuringHr = true
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_TRIGGER_MEASURE_HR, MoyoungProtocol.hrTriggerPayload(true), "hr_start")
                handler.postDelayed({
                    if (WatchStateBus.measuringHr) {
                        WatchStateBus.measuringHr = false
                        WatchStateBus.emitState()
                    }
                }, 40_000L)
            }
            ACTION_STOP_HR -> {
                WatchStateBus.measuringHr = false
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_TRIGGER_MEASURE_HR, MoyoungProtocol.hrTriggerPayload(false), "hr_stop")
            }
            ACTION_SET_DYNAMIC_HR -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, false)
                WatchStateBus.dynamicHrActive = en
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_START_STOP_DYNAMIC_HR, MoyoungProtocol.dynamicHrPayload(en), if (en) "dyn_hr_on" else "dyn_hr_off")
            }
            ACTION_START_SPO2 -> {
                WatchStateBus.measuringSpO2 = true
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_TRIGGER_MEASURE_SPO2, MoyoungProtocol.spo2TriggerPayload(true), "spo2_start")
                handler.postDelayed({
                    if (WatchStateBus.measuringSpO2) {
                        WatchStateBus.measuringSpO2 = false
                        WatchStateBus.emitState()
                    }
                }, 45_000L)
            }
            ACTION_STOP_SPO2 -> {
                WatchStateBus.measuringSpO2 = false
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_TRIGGER_MEASURE_SPO2, MoyoungProtocol.spo2TriggerPayload(false), "spo2_stop")
            }
            ACTION_START_BP -> {
                WatchStateBus.measuringBp = true
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_TRIGGER_MEASURE_BP, MoyoungProtocol.bpTriggerPayload(true), "bp_start")
                handler.postDelayed({
                    if (WatchStateBus.measuringBp) {
                        WatchStateBus.measuringBp = false
                        WatchStateBus.emitState()
                    }
                }, 50_000L)
            }
            ACTION_READ_STEPS -> {
                enqueueStepsAndBatteryRead()
                if (WatchStateBus.yesterdaySteps == 0 && WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_SYNC_PAST_SLEEP_AND_STEP, MoyoungProtocol.yesterdayStepsQueryPayload(), "yesterday_steps")
                }
            }
            ACTION_SET_AUTO_HR -> {
                val min = intent.getIntExtra(EXTRA_MINUTES, 10)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putInt(KEY_AUTO_HR, min).apply()
                WatchStateBus.autoHrInterval = min
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_TIMING_MEASURE_HR, MoyoungProtocol.autoHrPayload(min), "auto_hr_${min}m")
            }
            ACTION_SET_GOAL_STEPS -> {
                val steps = intent.getIntExtra(EXTRA_STEPS, 8000)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putInt(KEY_GOAL_STEPS, steps).apply()
                WatchStateBus.goalSteps = steps
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_GOAL_STEP, MoyoungProtocol.goalStepsPayload(steps), "goal_steps")
            }
            ACTION_SEND_NOTIF -> {
                val title = intent.getStringExtra(EXTRA_TITLE) ?: "GOOJODOQ AI Fit"
                val body = intent.getStringExtra(EXTRA_BODY) ?: ""
                val nType = intent.getIntExtra(EXTRA_TYPE, MoyoungProtocol.NOTIFY_OTHER)
                sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload(title, body, nType), "notify")
            }
            ACTION_SEND_MAPS_NAV -> {
                val title = intent.getStringExtra(EXTRA_TITLE) ?: "Maps"
                val body = intent.getStringExtra(EXTRA_BODY) ?: ""
                val vibCount = intent.getIntExtra(EXTRA_VIBRATE_COUNT, 1).coerceIn(1, 3)
                // Use NOTIFY_SMS so FB058 wakes screen and shows turn alert reliably
                sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload(title, body, MoyoungProtocol.NOTIFY_SMS), "maps_nav")
                if (WatchStateBus.mapsVibrateEnabled) {
                    triggerMapsVibrationBurst(vibCount)
                    WatchStateBus.addLog("ok", "Maps rung $vibCount nhịp: ${body.replace("\n", " • ").take(60)}")
                }
            }
            ACTION_SYNC_MUSIC_INFO -> {
                val title = intent.getStringExtra(EXTRA_TITLE) ?: ""
                val artist = intent.getStringExtra(EXTRA_ARTIST) ?: ""
                val playing = intent.getBooleanExtra(EXTRA_PLAYING, true)
                WatchStateBus.musicTitle = title
                WatchStateBus.musicArtist = artist
                WatchStateBus.musicPlaying = playing
                WatchStateBus.emitState()
                // Verified MoYoung V2 wire order (artist first, then title) with gentle spacing
                sendCommand(MoyoungProtocol.CMD_SET_MUSIC_STATE, MoyoungProtocol.musicStatePayload(playing), "music_state_pre")
                val safeArtist = artist.ifBlank { " " }
                handler.postDelayed({
                    sendCommand(MoyoungProtocol.CMD_SET_MUSIC_INFO, MoyoungProtocol.musicInfoPayload(safeArtist, true), "music_artist")
                }, 80L)
                if (title.isNotBlank()) {
                    handler.postDelayed({
                        sendCommand(MoyoungProtocol.CMD_SET_MUSIC_INFO, MoyoungProtocol.musicInfoPayload(title, false), "music_title")
                    }, 160L)
                }
                handler.postDelayed({
                    sendCommand(MoyoungProtocol.CMD_SET_MUSIC_STATE, MoyoungProtocol.musicStatePayload(playing), "music_state_post")
                }, 240L)
                handler.postDelayed({
                    sendCurrentVolumeToWatch()
                }, 320L)
                if (WatchStateBus.musicAutoPopup && playing && title.isNotBlank()) {
                    val key = "$title|$artist"
                    val now = System.currentTimeMillis()
                    if (key != lastPopupMusicKey && now - lastPopupMusicAt >= 2500L) {
                        lastPopupMusicKey = key
                        lastPopupMusicAt = now
                        val body = artist.ifBlank { "Đang phát nhạc" }
                        handler.postDelayed({
                            sendCommand(
                                MoyoungProtocol.CMD_SEND_MESSAGE,
                                MoyoungProtocol.notifyPayload("🎵 $title", body, MoyoungProtocol.NOTIFY_OTHER),
                                "music_auto_popup"
                            )
                        }, 400L)
                    }
                }
            }
            ACTION_MEDIA_CONTROL -> {
                val opStr = intent.getStringExtra(EXTRA_OP) ?: "play_pause"
                val opCode = when (opStr) {
                    "next" -> MoyoungProtocol.OP_NEXT
                    "prev" -> MoyoungProtocol.OP_PREV
                    "vol_up" -> MoyoungProtocol.OP_VOL_UP
                    "vol_down" -> MoyoungProtocol.OP_VOL_DOWN
                    "play" -> MoyoungProtocol.OP_PLAY
                    "pause" -> MoyoungProtocol.OP_PAUSE
                    else -> MoyoungProtocol.OP_PLAY_PAUSE
                }
                handlePhoneMediaOperation(opCode)
            }
            ACTION_QUERY_PAST_HR -> {
                pastHrAccumulator.clear()
                sendCommand(MoyoungProtocol.CMD_QUERY_PAST_HR_1, MoyoungProtocol.pastHrQueryPayload(0), "query_past_hr_0")
                WatchStateBus.addLog("info", "Đã yêu cầu đồng bộ lịch sử nhịp tim 24h (5 phút/lần) từ FB058.")
            }
            ACTION_SYNC_WEATHER -> {
                val city = intent.getStringExtra(EXTRA_CITY)?.takeIf { it.isNotBlank() } ?: WatchStateBus.weatherCity
                syncWeatherToWatch(city)
            }
            ACTION_STOP_FIND_PHONE -> {
                stopFindPhoneAlert(sendStopToWatch = true)
            }
            ACTION_SET_ALARM -> {
                val slotId = intent.getIntExtra(EXTRA_ALARM_ID, 0).coerceIn(0, 2)
                val enabled = intent.getBooleanExtra(EXTRA_ENABLED, false)
                val hour = intent.getIntExtra(EXTRA_HOUR, 7).coerceIn(0, 23)
                val minute = intent.getIntExtra(EXTRA_MINUTE, 0).coerceIn(0, 59)
                val label = intent.getStringExtra(EXTRA_LABEL) ?: "Báo thức"
                updateAndPushAlarm(slotId, enabled, hour, minute, label)
            }
            ACTION_SYNC_SLEEP -> {
                sendCommand(MoyoungProtocol.CMD_SYNC_SLEEP, ByteArray(0), "sync_sleep")
                WatchStateBus.addLog("info", "Đang kéo dữ liệu giấc ngủ từ GOOJODOQ FB058...")
            }
            ACTION_SET_WATER_INTERVAL -> {
                val min = intent.getIntExtra(EXTRA_MINUTES, 0).coerceIn(0, 240)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putInt(KEY_WATER_INTERVAL, min).apply()
                WatchStateBus.waterIntervalMin = min
                lastWaterReminderAt = System.currentTimeMillis()
                WatchStateBus.emitState()
                WatchStateBus.addLog("ok", if (min > 0) "Đã bật nhắc uống nước mỗi $min phút (7h–21h)." else "Đã tắt nhắc uống nước.")
            }
            ACTION_SET_AUTO_WALK -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, true)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_AUTO_WALK_ENABLED, en).apply()
                WatchStateBus.autoWalkEnabled = en
                activeWalkStreak = 0
                WatchStateBus.emitState()
                WatchStateBus.addLog("ok", if (en) "Đã bật tự phát hiện đi bộ / chạy bộ." else "Đã tắt tự phát hiện đi bộ / chạy bộ.")
            }
            ACTION_START_WALK -> {
                if (!WatchStateBus.walkActive) {
                    beginWalkSession("walk", WatchStateBus.steps, WatchStateBus.distanceM, WatchStateBus.calories, System.currentTimeMillis(), manual = true)
                }
            }
            ACTION_STOP_WALK -> {
                finishWalkSession(manual = true)
            }
            ACTION_OPEN_CAMERA -> {
                sendCommand(MoyoungProtocol.CMD_SWITCH_CAMERA_VIEW, ByteArray(0), "open_camera")
                WatchStateBus.addLog("ok", "📸 Đã mở chế độ Chụp ảnh từ xa trên FB058!")
            }
            ACTION_CLOSE_CAMERA -> {
                sendCommand(MoyoungProtocol.CMD_RETURN_PRINCIPAL_SCREEN, ByteArray(0), "close_camera")
            }
            ACTION_SET_USER_INFO -> {
                val h = intent.getIntExtra(EXTRA_HEIGHT_CM, 170)
                val w = intent.getIntExtra(EXTRA_WEIGHT_KG, 68)
                val age = intent.getIntExtra(EXTRA_AGE, 25)
                val female = intent.getBooleanExtra(EXTRA_FEMALE, false)
                sendCommand(MoyoungProtocol.CMD_SET_USER_INFO, MoyoungProtocol.userInfoPayload(h, w, age, female), "set_user_info")
                val strideCm = (h * 0.415).toInt().coerceIn(40, 110)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putInt(KEY_STEP_LENGTH_CM, strideCm).apply()
                WatchStateBus.stepLengthCm = strideCm
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_STEP_LENGTH, MoyoungProtocol.stepLengthPayload(strideCm), "set_step_length")
                WatchStateBus.addLog("ok", "Đã ghi hồ sơ cơ thể (${h}cm, ${w}kg, ${age}t) & hiệu chuẩn bước ${strideCm}cm vào chip FB058!")
            }
            ACTION_SET_DOMINANT_HAND -> {
                val right = intent.getBooleanExtra(EXTRA_RIGHT_HAND, false)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_RIGHT_HAND, right).apply()
                WatchStateBus.rightHandMode = right
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_DOMINANT_HAND, MoyoungProtocol.dominantHandPayload(right), "dominant_hand")
                WatchStateBus.addLog("ok", "Đã đặt tay đeo đồng hồ: ${if (right) "Tay phải" else "Tay trái"}.")
            }
            ACTION_SET_POWER_SAVING -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, false)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_POWER_SAVING, en).apply()
                WatchStateBus.powerSavingEnabled = en
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_POWER_SAVING, MoyoungProtocol.powerSavingPayload(en), "power_saving")
                WatchStateBus.addLog("ok", if (en) "Đã bật Tiết kiệm pin phần cứng trên FB058." else "Đã tắt Tiết kiệm pin trên FB058.")
            }
            ACTION_SET_ANTI_LOST -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, false)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_ANTI_LOST, en).apply()
                WatchStateBus.antiLostEnabled = en
                WatchStateBus.emitState()
                WatchStateBus.addLog("ok", if (en) "Đã bật Cảnh báo chống quên máy (Anti-Lost)." else "Đã tắt Cảnh báo chống quên máy.")
            }
            ACTION_SET_GPS_WALK -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, false)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_GPS_WALK, en).apply()
                WatchStateBus.gpsWalkEnabled = en
                if (en && WatchStateBus.walkActive) {
                    startWalkGpsIfEnabled()
                } else if (!en) {
                    stopWalkGps()
                }
                WatchStateBus.emitState()
                WatchStateBus.addLog("ok", if (en) "Đã bật ghi bản đồ GPS & Pace khi đi bộ/chạy." else "Đã tắt ghi GPS.")
            }
            ACTION_SET_QUICK_VIEW -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, true)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_QUICK_VIEW, en).apply()
                WatchStateBus.quickViewEnabled = en
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_QUICK_VIEW, MoyoungProtocol.quickViewPayload(en), "quick_view")
                WatchStateBus.addLog("ok", if (en) "✋ Đã bật lắc cổ tay sáng màn trên FB058." else "✋ Đã tắt lắc cổ tay sáng màn trên FB058.")
            }
            ACTION_SET_QUICK_VIEW_NIGHT_OFF -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, true)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_QUICK_VIEW_NIGHT_OFF, en).apply()
                WatchStateBus.quickViewNightOff = en
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_QUICK_VIEW_TIME, MoyoungProtocol.quickViewTimePayload(en), "quick_view_time")
                WatchStateBus.addLog("ok", if (en) "🌙 Đã tắt lắc tay sáng màn ban đêm (22h–07h) trên FB058." else "🌙 Đã bật lắc tay sáng màn cả ngày (00h–24h).")
            }
            ACTION_SET_TIME_24H -> {
                val is24 = intent.getBooleanExtra(EXTRA_ENABLED, true)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_TIME_24H, is24).apply()
                WatchStateBus.time24h = is24
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_TIME_SYSTEM, MoyoungProtocol.timeSystemPayload(is24), "time_system")
                WatchStateBus.addLog("ok", if (is24) "🕒 Đã chuyển đồng hồ FB058 sang định dạng 24 giờ." else "🕒 Đã chuyển đồng hồ FB058 sang định dạng 12 giờ (AM/PM).")
            }
            ACTION_SET_WATCH_FACE_SLOT -> {
                val slot = intent.getIntExtra(EXTRA_SLOT, 1).coerceIn(1, 5)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putInt(KEY_WATCH_FACE_SLOT, slot).apply()
                WatchStateBus.watchFaceSlot = slot
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_DISPLAY_WATCH_FACE, MoyoungProtocol.watchFaceSlotPayload(slot), "watch_face_$slot")
                WatchStateBus.addLog("ok", "⌚ Đã chuyển mặt đồng hồ phần cứng sang Mặt số $slot.")
            }
            ACTION_QUERY_WATCH_SPORTS -> {
                if (!WatchStateBus.connected) {
                    WatchStateBus.addLog("warn", "Chưa kết nối FB058 — không kéo được lịch sử thể thao.")
                } else {
                    sendCommand(MoyoungProtocol.CMD_QUERY_MOVEMENT_HEART_RATE, ByteArray(0), "query_watch_sports")
                    WatchStateBus.addLog("info", "🏃 Đang yêu cầu lịch sử buổi thể thao trên FB058 (CMD 55)...")
                }
            }
            ACTION_SYNC_STRESS -> {
                if (!WatchStateBus.connected) {
                    WatchStateBus.addLog("warn", "Chưa kết nối FB058 — không đọc được Stress.")
                } else {
                    sendCommand(MoyoungProtocol.CMD_ADVANCED_QUERY, MoyoungProtocol.stressSyncPayload(0), "sync_stress")
                    WatchStateBus.addLog("info", "🧠 Đang yêu cầu dữ liệu Stress từ chip FB058...")
                }
            }
            ACTION_SET_BREATHING_LIGHT -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, true)
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(KEY_BREATHING_LIGHT, en).apply()
                WatchStateBus.breathingLightEnabled = en
                WatchStateBus.emitState()
                sendCommand(MoyoungProtocol.CMD_SET_BREATHING_LIGHT, MoyoungProtocol.breathingLightPayload(en), "breathing_light")
                WatchStateBus.addLog("ok", if (en) "✨ Đã bật đèn thở cảnh báo trên FB058." else "✨ Đã tắt đèn thở cảnh báo trên FB058.")
            }
            ACTION_SYNC_HW_DND -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, true)
                val s = intent.getIntExtra(EXTRA_START_HOUR, 23).coerceIn(0, 23)
                val e = intent.getIntExtra(EXTRA_END_HOUR, 6).coerceIn(0, 23)
                sendCommand(MoyoungProtocol.CMD_SET_DO_NOT_DISTURB_TIME, MoyoungProtocol.dndTimePayload(en, s, e), "hw_dnd")
                WatchStateBus.addLog("ok", if (en) "🌙 Đã ghi lịch DND phần cứng (${s}h–${e}h) vào FB058." else "🌙 Đã tắt DND phần cứng trên FB058.")
            }
            ACTION_SYNC_HW_SEDENTARY -> {
                val en = intent.getBooleanExtra(EXTRA_ENABLED, true)
                sendCommand(MoyoungProtocol.CMD_SET_SEDENTARY_REMINDER, MoyoungProtocol.sedentaryReminderPayload(en), "hw_sedentary")
                WatchStateBus.addLog("ok", if (en) "🪑 Đã bật nhắc chống ngồi lâu trên chip FB058." else "🪑 Đã tắt nhắc chống ngồi lâu trên chip FB058.")
            }
            ACTION_SYNC_ALL -> {
                if (!WatchStateBus.connected) {
                    WatchStateBus.addLog("warn", "Chưa kết nối FB058 — hãy kết nối BLE trước.")
                } else {
                    sendCommand(MoyoungProtocol.CMD_SYNC_TIME, MoyoungProtocol.timePayload(), "sync_all_time")
                    handler.postDelayed({ enqueueStepsAndBatteryRead() }, 120L)
                    handler.postDelayed({
                        sendCommand(MoyoungProtocol.CMD_SYNC_PAST_SLEEP_AND_STEP, MoyoungProtocol.yesterdayStepsQueryPayload(), "sync_all_yday")
                    }, 260L)
                    handler.postDelayed({
                        WatchNotificationListener.syncCurrentMediaNow(this@WatchBleService, forcePush = true)
                    }, 420L)
                    handler.postDelayed({
                        sendCommand(MoyoungProtocol.CMD_SYNC_SLEEP, ByteArray(0), "sync_all_sleep")
                    }, 700L)
                    handler.postDelayed({
                        syncWeatherToWatch(WatchStateBus.weatherCity)
                    }, 1000L)
                    handler.postDelayed({
                        pastHrAccumulator.clear()
                        sendCommand(MoyoungProtocol.CMD_QUERY_PAST_HR_1, MoyoungProtocol.pastHrQueryPayload(0), "sync_all_hr0")
                    }, 1400L)
                    handler.postDelayed({
                        sendCommand(MoyoungProtocol.CMD_SET_QUICK_VIEW, MoyoungProtocol.quickViewPayload(WatchStateBus.quickViewEnabled), "sync_all_qv")
                        sendCommand(MoyoungProtocol.CMD_SET_TIME_SYSTEM, MoyoungProtocol.timeSystemPayload(WatchStateBus.time24h), "sync_all_ts")
                        sendCommand(MoyoungProtocol.CMD_SET_DO_NOT_DISTURB_TIME, MoyoungProtocol.dndTimePayload(WatchStateBus.dndEnabled, WatchStateBus.dndStartHour, WatchStateBus.dndEndHour), "sync_all_dnd")
                        sendCommand(MoyoungProtocol.CMD_SET_SEDENTARY_REMINDER, MoyoungProtocol.sedentaryReminderPayload(WatchStateBus.sedentaryEnabled), "sync_all_sed")
                        sendCommand(MoyoungProtocol.CMD_SET_QUICK_VIEW_TIME, MoyoungProtocol.quickViewTimePayload(WatchStateBus.quickViewNightOff), "sync_all_qvt")
                        sendCommand(MoyoungProtocol.CMD_SET_STEP_LENGTH, MoyoungProtocol.stepLengthPayload(WatchStateBus.stepLengthCm), "sync_all_stride")
                        sendCommand(MoyoungProtocol.CMD_SET_METRIC_SYSTEM, MoyoungProtocol.metricSystemPayload(true), "sync_all_metric")
                        sendCommand(MoyoungProtocol.CMD_SET_BREATHING_LIGHT, MoyoungProtocol.breathingLightPayload(WatchStateBus.breathingLightEnabled), "sync_all_blight")
                    }, 1650L)
                    handler.postDelayed({
                        sendCommand(MoyoungProtocol.CMD_QUERY_MOVEMENT_HEART_RATE, ByteArray(0), "sync_all_sports")
                    }, 1850L)
                    handler.postDelayed({
                        sendCommand(MoyoungProtocol.CMD_ADVANCED_QUERY, MoyoungProtocol.stressSyncPayload(0), "sync_all_stress")
                    }, 2050L)
                    WatchStateBus.addLog("ok", "⚡ Đang đồng bộ toàn bộ dữ liệu với GOOJODOQ FB058!")
                }
            }
            ACTION_SEND_RAW -> {
                val hex = intent.getStringExtra(EXTRA_HEX) ?: ""
                val bytes = MoyoungProtocol.hexToBytes(hex)
                val c = ctrlChar
                if (bytes.isNotEmpty() && c != null) {
                    enqueueOp(GattOp.WriteChar(c, bytes, "raw_hex"))
                } else {
                    WatchStateBus.addLog("warn", "Hex không hợp lệ hoặc chưa kết nối kênh 0xFEE2.")
                }
            }
        }
        return START_STICKY
    }

    private fun loadPrefsToBus() {
        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        WatchStateBus.deviceAddress = prefs.getString(KEY_MAC, DEFAULT_MAC) ?: DEFAULT_MAC
        WatchStateBus.deviceName = prefs.getString(KEY_NAME, "GOOJODOQ FB058") ?: "GOOJODOQ FB058"
        WatchStateBus.autoHrInterval = prefs.getInt(KEY_AUTO_HR, 10)
        WatchStateBus.hrAlertMax = prefs.getInt(KEY_HR_ALERT_MAX, 170)
        WatchStateBus.forwardNotifications = prefs.getBoolean(KEY_FORWARD_NOTIF, true)
        WatchStateBus.mapsNavEnabled = prefs.getBoolean(KEY_MAPS_NAV, true)
        WatchStateBus.mapsVibrateEnabled = prefs.getBoolean(KEY_MAPS_VIBRATE, true)
        WatchStateBus.musicAutoPopup = prefs.getBoolean(KEY_MUSIC_AUTO_POPUP, true)
        WatchStateBus.weatherCity = prefs.getString(KEY_WEATHER_CITY, "Hà Nội") ?: "Hà Nội"
        WatchStateBus.goalSteps = prefs.getInt(KEY_GOAL_STEPS, 8000)
        WatchStateBus.waterIntervalMin = prefs.getInt(KEY_WATER_INTERVAL, 0)
        val savedAlarms = prefs.getString(KEY_ALARMS_JSON, null)
        if (!savedAlarms.isNullOrBlank()) {
            WatchStateBus.alarmsJson = savedAlarms
        }
        WatchStateBus.autoWalkEnabled = prefs.getBoolean(KEY_AUTO_WALK_ENABLED, true)
        WatchStateBus.walkHistoryJson = prefs.getString(KEY_WALK_HISTORY_JSON, "[]") ?: "[]"
        WatchStateBus.dndEnabled = prefs.getBoolean(KEY_DND_ENABLED, true)
        WatchStateBus.dndStartHour = prefs.getInt(KEY_DND_START_HOUR, 23)
        WatchStateBus.dndEndHour = prefs.getInt(KEY_DND_END_HOUR, 6)
        WatchStateBus.notifFilterMode = prefs.getString(KEY_NOTIF_FILTER_MODE, "smart") ?: "smart"
        WatchStateBus.sedentaryEnabled = prefs.getBoolean(KEY_SEDENTARY_ENABLED, true)
        WatchStateBus.dailySummaryEnabled = prefs.getBoolean(KEY_DAILY_SUMMARY_ENABLED, true)
        WatchStateBus.powerSavingEnabled = prefs.getBoolean(KEY_POWER_SAVING, false)
        WatchStateBus.rightHandMode = prefs.getBoolean(KEY_RIGHT_HAND, false)
        WatchStateBus.antiLostEnabled = prefs.getBoolean(KEY_ANTI_LOST, false)
        WatchStateBus.gpsWalkEnabled = prefs.getBoolean(KEY_GPS_WALK, false)
        WatchStateBus.quickViewEnabled = prefs.getBoolean(KEY_QUICK_VIEW, true)
        WatchStateBus.time24h = prefs.getBoolean(KEY_TIME_24H, true)
        WatchStateBus.watchFaceSlot = prefs.getInt(KEY_WATCH_FACE_SLOT, 1).coerceIn(1, 5)
        WatchStateBus.quickViewNightOff = prefs.getBoolean(KEY_QUICK_VIEW_NIGHT_OFF, true)
        WatchStateBus.stepLengthCm = prefs.getInt(KEY_STEP_LENGTH_CM, 70).coerceIn(40, 110)
        WatchStateBus.breathingLightEnabled = prefs.getBoolean(KEY_BREATHING_LIGHT, true)
    }

    private fun recordWalkHrSample(bpm: Int) {
        if (WatchStateBus.walkActive && bpm in 30..240) {
            walkHrSum += bpm
            walkHrCount++
            WatchStateBus.walkAvgHr = walkHrSum / walkHrCount
        }
    }

    private fun onStepsSnapshotForWalk(steps: Int, distM: Int, cal: Int) {
        val now = System.currentTimeMillis()
        if (WatchStateBus.walkActive) {
            if (steps < walkStartSteps) {
                finishWalkSession(manual = false)
                lastWalkEvalSteps = steps
                lastWalkEvalDist = distM
                lastWalkEvalCal = cal
                lastWalkEvalAt = now
                return
            }
            WatchStateBus.walkSteps = (steps - walkStartSteps).coerceAtLeast(0)
            WatchStateBus.walkDistanceM = (distM - walkStartDist).coerceAtLeast(0)
            WatchStateBus.walkCalories = (cal - walkStartCal).coerceAtLeast(0)
            if (walkStartAt > 0L) {
                WatchStateBus.walkDurationSec = ((now - walkStartAt) / 1000L).toInt().coerceAtLeast(1)
            }
        }

        if (lastWalkEvalAt > 0L && now - lastWalkEvalAt < 22_000L) return

        val prevSteps = lastWalkEvalSteps
        val prevDist = lastWalkEvalDist
        val prevCal = lastWalkEvalCal
        val prevAt = lastWalkEvalAt

        lastWalkEvalSteps = steps
        lastWalkEvalDist = distM
        lastWalkEvalCal = cal
        lastWalkEvalAt = now

        if (prevSteps < 0 || steps < prevSteps || prevAt <= 0L) return

        val elapsedSec = ((now - prevAt) / 1000.0).coerceAtLeast(1.0)
        val deltaSteps = steps - prevSteps
        val spm = ((deltaSteps * 60.0) / elapsedSec).toInt()

        if (!WatchStateBus.walkActive) {
            if (WatchStateBus.autoWalkEnabled && spm >= 45 && deltaSteps >= 18) {
                if (activeWalkStreak == 0) {
                    candStartAt = prevAt
                    candStartSteps = prevSteps
                    candStartDist = prevDist
                    candStartCal = prevCal
                }
                activeWalkStreak++
                if (activeWalkStreak >= 3) {
                    val detectedType = if (spm >= 135) "run" else "walk"
                    beginWalkSession(detectedType, candStartSteps, candStartDist, candStartCal, candStartAt, manual = false)
                    WatchStateBus.walkCadenceSpm = spm
                    WatchStateBus.walkSteps = (steps - candStartSteps).coerceAtLeast(0)
                    WatchStateBus.walkDistanceM = (distM - candStartDist).coerceAtLeast(0)
                    WatchStateBus.walkCalories = (cal - candStartCal).coerceAtLeast(0)
                }
            } else {
                activeWalkStreak = 0
            }
        } else {
            WatchStateBus.walkCadenceSpm = spm
            if (spm >= 140 && WatchStateBus.walkType != "run") {
                WatchStateBus.walkType = "run"
                WatchStateBus.addLog("ok", "Đã nâng trạng thái sang 🏃 Chạy bộ ($spm bước/phút)!")
            }
            if (deltaSteps < 8) {
                idleWalkStreak++
                if (idleWalkStreak >= 5) {
                    finishWalkSession(manual = false)
                }
            } else {
                idleWalkStreak = 0
            }
        }
    }

    private fun beginWalkSession(
        type: String,
        startSteps: Int,
        startDist: Int,
        startCal: Int,
        startAtMs: Long,
        manual: Boolean
    ) {
        walkStartSteps = startSteps
        walkStartDist = startDist
        walkStartCal = startCal
        walkStartAt = startAtMs
        walkHrSum = 0
        walkHrCount = 0
        idleWalkStreak = 0
        activeWalkStreak = 0

        WatchStateBus.walkActive = true
        WatchStateBus.walkType = type
        WatchStateBus.walkSteps = (WatchStateBus.steps - startSteps).coerceAtLeast(0)
        WatchStateBus.walkDistanceM = (WatchStateBus.distanceM - startDist).coerceAtLeast(0)
        WatchStateBus.walkCalories = (WatchStateBus.calories - startCal).coerceAtLeast(0)
        WatchStateBus.walkDurationSec = ((System.currentTimeMillis() - startAtMs) / 1000L).toInt().coerceAtLeast(1)
        WatchStateBus.walkAvgHr = if (WatchStateBus.heartRate > 0) WatchStateBus.heartRate else 0
        if (WatchStateBus.heartRate in 30..240) {
            walkHrSum = WatchStateBus.heartRate
            walkHrCount = 1
        }

        if (WatchStateBus.connected && !WatchStateBus.dynamicHrActive) {
            walkStartedDynamicHr = true
            WatchStateBus.dynamicHrActive = true
            sendCommand(MoyoungProtocol.CMD_START_STOP_DYNAMIC_HR, MoyoungProtocol.dynamicHrPayload(true), "walk_dyn_hr_on")
        } else {
            walkStartedDynamicHr = false
        }

        if (WatchStateBus.connected) {
            val title = if (type == "run") "🏃 Đang ghi chạy bộ!" else "🚶 Đang ghi đi bộ!"
            val body = if (manual) "Bắt đầu theo dõi nhịp tim & bước chân." else "Tự phát hiện vận động • Tự đo nhịp tim!"
            sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload(title, body, MoyoungProtocol.NOTIFY_OTHER), "walk_start_notif")
        }
        startWalkGpsIfEnabled()
        WatchStateBus.addLog("ok", if (manual) "Bắt đầu ghi buổi đi bộ." else "Tự phát hiện đang ${if (type == "run") "chạy bộ" else "đi bộ"} — tự bật đo nhịp tim!")
        WatchStateBus.emitState()
    }

    @SuppressLint("MissingPermission")
    private fun startWalkGpsIfEnabled() {
        if (!WatchStateBus.gpsWalkEnabled) return
        val fineOk = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fineOk) {
            WatchStateBus.addLog("warn", "Chưa có quyền Vị trí GPS để vẽ quãng đường.")
            return
        }
        stopWalkGps()
        lastWalkLoc = null
        walkGpsDistMeters = 0f
        walkRoutePoints.clear()
        WatchStateBus.walkGpsDistanceM = 0
        WatchStateBus.walkPaceText = ""
        WatchStateBus.walkRouteJson = "[]"
        try {
            val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return
            walkLocationManager = lm
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 4000L, 5f, walkLocationListener, Looper.getMainLooper())
            } else if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 5000L, 8f, walkLocationListener, Looper.getMainLooper())
            }
        } catch (_: Exception) {
            // ignore location errors
        }
    }

    private fun stopWalkGps() {
        try {
            walkLocationManager?.removeUpdates(walkLocationListener)
        } catch (_: Exception) {
            // ignore
        }
        walkLocationManager = null
    }

    private fun finishWalkSession(manual: Boolean) {
        if (!WatchStateBus.walkActive) return
        val steps = WatchStateBus.walkSteps
        val dist = WatchStateBus.walkDistanceM
        val cal = WatchStateBus.walkCalories
        val durMin = ((System.currentTimeMillis() - walkStartAt) / 60_000L).toInt().coerceAtLeast(1)
        val type = WatchStateBus.walkType
        val avgHr = WatchStateBus.walkAvgHr

        WatchStateBus.walkActive = false
        WatchStateBus.walkCadenceSpm = 0
        idleWalkStreak = 0
        activeWalkStreak = 0
        stopWalkGps()
        val gpsDistFinal = WatchStateBus.walkGpsDistanceM
        val paceFinal = WatchStateBus.walkPaceText

        if (walkStartedDynamicHr) {
            walkStartedDynamicHr = false
            WatchStateBus.dynamicHrActive = false
            if (WatchStateBus.connected) {
                sendCommand(MoyoungProtocol.CMD_START_STOP_DYNAMIC_HR, MoyoungProtocol.dynamicHrPayload(false), "walk_dyn_hr_off")
            }
        }

        if (steps >= 60 || manual) {
            try {
                val oldArr = JSONArray(WatchStateBus.walkHistoryJson)
                val newArr = JSONArray()
                val timeStr = SimpleDateFormat("HH:mm dd/MM", Locale.getDefault()).format(Date())
                newArr.put(JSONObject().apply {
                    put("id", "wk_" + System.currentTimeMillis())
                    put("type", type)
                    put("steps", steps)
                    put("distanceM", dist)
                    put("calories", cal)
                    put("durationMin", durMin)
                    put("avgHr", avgHr)
                    put("gpsDistanceM", gpsDistFinal)
                    put("pace", paceFinal)
                    put("time", timeStr)
                })
                for (i in 0 until oldArr.length().coerceAtMost(14)) {
                    newArr.put(oldArr.getJSONObject(i))
                }
                val updated = newArr.toString()
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putString(KEY_WALK_HISTORY_JSON, updated).apply()
                WatchStateBus.walkHistoryJson = updated
            } catch (_: Exception) {
                // ignore history errors
            }

            if (WatchStateBus.connected) {
                val title = if (type == "run") "🏃 Xong ${durMin}p chạy bộ!" else "🚶 Xong ${durMin}p đi bộ!"
                val hrPart = if (avgHr > 0) " • TB $avgHr BPM" else ""
                val body = "$steps bước • ${dist}m • ~$cal kcal$hrPart"
                sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload(title, body, MoyoungProtocol.NOTIFY_OTHER), "walk_done_notif")
            }
            WatchStateBus.addLog("ok", "Hoàn thành ${if (type == "run") "chạy bộ" else "đi bộ"}: ${durMin}p • $steps bước • ${dist}m • ~$cal kcal")
        }
        WatchStateBus.emitState()
    }

    private fun syncWeatherToWatch(city: String) {
        val cleanCity = city.trim().ifEmpty { "Hà Nội" }
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putString(KEY_WEATHER_CITY, cleanCity).apply()
        WatchStateBus.weatherCity = cleanCity
        WatchStateBus.emitState()

        WeatherSyncHelper.fetchWeatherAsync(cleanCity) { data, err ->
            handler.post {
                if (data == null) {
                    WatchStateBus.addLog("warn", "Lỗi tải thời tiết ($cleanCity): ${err ?: "không rõ"}")
                    return@post
                }
                WatchStateBus.weatherCity = data.city
                WatchStateBus.weatherTemp = data.tempC
                WatchStateBus.weatherCondition = data.condLabel
                WatchStateBus.weatherHigh = data.highC
                WatchStateBus.weatherLow = data.lowC
                WatchStateBus.weatherUpdatedAt = data.updatedAt
                lastWeatherSyncAt = System.currentTimeMillis()
                WatchStateBus.emitState()

                if (WatchStateBus.connected) {
                    sendCommand(
                        MoyoungProtocol.CMD_SET_WEATHER_TODAY,
                        MoyoungProtocol.weatherTodayPayload(data.tempC, data.condId, data.city),
                        "weather_today"
                    )
                    handler.postDelayed({
                        sendCommand(
                            MoyoungProtocol.CMD_SET_SUNRISE_SUNSET,
                            MoyoungProtocol.sunriseSunsetPayload(data.condId, data.tempC, data.sunriseH, data.sunriseM, data.sunsetH, data.sunsetM, data.city),
                            "weather_sun"
                        )
                    }, 90L)
                    handler.postDelayed({
                        sendCommand(
                            MoyoungProtocol.CMD_SET_WEATHER_LOCATION,
                            MoyoungProtocol.weatherLocationPayload(data.updatedAt, data.city),
                            "weather_loc"
                        )
                    }, 180L)
                    handler.postDelayed({
                        sendCommand(
                            MoyoungProtocol.CMD_SET_WEATHER_FUTURE,
                            MoyoungProtocol.weatherForecastPayload(data.condId, data.tempC, data.days),
                            "weather_future"
                        )
                    }, 270L)
                    WatchStateBus.addLog("ok", "Thời tiết ${data.city}: ${data.tempC}°C (${data.condLabel}) → đã đẩy lên FB058!")
                } else {
                    WatchStateBus.addLog("info", "Đã tải thời tiết ${data.city}: ${data.tempC}°C (chờ kết nối BLE để đẩy).")
                }
            }
        }
    }

    private fun updateAndPushAlarm(slotId: Int, enabled: Boolean, hour: Int, minute: Int, label: String) {
        try {
            val arr = JSONArray(WatchStateBus.alarmsJson)
            var found = false
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                if (obj.optInt("id", i) == slotId) {
                    obj.put("enabled", enabled)
                    obj.put("hour", hour)
                    obj.put("minute", minute)
                    if (label.isNotBlank()) obj.put("label", label)
                    found = true
                    break
                }
            }
            if (!found) {
                arr.put(JSONObject().apply {
                    put("id", slotId)
                    put("enabled", enabled)
                    put("hour", hour)
                    put("minute", minute)
                    put("label", label)
                })
            }
            val updated = arr.toString()
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putString(KEY_ALARMS_JSON, updated).apply()
            WatchStateBus.alarmsJson = updated
            WatchStateBus.emitState()
        } catch (_: Exception) {
            // ignore JSON update errors
        }

        if (WatchStateBus.connected) {
            sendCommand(
                MoyoungProtocol.CMD_SET_ALARM_CLOCK,
                MoyoungProtocol.alarmLegacyPayload(slotId, enabled, hour, minute, 127),
                "alarm_legacy_$slotId"
            )
            handler.postDelayed({
                sendCommand(
                    MoyoungProtocol.CMD_ADVANCED_QUERY,
                    MoyoungProtocol.alarmAdvancedPayload(slotId, enabled, hour, minute, 127),
                    "alarm_adv_$slotId"
                )
            }, 90L)
            val hhmm = "%02d:%02d".format(hour, minute)
            WatchStateBus.addLog("ok", "Đã ${if (enabled) "bật" else "tắt"} báo thức #$slotId lúc $hhmm trên FB058.")
        } else {
            WatchStateBus.addLog("info", "Đã lưu báo thức (sẽ đồng bộ khi kết nối BLE).")
        }
    }

    private fun startFindPhoneAlert() {
        handler.removeCallbacks(stopFindPhoneRunnable)
        WatchStateBus.findingPhone = true
        WatchStateBus.addLog("warn", "Đồng hồ FB058 đang tìm điện thoại!")
        WatchStateBus.emitState()
        try {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            findPhoneRingtone?.stop()
            val rt = RingtoneManager.getRingtone(this, uri)
            findPhoneRingtone = rt
            rt?.play()
        } catch (_: Exception) {
            // ignore ringtone issues
        }
        try {
            val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                val pattern = longArrayOf(0, 500, 300, 500, 300, 500)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(pattern, 0)
                }
            }
        } catch (_: Exception) {
            // ignore vibrator issues
        }
        handler.postDelayed(stopFindPhoneRunnable, 25_000L)
    }

    private fun stopFindPhoneAlert(sendStopToWatch: Boolean) {
        handler.removeCallbacks(stopFindPhoneRunnable)
        val wasFinding = WatchStateBus.findingPhone
        WatchStateBus.findingPhone = false
        try {
            findPhoneRingtone?.stop()
        } catch (_: Exception) { /* ignore */ }
        findPhoneRingtone = null
        try {
            val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            vibrator?.cancel()
        } catch (_: Exception) { /* ignore */ }
        if (sendStopToWatch && WatchStateBus.connected) {
            sendCommand(MoyoungProtocol.CMD_FIND_MY_PHONE, MoyoungProtocol.findPhoneStopPayload(), "find_phone_stop")
        }
        if (wasFinding) {
            WatchStateBus.addLog("ok", "Đã tắt chuông Tìm điện thoại.")
            WatchStateBus.emitState()
        }
    }

    private fun sendCurrentVolumeToWatch() {
        if (!WatchStateBus.connected) return
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        val maxVol = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        if (maxVol <= 0) return
        val vol = am.getStreamVolume(AudioManager.STREAM_MUSIC)
        val scaled = ((vol * 16f) / maxVol).toInt().coerceIn(0, 16)
        sendCommand(MoyoungProtocol.CMD_NOTIFY_PHONE_OP, MoyoungProtocol.musicVolumePayload(scaled), "music_vol")
    }

    private fun triggerMapsVibrationBurst(count: Int) {
        val pulses = count.coerceIn(1, 3)
        // Schedule distinct watch motor buzz bursts via CMD_FIND_MY_WATCH (97)
        val delays = longArrayOf(400L, 2100L, 3800L)
        for (i in 0 until pulses) {
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_FIND_MY_WATCH, ByteArray(0), "maps_buzz_${i + 1}")
                }
            }, delays[i])
        }
        // Mirror matching vibration on phone so user feels turn alert in pocket too
        try {
            val vibrator: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                val pattern = when (pulses) {
                    1 -> longArrayOf(0, 320)
                    2 -> longArrayOf(0, 260, 180, 260)
                    else -> longArrayOf(0, 240, 140, 240, 140, 320)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(pattern, -1)
                }
            }
        } catch (_: Exception) {
            // ignore vibrator issues
        }
    }

    private fun handlePhoneMediaOperation(op: Int) {
        WatchStateBus.addLog("info", "Nhận lệnh nhạc op=$op")
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        fun sendMediaKey(keyCode: Int) {
            if (am == null) return
            val now = SystemClock.uptimeMillis()
            am.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
            am.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, keyCode, 0))
        }
        val handledBySession = WatchNotificationListener.dispatchTransportControl(this, op)
        when (op) {
            MoyoungProtocol.OP_PLAY_PAUSE -> {
                if (!handledBySession) {
                    sendMediaKey(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
                    WatchStateBus.musicPlaying = !WatchStateBus.musicPlaying
                }
                WatchStateBus.addLog("ok", "Nhạc: Phát / Tạm dừng")
            }
            MoyoungProtocol.OP_PLAY -> {
                if (!handledBySession) {
                    sendMediaKey(KeyEvent.KEYCODE_MEDIA_PLAY)
                    WatchStateBus.musicPlaying = true
                }
                WatchStateBus.addLog("ok", "Nhạc: Tiếp tục phát")
            }
            MoyoungProtocol.OP_PAUSE -> {
                if (!handledBySession) {
                    sendMediaKey(KeyEvent.KEYCODE_MEDIA_PAUSE)
                    WatchStateBus.musicPlaying = false
                }
                WatchStateBus.addLog("ok", "Nhạc: Tạm dừng")
            }
            MoyoungProtocol.OP_NEXT -> {
                if (!handledBySession) {
                    sendMediaKey(KeyEvent.KEYCODE_MEDIA_NEXT)
                }
                WatchStateBus.addLog("ok", "Nhạc: Bài tiếp theo")
            }
            MoyoungProtocol.OP_PREV -> {
                if (!handledBySession) {
                    sendMediaKey(KeyEvent.KEYCODE_MEDIA_PREVIOUS)
                }
                WatchStateBus.addLog("ok", "Nhạc: Bài trước")
            }
            MoyoungProtocol.OP_VOL_UP -> {
                am?.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI)
                if (WatchStateBus.connected) sendCurrentVolumeToWatch()
                WatchStateBus.addLog("ok", "Nhạc: Tăng âm lượng")
            }
            MoyoungProtocol.OP_VOL_DOWN -> {
                am?.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI)
                if (WatchStateBus.connected) sendCurrentVolumeToWatch()
                WatchStateBus.addLog("ok", "Nhạc: Giảm âm lượng")
            }
            MoyoungProtocol.OP_DROP_CALL -> {
                try {
                    am?.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_MUTE, 0)
                } catch (_: Exception) { /* ignore DND policy */ }
                WatchStateBus.addLog("ok", "📞 Đồng hồ bấm tắt chuông cuộc gọi.")
            }
        }
        if (WatchStateBus.connected && (op == MoyoungProtocol.OP_PLAY_PAUSE || op == MoyoungProtocol.OP_PLAY || op == MoyoungProtocol.OP_PAUSE)) {
            sendCommand(MoyoungProtocol.CMD_SET_MUSIC_STATE, MoyoungProtocol.musicStatePayload(WatchStateBus.musicPlaying), "music_state_sync")
        }
        if (op == MoyoungProtocol.OP_NEXT || op == MoyoungProtocol.OP_PREV || op == MoyoungProtocol.OP_PLAY_PAUSE) {
            handler.postDelayed({
                WatchNotificationListener.syncCurrentMediaNow(this, forcePush = true)
            }, 600L)
        }
        WatchStateBus.emitState()
    }

    private fun getSavedMac(): String {
        return getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getString(KEY_MAC, DEFAULT_MAC) ?: DEFAULT_MAC
    }

    private fun saveDevice(address: String, name: String) {
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
            .putString(KEY_MAC, address)
            .putString(KEY_NAME, name)
            .apply()
        WatchStateBus.deviceAddress = address
        WatchStateBus.deviceName = name
    }

    private fun hasScanPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED
        } else {
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        }
    }

    private fun hasConnectPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Kết nối đồng hồ GOOJODOQ FB058",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Giữ kết nối Bluetooth 24/7 thay thế Da Fit"
                setShowBadge(false)
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(ch)
            val alertCh = NotificationChannel(
                ALERT_CHANNEL_ID,
                "Cảnh báo pin yếu & chống quên máy",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Cảnh báo khi pin FB058 dưới 15% hoặc mất kết nối đột ngột"
                enableVibration(true)
            }
            nm?.createNotificationChannel(alertCh)
        }
    }

    private fun postSystemAlert(id: Int, title: String, body: String) {
        val openIntent = Intent(this, MainActivity::class.java)
        val pi = PendingIntent.getActivity(
            this, id, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.notify(id, n)
    }

    private fun buildForegroundNotification(text: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val pi = PendingIntent.getActivity(
            this, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_watch)
            .setContentTitle("GOOJODOQ AI Fit")
            .setContentText(text)
            .setContentIntent(pi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()
    }

    private fun startForegroundSafely(text: String) {
        val n = buildForegroundNotification(text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE)
        } else {
            startForeground(NOTIF_ID, n)
        }
    }

    private fun updateForegroundNotification(text: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.notify(NOTIF_ID, buildForegroundNotification(text))
    }

    // ==================== BLE SCANNING ====================
    private val scanCallback = object : ScanCallback() {
        @SuppressLint("MissingPermission")
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val dev = result.device ?: return
            val name = try {
                if (hasConnectPermission()) (dev.name ?: result.scanRecord?.deviceName ?: "") else (result.scanRecord?.deviceName ?: "")
            } catch (_: SecurityException) {
                ""
            }
            val addr = dev.address ?: return
            WatchStateBus.upsertScanned(name, addr, result.rssi)
        }

        override fun onScanFailed(errorCode: Int) {
            isScanning = false
            WatchStateBus.scanning = false
            WatchStateBus.addLog("warn", "Lỗi quét BLE (mã $errorCode). Hãy bật Bluetooth & Vị trí.")
            WatchStateBus.emitState()
        }
    }

    @SuppressLint("MissingPermission")
    private fun startBleScan(allDevices: Boolean) {
        val adapter = bluetoothAdapter
        if (adapter == null || !adapter.isEnabled) {
            WatchStateBus.addLog("warn", "Bluetooth đang tắt. Hãy bật Bluetooth trước.")
            return
        }
        if (!hasScanPermission()) {
            WatchStateBus.addLog("warn", "Chưa có quyền quét Bluetooth. Hãy bấm Cấp quyền.")
            return
        }
        stopBleScan()
        WatchStateBus.clearScanned()
        val scanner = adapter.bluetoothLeScanner ?: run {
            WatchStateBus.addLog("warn", "Thiết bị không hỗ trợ BLE scanner.")
            return
        }
        val filters = if (allDevices) {
            emptyList()
        } else {
            listOf(
                ScanFilter.Builder()
                    .setServiceUuid(ParcelUuid(MoyoungProtocol.UUID_SERVICE_MOYOUNG))
                    .build()
            )
        }
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build()
        try {
            scanner.startScan(filters, settings, scanCallback)
            isScanning = true
            WatchStateBus.scanning = true
            WatchStateBus.addLog("info", if (allDevices) "Đang quét tất cả thiết bị BLE..." else "Đang quét đồng hồ MoYoung/Da Fit (0xFEEA)...")
            WatchStateBus.emitState()
            handler.removeCallbacks(stopScanRunnable)
            handler.postDelayed(stopScanRunnable, 10_000L)
        } catch (e: SecurityException) {
            WatchStateBus.addLog("warn", "Thiếu quyền quét BLE: ${e.message}")
        }
    }

    @SuppressLint("MissingPermission")
    private fun stopBleScan() {
        handler.removeCallbacks(stopScanRunnable)
        if (!isScanning) return
        try {
            if (hasScanPermission()) {
                bluetoothAdapter?.bluetoothLeScanner?.stopScan(scanCallback)
            }
        } catch (_: Exception) {
            // ignore
        }
        isScanning = false
        WatchStateBus.scanning = false
        WatchStateBus.emitState()
    }

    // ==================== BLE CONNECTION ====================
    @SuppressLint("MissingPermission")
    private fun connectByAddress(address: String) {
        val adapter = bluetoothAdapter
        if (adapter == null || !adapter.isEnabled) {
            WatchStateBus.addLog("warn", "Bluetooth đang tắt.")
            return
        }
        if (!hasConnectPermission()) {
            WatchStateBus.addLog("warn", "Chưa có quyền BLUETOOTH_CONNECT.")
            return
        }
        stopBleScan()
        closeGatt()

        val device: BluetoothDevice = try {
            adapter.getRemoteDevice(address)
        } catch (e: Exception) {
            WatchStateBus.addLog("warn", "Địa chỉ MAC không hợp lệ: $address")
            return
        }

        WatchStateBus.connecting = true
        WatchStateBus.deviceAddress = address
        val label = try { device.name ?: WatchStateBus.deviceName } catch (_: SecurityException) { WatchStateBus.deviceName }
        saveDevice(address, label)
        WatchStateBus.addLog("info", "Đang kết nối $label ($address)...")
        WatchStateBus.emitState()

        try {
            gatt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                device.connectGatt(this, false, gattCallback, BluetoothDevice.TRANSPORT_LE)
            } else {
                device.connectGatt(this, false, gattCallback)
            }
        } catch (e: SecurityException) {
            WatchStateBus.connecting = false
            WatchStateBus.addLog("warn", "Lỗi quyền khi kết nối: ${e.message}")
            WatchStateBus.emitState()
        }
    }

    @SuppressLint("MissingPermission")
    private fun closeGatt() {
        opQueue.clear()
        opInFlight = false
        reassembler.reset()
        ctrlChar = null
        notifyChar = null
        stepsChar = null
        batteryChar = null
        stdHrChar = null
        try {
            if (hasConnectPermission()) {
                gatt?.disconnect()
                gatt?.close()
            }
        } catch (_: Exception) {
            // ignore
        }
        gatt = null
        WatchStateBus.connected = false
        WatchStateBus.connecting = false
        WatchStateBus.hasMoyoungService = false
        WatchStateBus.rssiDbm = 0
        WatchStateBus.dynamicHrActive = false
        WatchStateBus.measuringHr = false
        WatchStateBus.measuringSpO2 = false
        WatchStateBus.measuringBp = false
        updateForegroundNotification("Chưa kết nối đồng hồ")
        WatchStateBus.emitState()
    }

    private val gattCallback = object : BluetoothGattCallback() {
        @SuppressLint("MissingPermission")
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                WatchStateBus.connected = true
                WatchStateBus.connecting = false
                WatchStateBus.addLog("ok", "Đã kết nối GATT: ${WatchStateBus.deviceName}!")
                updateForegroundNotification("Đã kết nối ${WatchStateBus.deviceName}")
                refreshHomeWidget(force = true)
                WatchStateBus.emitState()
                try {
                    if (hasConnectPermission()) {
                        g.requestMtu(247)
                    }
                } catch (_: Exception) {
                    try {
                        if (hasConnectPermission()) g.discoverServices()
                    } catch (_: Exception) { /* ignore */ }
                }
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                WatchStateBus.connected = false
                WatchStateBus.connecting = false
                WatchStateBus.hasMoyoungService = false
                WatchStateBus.rssiDbm = 0
                WatchStateBus.dynamicHrActive = false
                opQueue.clear()
                opInFlight = false
                WatchStateBus.addLog("warn", "Mất kết nối BLE (status=$status).")
                updateForegroundNotification("Đang chờ kết nối lại FB058...")
                refreshHomeWidget(force = true)
                WatchStateBus.emitState()
                if (!userDisconnected) {
                    if (WatchStateBus.antiLostEnabled && System.currentTimeMillis() - lastAntiLostAlertAt > 120_000L) {
                        lastAntiLostAlertAt = System.currentTimeMillis()
                        postSystemAlert(2002, "📡 Mất kết nối FB058!", "Đồng hồ vừa rời xa điện thoại — kiểm tra xem bạn có quên máy không nhé.")
                        try {
                            val vib: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
                            } else {
                                @Suppress("DEPRECATION")
                                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                            }
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                vib?.vibrate(VibrationEffect.createOneShot(450L, VibrationEffect.DEFAULT_AMPLITUDE))
                            } else {
                                @Suppress("DEPRECATION")
                                vib?.vibrate(450L)
                            }
                        } catch (_: Exception) { /* ignore */ }
                    }
                    handler.removeCallbacks(reconnectRunnable)
                    handler.postDelayed(reconnectRunnable, 4_000L)
                }
            }
        }

        @SuppressLint("MissingPermission")
        override fun onMtuChanged(g: BluetoothGatt, mtu: Int, status: Int) {
            negotiatedMtu = if (status == BluetoothGatt.GATT_SUCCESS) mtu else 23
            WatchStateBus.mtu = negotiatedMtu
            WatchStateBus.addLog("info", "MTU = $negotiatedMtu (status=$status)")
            WatchStateBus.emitState()
            try {
                if (hasConnectPermission()) g.discoverServices()
            } catch (_: SecurityException) { /* ignore */ }
        }

        override fun onReadRemoteRssi(gatt: BluetoothGatt, rssi: Int, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS && rssi < 0) {
                WatchStateBus.rssiDbm = rssi
                WatchStateBus.emitState()
            }
        }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            if (status != BluetoothGatt.GATT_SUCCESS) {
                WatchStateBus.addLog("warn", "Lỗi tìm dịch vụ GATT: $status")
                return
            }

            val moy = g.getService(MoyoungProtocol.UUID_SERVICE_MOYOUNG)
            if (moy != null) {
                WatchStateBus.hasMoyoungService = true
                ctrlChar = moy.getCharacteristic(MoyoungProtocol.UUID_CHAR_CTRL)
                notifyChar = moy.getCharacteristic(MoyoungProtocol.UUID_CHAR_NOTIFY)
                stepsChar = moy.getCharacteristic(MoyoungProtocol.UUID_CHAR_STEPS)
                WatchStateBus.addLog("ok", "Tìm thấy dịch vụ MoYoung 0xFEEA (ctrl=${ctrlChar != null}, notify=${notifyChar != null}, steps=${stepsChar != null})")
            } else {
                WatchStateBus.hasMoyoungService = false
                WatchStateBus.addLog("warn", "Không thấy dịch vụ 0xFEEA trên thiết bị này.")
            }

            batteryChar = g.getService(MoyoungProtocol.UUID_SERVICE_BATTERY)?.getCharacteristic(MoyoungProtocol.UUID_CHAR_BATTERY)
            stdHrChar = g.getService(MoyoungProtocol.UUID_SERVICE_HR)?.getCharacteristic(MoyoungProtocol.UUID_CHAR_HR)

            notifyChar?.let { enqueueOp(GattOp.EnableNotify(it, "notify_0xFEE3")) }
            stepsChar?.let { enqueueOp(GattOp.EnableNotify(it, "steps_0xFEE1")) }
            stdHrChar?.let { enqueueOp(GattOp.EnableNotify(it, "std_hr_0x2A37")) }

            // Initial sync on connect
            sendCommand(MoyoungProtocol.CMD_SYNC_TIME, MoyoungProtocol.timePayload(), "init_sync_time")
            val autoHr = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getInt(KEY_AUTO_HR, 10)
            sendCommand(MoyoungProtocol.CMD_SET_TIMING_MEASURE_HR, MoyoungProtocol.autoHrPayload(autoHr), "init_auto_hr")
            enqueueStepsAndBatteryRead()
            handler.postDelayed({
                WatchNotificationListener.syncCurrentMediaNow(this@WatchBleService, forcePush = true)
            }, 1200L)
            handler.postDelayed({
                syncWeatherToWatch(WatchStateBus.weatherCity)
            }, 2500L)
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_SYNC_SLEEP, ByteArray(0), "init_sync_sleep")
                }
            }, 3500L)
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_SYNC_PAST_SLEEP_AND_STEP, MoyoungProtocol.yesterdayStepsQueryPayload(), "init_yday_steps")
                }
            }, 4200L)
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_SET_QUICK_VIEW, MoyoungProtocol.quickViewPayload(WatchStateBus.quickViewEnabled), "init_qv")
                    sendCommand(MoyoungProtocol.CMD_SET_TIME_SYSTEM, MoyoungProtocol.timeSystemPayload(WatchStateBus.time24h), "init_ts")
                    sendCommand(MoyoungProtocol.CMD_SET_DO_NOT_DISTURB_TIME, MoyoungProtocol.dndTimePayload(WatchStateBus.dndEnabled, WatchStateBus.dndStartHour, WatchStateBus.dndEndHour), "init_dnd")
                    sendCommand(MoyoungProtocol.CMD_SET_SEDENTARY_REMINDER, MoyoungProtocol.sedentaryReminderPayload(WatchStateBus.sedentaryEnabled), "init_sed")
                    sendCommand(MoyoungProtocol.CMD_SET_QUICK_VIEW_TIME, MoyoungProtocol.quickViewTimePayload(WatchStateBus.quickViewNightOff), "init_qvt")
                    sendCommand(MoyoungProtocol.CMD_SET_STEP_LENGTH, MoyoungProtocol.stepLengthPayload(WatchStateBus.stepLengthCm), "init_stride")
                    sendCommand(MoyoungProtocol.CMD_SET_METRIC_SYSTEM, MoyoungProtocol.metricSystemPayload(true), "init_metric")
                    sendCommand(MoyoungProtocol.CMD_SET_BREATHING_LIGHT, MoyoungProtocol.breathingLightPayload(WatchStateBus.breathingLightEnabled), "init_blight")
                }
            }, 5000L)
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    pastHrAccumulator.clear()
                    sendCommand(MoyoungProtocol.CMD_QUERY_PAST_HR_1, MoyoungProtocol.pastHrQueryPayload(0), "init_past_hr")
                }
            }, 5800L)
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_QUERY_MOVEMENT_HEART_RATE, ByteArray(0), "init_sports")
                }
            }, 6600L)
            handler.postDelayed({
                if (WatchStateBus.connected) {
                    sendCommand(MoyoungProtocol.CMD_ADVANCED_QUERY, MoyoungProtocol.stressSyncPayload(0), "init_stress")
                    lastAutoTelemetrySyncAt = System.currentTimeMillis()
                    WatchStateBus.addLog("ok", "🤖 Auto-Pilot: Đã tự đồng bộ toàn bộ dữ liệu với FB058!")
                }
            }, 7400L)
            WatchStateBus.emitState()
        }

        override fun onDescriptorWrite(g: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            opInFlight = false
            processNextOp()
        }

        override fun onCharacteristicWrite(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            opInFlight = false
            processNextOp()
        }

        @Deprecated("Legacy callback for API < 33")
        override fun onCharacteristicRead(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS) {
                handleIncomingCharacteristic(characteristic.uuid.toString(), characteristic.value ?: ByteArray(0))
            }
            opInFlight = false
            processNextOp()
        }

        override fun onCharacteristicRead(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS) {
                handleIncomingCharacteristic(characteristic.uuid.toString(), value)
            }
            opInFlight = false
            processNextOp()
        }

        @Deprecated("Legacy callback for API < 33")
        override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            handleIncomingCharacteristic(characteristic.uuid.toString(), characteristic.value ?: ByteArray(0))
        }

        override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
            handleIncomingCharacteristic(characteristic.uuid.toString(), value)
        }
    }

    private fun handleIncomingCharacteristic(uuidStr: String, data: ByteArray) {
        when (uuidStr.lowercase()) {
            MoyoungProtocol.UUID_CHAR_BATTERY.toString() -> {
                if (data.isNotEmpty()) {
                    WatchStateBus.battery = data[0].toInt() and 0xFF
                    WatchStateBus.addLog("ok", "Pin thật: ${WatchStateBus.battery}%")
                    val now = System.currentTimeMillis()
                    if (WatchStateBus.battery in 1..15 && now - lastLowBatteryAlertAt > 3 * 60 * 60_000L) {
                        lastLowBatteryAlertAt = now
                        postSystemAlert(2001, "🔋 Pin FB058 yếu (${WatchStateBus.battery}%)", "Hãy sạc đồng hồ GOOJODOQ FB058 sớm để không gián đoạn theo dõi.")
                        WatchStateBus.addLog("warn", "Cảnh báo pin đồng hồ yếu: ${WatchStateBus.battery}%!")
                    } else if (WatchStateBus.battery > 20) {
                        lastLowBatteryAlertAt = 0L
                    }
                    WatchStateBus.emitState()
                    refreshHomeWidget(force = true)
                }
            }
            MoyoungProtocol.UUID_CHAR_STEPS.toString() -> {
                val snap = MoyoungProtocol.parseStepsCharacteristic(data)
                if (snap != null) {
                    WatchStateBus.steps = snap.steps
                    WatchStateBus.distanceM = snap.distanceM
                    WatchStateBus.calories = snap.calories
                    if (lastSedentarySteps < 0 || snap.steps < lastSedentarySteps || snap.steps - lastSedentarySteps >= 15) {
                        lastSedentarySteps = snap.steps
                        lastSedentaryMoveAt = System.currentTimeMillis()
                    }
                    onStepsSnapshotForWalk(snap.steps, snap.distanceM, snap.calories)
                    WatchStateBus.addLog("ok", "Bước chân: ${snap.steps} • ${snap.distanceM}m • ${snap.calories} kcal")
                    updateForegroundNotification("${WatchStateBus.deviceName} • ${snap.steps} bước • ♥ ${if (WatchStateBus.heartRate > 0) "${WatchStateBus.heartRate}" else "--"}")
                    refreshHomeWidget()
                    WatchStateBus.emitState()
                }
            }
            MoyoungProtocol.UUID_CHAR_HR.toString() -> {
                val bpm = MoyoungProtocol.parseStandardHeartRate(data)
                if (bpm != null && bpm in 30..240) {
                    WatchStateBus.heartRate = bpm
                    recordWalkHrSample(bpm)
                    WatchStateBus.emitState()
                }
            }
            MoyoungProtocol.UUID_CHAR_NOTIFY.toString() -> {
                val packets = reassembler.feed(data)
                if (packets.isEmpty() && data.isNotEmpty()) {
                    WatchStateBus.addLog("info", "RX 0xFEE3 raw: ${MoyoungProtocol.bytesToHex(data)}")
                }
                for ((cmd, payload) in packets) {
                    when (val ev = MoyoungProtocol.decodeFrame(cmd, payload)) {
                        is MoyoungProtocol.WatchEvent.HeartRate -> {
                            WatchStateBus.heartRate = ev.bpm
                            WatchStateBus.measuringHr = false
                            recordWalkHrSample(ev.bpm)
                            WatchStateBus.addLog("ok", "Nhịp tim đo được: ${ev.bpm} BPM")
                            if (ev.bpm > WatchStateBus.hrAlertMax) {
                                WatchStateBus.addLog("warn", "Cảnh báo: Nhịp tim cao ${ev.bpm} BPM (> ${WatchStateBus.hrAlertMax})!")
                                sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload("Cảnh báo tim", "Nhịp tim cao: ${ev.bpm} BPM! Hãy nghỉ ngơi.", MoyoungProtocol.NOTIFY_OTHER), "hr_alert")
                            }
                        }
                        is MoyoungProtocol.WatchEvent.DynamicHeartRate -> {
                            if (ev.finished) {
                                WatchStateBus.dynamicHrActive = false
                                WatchStateBus.addLog("info", "Đồng hồ đã dừng đo nhịp tim liên tục.")
                            } else {
                                WatchStateBus.heartRate = ev.bpm
                                recordWalkHrSample(ev.bpm)
                                WatchStateBus.addLog("ok", "Nhịp tim lúc tập: ${ev.bpm} BPM")
                                if (ev.bpm > WatchStateBus.hrAlertMax) {
                                    sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload("Cảnh báo tim", "Tim cao ${ev.bpm} BPM! Giảm tốc nhé.", MoyoungProtocol.NOTIFY_OTHER), "dyn_hr_alert")
                                }
                            }
                        }
                        is MoyoungProtocol.WatchEvent.SpO2 -> {
                            WatchStateBus.spo2 = ev.percent
                            WatchStateBus.measuringSpO2 = false
                            WatchStateBus.addLog("ok", "SpO₂ đo được: ${ev.percent}%")
                            if (ev.percent < 94) {
                                WatchStateBus.addLog("warn", "Cảnh báo: SpO₂ thấp ${ev.percent}%!")
                                sendCommand(MoyoungProtocol.CMD_SEND_MESSAGE, MoyoungProtocol.notifyPayload("Cảnh báo SpO2", "Oxy máu thấp: ${ev.percent}%. Hít thở sâu!", MoyoungProtocol.NOTIFY_OTHER), "spo2_alert")
                            }
                        }
                        is MoyoungProtocol.WatchEvent.BloodPressure -> {
                            WatchStateBus.bpSys = ev.systolic
                            WatchStateBus.bpDia = ev.diastolic
                            WatchStateBus.measuringBp = false
                            WatchStateBus.addLog("ok", "Huyết áp đo được: ${ev.systolic}/${ev.diastolic} mmHg")
                        }
                        is MoyoungProtocol.WatchEvent.PhoneOperation -> {
                            handlePhoneMediaOperation(ev.op)
                        }
                        is MoyoungProtocol.WatchEvent.FindPhone -> {
                            if (ev.start && !WatchStateBus.findingPhone) {
                                startFindPhoneAlert()
                            } else {
                                stopFindPhoneAlert(sendStopToWatch = false)
                            }
                        }
                        is MoyoungProtocol.WatchEvent.WeatherRequest -> {
                            WatchStateBus.addLog("info", "Đồng hồ yêu cầu cập nhật thời tiết → đang tải lại...")
                            syncWeatherToWatch(WatchStateBus.weatherCity)
                        }
                        is MoyoungProtocol.WatchEvent.CameraShutter -> {
                            WatchStateBus.addLog("ok", "📸 Đồng hồ FB058 bấm chụp ảnh!")
                            WatchStateBus.emitCameraShutter()
                        }
                        is MoyoungProtocol.WatchEvent.CameraClosed -> {
                            WatchStateBus.emitCameraClosed()
                        }
                        is MoyoungProtocol.WatchEvent.SleepData -> {
                            WatchStateBus.sleepTotalMin = ev.summary.totalMin
                            WatchStateBus.sleepDeepMin = ev.summary.deepMin
                            WatchStateBus.sleepLightMin = ev.summary.lightMin
                            WatchStateBus.sleepRemMin = ev.summary.remMin
                            WatchStateBus.sleepUpdatedAt = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
                            WatchStateBus.addLog("ok", "Giấc ngủ: ${ev.summary.totalMin / 60}g${ev.summary.totalMin % 60}p (Sâu ${ev.summary.deepMin}p / Nhẹ ${ev.summary.lightMin}p)")
                        }
                        is MoyoungProtocol.WatchEvent.PastHeartRate -> {
                            if (ev.samples.isNotEmpty()) {
                                pastHrAccumulator.addAll(ev.samples)
                                val trimmed = if (pastHrAccumulator.size > 36) pastHrAccumulator.takeLast(36) else pastHrAccumulator
                                val arr = JSONArray()
                                for (bpm in trimmed) arr.put(bpm)
                                WatchStateBus.pastHrSamplesJson = arr.toString()
                            }
                            if (ev.packetIndex in 0..2) {
                                val nextIdx = ev.packetIndex + 1
                                handler.postDelayed({
                                    if (WatchStateBus.connected) {
                                        sendCommand(MoyoungProtocol.CMD_QUERY_PAST_HR_1, MoyoungProtocol.pastHrQueryPayload(nextIdx), "query_past_hr_$nextIdx")
                                    }
                                }, 120L)
                            } else {
                                WatchStateBus.addLog("ok", "Đã đồng bộ ${pastHrAccumulator.size} mốc nhịp tim hôm nay từ FB058!")
                            }
                        }
                        is MoyoungProtocol.WatchEvent.YesterdaySteps -> {
                            WatchStateBus.yesterdaySteps = ev.steps
                            WatchStateBus.addLog("ok", "Bước chân hôm qua: ${ev.steps} bước.")
                        }
                        is MoyoungProtocol.WatchEvent.WatchFaceChanged -> {
                            WatchStateBus.watchFaceSlot = ev.slot
                            getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putInt(KEY_WATCH_FACE_SLOT, ev.slot).apply()
                            WatchStateBus.addLog("ok", "⌚ Đồng hồ đang hiển thị Mặt số ${ev.slot}.")
                        }
                        is MoyoungProtocol.WatchEvent.WatchSportsData -> {
                            val arr = JSONArray()
                            for (rec in ev.records) {
                                arr.put(JSONObject().apply {
                                    put("typeName", rec.typeName)
                                    put("durationSec", rec.durationSec)
                                    put("steps", rec.steps)
                                    put("distanceM", rec.distanceM)
                                    put("calories", rec.calories)
                                    put("avgHr", rec.avgHr)
                                })
                            }
                            WatchStateBus.watchSportsJson = arr.toString()
                            WatchStateBus.addLog("ok", "🏃 Đã kéo ${ev.records.size} buổi thể thao ghi trên FB058!")
                        }
                        is MoyoungProtocol.WatchEvent.StressData -> {
                            WatchStateBus.stressLevel = ev.latest
                            val arr = JSONArray()
                            for (v in ev.samples) arr.put(v)
                            WatchStateBus.stressSamplesJson = arr.toString()
                            WatchStateBus.addLog("ok", "🧠 Mức căng thẳng (Stress): ${ev.latest}/100 (${ev.samples.size} mốc).")
                        }
                        is MoyoungProtocol.WatchEvent.RawFrame -> {
                            WatchStateBus.addLog("info", "RX cmd=0x${"%02X".format(ev.cmd)} (${ev.payload.size}B): ${MoyoungProtocol.bytesToHex(ev.payload)}")
                        }
                    }
                    WatchStateBus.emitState()
                }
            }
        }
    }

    // ==================== SERIAL GATT QUEUE ====================
    private fun enqueueStepsAndBatteryRead() {
        batteryChar?.let { enqueueOp(GattOp.ReadChar(it, "read_battery")) }
        stepsChar?.let { enqueueOp(GattOp.ReadChar(it, "read_steps")) }
        try {
            if (hasConnectPermission()) gatt?.readRemoteRssi()
        } catch (_: SecurityException) {
            // ignore
        }
    }

    private fun sendCommand(cmd: Int, payload: ByteArray, label: String) {
        val c = ctrlChar
        if (!WatchStateBus.connected || c == null) {
            WatchStateBus.addLog("warn", "Chưa kết nối đồng hồ — bỏ qua lệnh $label.")
            return
        }
        val effectiveMtu = if (negotiatedMtu > 23) negotiatedMtu else 20
        val packet = MoyoungProtocol.buildPacket(cmd, payload, effectiveMtu)
        val chunkSize = if (negotiatedMtu > 23) (negotiatedMtu - 3).coerceAtMost(244) else 20
        var offset = 0
        while (offset < packet.size) {
            val end = (offset + chunkSize).coerceAtMost(packet.size)
            enqueueOp(GattOp.WriteChar(c, packet.copyOfRange(offset, end), label))
            offset = end
        }
        WatchStateBus.addLog("info", "TX $label (cmd=$cmd, ${packet.size}B): ${MoyoungProtocol.bytesToHex(packet, 16)}")
    }

    private fun enqueueOp(op: GattOp) {
        handler.post {
            opQueue.addLast(op)
            if (!opInFlight) processNextOp()
        }
    }

    @SuppressLint("MissingPermission")
    private fun processNextOp() {
        val g = gatt ?: run {
            opQueue.clear()
            opInFlight = false
            return
        }
        if (opQueue.isEmpty()) {
            opInFlight = false
            return
        }
        if (!hasConnectPermission()) {
            opQueue.clear()
            opInFlight = false
            return
        }
        val op = opQueue.removeFirst()
        opInFlight = true
        try {
            when (op) {
                is GattOp.WriteChar -> {
                    val useNoResp = (op.char.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
                    val writeType = if (useNoResp) {
                        BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
                    } else {
                        BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                    }
                    val ok = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        g.writeCharacteristic(op.char, op.data, writeType) == BluetoothGatt.GATT_SUCCESS
                    } else {
                        @Suppress("DEPRECATION")
                        op.char.writeType = writeType
                        @Suppress("DEPRECATION")
                        op.char.value = op.data
                        @Suppress("DEPRECATION")
                        g.writeCharacteristic(op.char)
                    }
                    if (!ok) {
                        opInFlight = false
                        handler.postDelayed({ processNextOp() }, 40L)
                    }
                }
                is GattOp.ReadChar -> {
                    if (!g.readCharacteristic(op.char)) {
                        opInFlight = false
                        handler.postDelayed({ processNextOp() }, 40L)
                    }
                }
                is GattOp.EnableNotify -> {
                    g.setCharacteristicNotification(op.char, true)
                    val cccd = op.char.getDescriptor(MoyoungProtocol.UUID_CCCD)
                    if (cccd != null) {
                        val ok = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            g.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothGatt.GATT_SUCCESS
                        } else {
                            @Suppress("DEPRECATION")
                            cccd.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                            @Suppress("DEPRECATION")
                            g.writeDescriptor(cccd)
                        }
                        if (!ok) {
                            opInFlight = false
                            handler.postDelayed({ processNextOp() }, 40L)
                        }
                    } else {
                        opInFlight = false
                        handler.postDelayed({ processNextOp() }, 40L)
                    }
                }
            }
        } catch (e: Exception) {
            WatchStateBus.addLog("warn", "Lỗi GATT op: ${e.message}")
            opInFlight = false
            handler.postDelayed({ processNextOp() }, 40L)
        }
    }
}
