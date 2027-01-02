package com.goojodoq.aifit

import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Thread-safe singleton holding live GOOJODOQ FB058 telemetry and pushing snapshots to WebView.
 */
object WatchStateBus {

    data class ScannedDevice(val name: String, val address: String, val rssi: Int)
    data class LogItem(val level: String, val message: String, val time: String)

    interface Listener {
        fun onStateChanged(json: String)
        fun onLog(level: String, message: String, time: String)
        fun onCameraShutter() {}
        fun onCameraClosed() {}
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val lock = Any()
    private var listener: Listener? = null

    var connected: Boolean = false
    var connecting: Boolean = false
    var scanning: Boolean = false
    var deviceName: String = "GOOJODOQ FB058"
    var deviceAddress: String = "AF:57:10:EA:15:F3"
    var mtu: Int = 23
    var hasMoyoungService: Boolean = false
    var battery: Int = -1
    var steps: Int = 0
    var distanceM: Int = 0
    var calories: Int = 0
    var heartRate: Int = 0
    var dynamicHrActive: Boolean = false
    var measuringHr: Boolean = false
    var spo2: Int = 0
    var measuringSpO2: Boolean = false
    var bpSys: Int = 0
    var bpDia: Int = 0
    var measuringBp: Boolean = false
    var autoHrInterval: Int = 10
    var hrAlertMax: Int = 170
    var forwardNotifications: Boolean = true
    var notifAccessEnabled: Boolean = false

    // Live Music state (2-way Watch <-> Phone)
    var musicTitle: String = ""
    var musicArtist: String = ""
    var musicPlaying: Boolean = false
    var musicAutoPopup: Boolean = true

    // Live Google Maps Navigation state
    var mapsNavEnabled: Boolean = true
    var mapsVibrateEnabled: Boolean = true
    var navActive: Boolean = false
    var navInstruction: String = ""
    var navSubtext: String = ""
    var navUpdatedAt: String = ""

    // Weather, Sleep, Find Phone, Goals, Hydration & Alarms (v2.3.0)
    var weatherCity: String = "Hà Nội"
    var weatherTemp: Int = -999
    var weatherCondition: String = ""
    var weatherHigh: Int = -999
    var weatherLow: Int = -999
    var weatherUpdatedAt: String = ""
    var sleepTotalMin: Int = 0
    var sleepDeepMin: Int = 0
    var sleepLightMin: Int = 0
    var sleepRemMin: Int = 0
    var sleepUpdatedAt: String = ""
    var findingPhone: Boolean = false
    var goalSteps: Int = 8000
    var waterIntervalMin: Int = 0
    var alarmsJson: String = "[{\"id\":0,\"enabled\":false,\"hour\":6,\"minute\":30,\"label\":\"Dậy sớm\"},{\"id\":1,\"enabled\":false,\"hour\":18,\"minute\":0,\"label\":\"Tập luyện\"},{\"id\":2,\"enabled\":false,\"hour\":23,\"minute\":0,\"label\":\"Đi ngủ\"}]"

    // Auto-detect Walking / Running session (v2.3.1)
    var autoWalkEnabled: Boolean = true
    var walkActive: Boolean = false
    var walkType: String = "walk"
    var walkSteps: Int = 0
    var walkDistanceM: Int = 0
    var walkCalories: Int = 0
    var walkDurationSec: Int = 0
    var walkCadenceSpm: Int = 0
    var walkAvgHr: Int = 0
    var walkHistoryJson: String = "[]"

    // Smart Filter, DND, Sedentary Alert & Daily Summary (v2.4.0)
    var dndEnabled: Boolean = true
    var dndStartHour: Int = 23
    var dndEndHour: Int = 6
    var notifFilterMode: String = "smart"
    var sedentaryEnabled: Boolean = true
    var dailySummaryEnabled: Boolean = true

    // Hardware profile, battery/anti-lost alerts & outdoor GPS route (v2.5.0)
    var powerSavingEnabled: Boolean = false
    var rightHandMode: Boolean = false
    var antiLostEnabled: Boolean = false
    var gpsWalkEnabled: Boolean = false
    var walkGpsDistanceM: Int = 0
    var walkPaceText: String = ""
    var walkRouteJson: String = "[]"
    var pastHrSamplesJson: String = "[]"
    var yesterdaySteps: Int = 0
    var quickViewEnabled: Boolean = true
    var time24h: Boolean = true
    var watchFaceSlot: Int = 1
    var quickViewNightOff: Boolean = true
    var stepLengthCm: Int = 70
    var watchSportsJson: String = "[]"
    var stressLevel: Int = 0
    var stressSamplesJson: String = "[]"
    var breathingLightEnabled: Boolean = true
    var rssiDbm: Int = 0

    private val scannedMap = LinkedHashMap<String, ScannedDevice>()
    private val logs = ArrayDeque<LogItem>()
    private val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.getDefault())

    fun setListener(l: Listener?) {
        listener = l
    }

    fun clearScanned() {
        synchronized(lock) { scannedMap.clear() }
        emitState()
    }

    fun upsertScanned(name: String, address: String, rssi: Int) {
        synchronized(lock) {
            val existing = scannedMap[address]
            val bestName = if (name.isNotBlank()) name else (existing?.name ?: "Thiết bị BLE")
            scannedMap[address] = ScannedDevice(bestName, address, rssi)
        }
        emitState()
    }

    fun addLog(level: String, message: String) {
        val now = timeFmt.format(Date())
        synchronized(lock) {
            logs.addFirst(LogItem(level, message, now))
            while (logs.size > 60) logs.removeLast()
        }
        val l = listener ?: return
        mainHandler.post { l.onLog(level, message, now) }
    }

    fun toJsonString(): String {
        return synchronized(lock) {
            val root = JSONObject()
            root.put("connected", connected)
            root.put("connecting", connecting)
            root.put("scanning", scanning)
            root.put("deviceName", deviceName)
            root.put("deviceAddress", deviceAddress)
            root.put("mtu", mtu)
            root.put("hasMoyoungService", hasMoyoungService)
            root.put("battery", battery)
            root.put("steps", steps)
            root.put("distanceM", distanceM)
            root.put("calories", calories)
            root.put("heartRate", heartRate)
            root.put("dynamicHrActive", dynamicHrActive)
            root.put("measuringHr", measuringHr)
            root.put("spo2", spo2)
            root.put("measuringSpO2", measuringSpO2)
            root.put("bpSys", bpSys)
            root.put("bpDia", bpDia)
            root.put("measuringBp", measuringBp)
            root.put("autoHrInterval", autoHrInterval)
            root.put("hrAlertMax", hrAlertMax)
            root.put("forwardNotifications", forwardNotifications)
            root.put("notifAccessEnabled", notifAccessEnabled)
            root.put("musicTitle", musicTitle)
            root.put("musicArtist", musicArtist)
            root.put("musicPlaying", musicPlaying)
            root.put("musicAutoPopup", musicAutoPopup)
            root.put("mapsNavEnabled", mapsNavEnabled)
            root.put("mapsVibrateEnabled", mapsVibrateEnabled)
            root.put("navActive", navActive)
            root.put("navInstruction", navInstruction)
            root.put("navSubtext", navSubtext)
            root.put("navUpdatedAt", navUpdatedAt)
            root.put("weatherCity", weatherCity)
            root.put("weatherTemp", weatherTemp)
            root.put("weatherCondition", weatherCondition)
            root.put("weatherHigh", weatherHigh)
            root.put("weatherLow", weatherLow)
            root.put("weatherUpdatedAt", weatherUpdatedAt)
            root.put("sleepTotalMin", sleepTotalMin)
            root.put("sleepDeepMin", sleepDeepMin)
            root.put("sleepLightMin", sleepLightMin)
            root.put("sleepRemMin", sleepRemMin)
            root.put("sleepUpdatedAt", sleepUpdatedAt)
            root.put("findingPhone", findingPhone)
            root.put("goalSteps", goalSteps)
            root.put("waterIntervalMin", waterIntervalMin)
            root.put("alarmsJson", alarmsJson)
            root.put("autoWalkEnabled", autoWalkEnabled)
            root.put("walkActive", walkActive)
            root.put("walkType", walkType)
            root.put("walkSteps", walkSteps)
            root.put("walkDistanceM", walkDistanceM)
            root.put("walkCalories", walkCalories)
            root.put("walkDurationSec", walkDurationSec)
            root.put("walkCadenceSpm", walkCadenceSpm)
            root.put("walkAvgHr", walkAvgHr)
            root.put("walkHistoryJson", walkHistoryJson)
            root.put("dndEnabled", dndEnabled)
            root.put("dndStartHour", dndStartHour)
            root.put("dndEndHour", dndEndHour)
            root.put("notifFilterMode", notifFilterMode)
            root.put("sedentaryEnabled", sedentaryEnabled)
            root.put("dailySummaryEnabled", dailySummaryEnabled)
            root.put("powerSavingEnabled", powerSavingEnabled)
            root.put("rightHandMode", rightHandMode)
            root.put("antiLostEnabled", antiLostEnabled)
            root.put("gpsWalkEnabled", gpsWalkEnabled)
            root.put("walkGpsDistanceM", walkGpsDistanceM)
            root.put("walkPaceText", walkPaceText)
            root.put("walkRouteJson", walkRouteJson)
            root.put("pastHrSamplesJson", pastHrSamplesJson)
            root.put("yesterdaySteps", yesterdaySteps)
            root.put("quickViewEnabled", quickViewEnabled)
            root.put("time24h", time24h)
            root.put("watchFaceSlot", watchFaceSlot)
            root.put("quickViewNightOff", quickViewNightOff)
            root.put("stepLengthCm", stepLengthCm)
            root.put("watchSportsJson", watchSportsJson)
            root.put("stressLevel", stressLevel)
            root.put("stressSamplesJson", stressSamplesJson)
            root.put("breathingLightEnabled", breathingLightEnabled)
            root.put("rssiDbm", rssiDbm)

            val devArr = JSONArray()
            scannedMap.values.sortedByDescending { it.rssi }.take(20).forEach { d ->
                devArr.put(JSONObject().apply {
                    put("name", d.name)
                    put("address", d.address)
                    put("rssi", d.rssi)
                })
            }
            root.put("scannedDevices", devArr)

            val logArr = JSONArray()
            logs.take(30).forEach { item ->
                logArr.put(JSONObject().apply {
                    put("level", item.level)
                    put("message", item.message)
                    put("time", item.time)
                })
            }
            root.put("logs", logArr)

            root.toString()
        }
    }

    fun emitState() {
        val l = listener ?: return
        val json = toJsonString()
        mainHandler.post { l.onStateChanged(json) }
    }

    fun emitCameraShutter() {
        val l = listener ?: return
        mainHandler.post { l.onCameraShutter() }
    }

    fun emitCameraClosed() {
        val l = listener ?: return
        mainHandler.post { l.onCameraClosed() }
    }
}
