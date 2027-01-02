package com.goojodoq.aifit

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Calendar
import java.util.TimeZone
import java.util.UUID

/**
 * Verified MoYoung V2 / Da Fit BLE protocol constants and packet codecs.
 * Service: 0xFEEA (CTRL write: 0xFEE2, NOTIFY in: 0xFEE3, STEPS read/notify: 0xFEE1).
 */
object MoyoungProtocol {

    val UUID_SERVICE_MOYOUNG: UUID = UUID.fromString("0000feea-0000-1000-8000-00805f9b34fb")
    val UUID_CHAR_STEPS: UUID = UUID.fromString("0000fee1-0000-1000-8000-00805f9b34fb")
    val UUID_CHAR_CTRL: UUID = UUID.fromString("0000fee2-0000-1000-8000-00805f9b34fb")
    val UUID_CHAR_NOTIFY: UUID = UUID.fromString("0000fee3-0000-1000-8000-00805f9b34fb")

    val UUID_SERVICE_BATTERY: UUID = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb")
    val UUID_CHAR_BATTERY: UUID = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb")

    val UUID_SERVICE_HR: UUID = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb")
    val UUID_CHAR_HR: UUID = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb")

    val UUID_CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

    // Command opcodes (MoyoungConstants)
    const val CMD_SET_ALARM_CLOCK = 17
    const val CMD_SET_USER_INFO = 18
    const val CMD_SET_DOMINANT_HAND = 20
    const val CMD_SET_GOAL_STEP = 22
    const val CMD_SET_TIME_SYSTEM = 23
    const val CMD_SET_QUICK_VIEW = 24
    const val CMD_SET_DISPLAY_WATCH_FACE = 25
    const val CMD_SET_METRIC_SYSTEM = 26
    const val CMD_SET_SEDENTARY_REMINDER = 29
    const val CMD_SET_TIMING_MEASURE_HR = 31
    const val CMD_QUERY_DISPLAY_WATCH_FACE = 41
    const val CMD_QUERY_TIMING_MEASURE_HR = 47
    const val CMD_SYNC_TIME = 49
    const val CMD_SYNC_SLEEP = 50
    const val CMD_SYNC_PAST_SLEEP_AND_STEP = 51
    const val ARG_SYNC_YESTERDAY_STEPS = 1
    const val CMD_QUERY_PAST_HR_1 = 53
    const val CMD_QUERY_MOVEMENT_HEART_RATE = 55
    const val CMD_SEND_MESSAGE = 65
    const val CMD_SET_WEATHER_FUTURE = 66
    const val CMD_SET_WEATHER_TODAY = 67
    const val CMD_SET_MUSIC_INFO = 68
    const val CMD_SET_WEATHER_LOCATION = 69
    const val CMD_RETURN_PRINCIPAL_SCREEN = 83
    const val CMD_SET_STEP_LENGTH = 84
    const val CMD_FIND_MY_WATCH = 97
    const val CMD_FIND_MY_PHONE = 98
    const val CMD_NOTIFY_WEATHER_CHANGE = 100
    const val CMD_SWITCH_CAMERA_VIEW = 102
    const val CMD_NOTIFY_PHONE_OP = 103
    const val CMD_START_STOP_DYNAMIC_HR = 104
    const val CMD_TRIGGER_MEASURE_BP = 105
    const val CMD_TRIGGER_MEASURE_SPO2 = 107
    const val CMD_TRIGGER_MEASURE_HR = 109
    const val CMD_SET_DO_NOT_DISTURB_TIME = 113
    const val CMD_SET_QUICK_VIEW_TIME = 114
    const val CMD_SET_BREATHING_LIGHT = 120
    const val CMD_SET_MUSIC_STATE = 123
    const val CMD_SET_POWER_SAVING = 148 // 0x94
    const val CMD_SET_SUNRISE_SUNSET = 181
    const val CMD_ADVANCED_QUERY = 185 // 0xB9

    const val ARG_ADVANCED_SET_ALARM = 0x05
    const val ARG_ADVANCED_STRESS_PACKET = 0x11
    const val ARG_ALARM_SET = 0x00

    // Weather condition IDs (MoyoungConstants)
    const val WEATHER_CLOUDY = 0
    const val WEATHER_FOGGY = 1
    const val WEATHER_OVERCAST = 2
    const val WEATHER_RAINY = 3
    const val WEATHER_SNOWY = 4
    const val WEATHER_SUNNY = 5
    const val WEATHER_SANDSTORM = 6
    const val WEATHER_HAZE = 7

    // Incoming phone/media operations from watch (CMD_NOTIFY_PHONE_OP)
    const val OP_PLAY_PAUSE = 0
    const val OP_PREV = 1
    const val OP_NEXT = 2
    const val OP_DROP_CALL = 3
    const val OP_VOL_UP = 4
    const val OP_VOL_DOWN = 5
    const val OP_PLAY = 6
    const val OP_PAUSE = 7
    const val OP_SEND_CURRENT_VOLUME = 12

    // Notification types
    const val NOTIFY_CALL = 0
    const val NOTIFY_SMS = 1
    const val NOTIFY_OTHER = 11

    // Auto-HR interval wire codes (0=off, 1=5m, 2=10m, 4=20m, 6=30m)
    fun autoHrIntervalCode(minutes: Int): Byte = when {
        minutes <= 0 -> 0
        minutes <= 5 -> 1
        minutes <= 10 -> 2
        minutes <= 20 -> 4
        else -> 6
    }

    /**
     * Wrap command in MoYoung envelope: FE EA | b2 | b3 | cmd | payload...
     * total = payload.size + 5.
     * When MTU <= 20 (legacy v1), b2 = 0x10; otherwise (v2) b2 = (0x20 + (total >> 8)) & 0xFF.
     */
    fun buildPacket(cmd: Int, payload: ByteArray = ByteArray(0), mtu: Int = 247): ByteArray {
        val total = payload.size + 5
        val b2 = if (mtu <= 20) 0x10 else (0x20 + (total shr 8)) and 0xFF
        val out = ByteArray(total)
        out[0] = 0xFE.toByte()
        out[1] = 0xEA.toByte()
        out[2] = b2.toByte()
        out[3] = (total and 0xFF).toByte()
        out[4] = (cmd and 0xFF).toByte()
        if (payload.isNotEmpty()) {
            System.arraycopy(payload, 0, out, 5, payload.size)
        }
        return out
    }

    /** Watch clock expects wall-clock expressed as GMT+8 epoch (4 bytes BE) + timezone byte (8). */
    fun timePayload(): ByteArray {
        val localCal = Calendar.getInstance()
        val gmt8Cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+08:00"))
        gmt8Cal.set(
            localCal.get(Calendar.YEAR),
            localCal.get(Calendar.MONTH),
            localCal.get(Calendar.DAY_OF_MONTH),
            localCal.get(Calendar.HOUR_OF_DAY),
            localCal.get(Calendar.MINUTE),
            localCal.get(Calendar.SECOND)
        )
        val epochSec = (gmt8Cal.timeInMillis / 1000L).toInt()
        return ByteBuffer.allocate(5)
            .order(ByteOrder.BIG_ENDIAN)
            .putInt(epochSec)
            .put(8.toByte())
            .array()
    }

    fun goalStepsPayload(steps: Int): ByteArray {
        return ByteBuffer.allocate(4)
            .order(ByteOrder.BIG_ENDIAN)
            .putInt(steps.coerceIn(1000, 100000))
            .array()
    }

    fun autoHrPayload(minutes: Int): ByteArray = byteArrayOf(autoHrIntervalCode(minutes))

    fun hrTriggerPayload(start: Boolean): ByteArray = byteArrayOf(if (start) 0x00 else 0xFF.toByte())

    fun dynamicHrPayload(start: Boolean): ByteArray = byteArrayOf(if (start) 0x00 else 0xFF.toByte())

    fun spo2TriggerPayload(start: Boolean): ByteArray = byteArrayOf(if (start) 0x00 else 0xFF.toByte())

    fun bpTriggerPayload(start: Boolean): ByteArray = if (start) {
        byteArrayOf(0x00, 0x00, 0x00)
    } else {
        byteArrayOf(0xFF.toByte(), 0xFF.toByte(), 0xFF.toByte())
    }

    /** Truncate text safely on UTF-8 character boundaries so Vietnamese diacritics are never split. */
    private fun utf8SafeTruncate(text: String, maxBytes: Int): ByteArray {
        val sb = StringBuilder()
        var used = 0
        var i = 0
        while (i < text.length) {
            val cp = text.codePointAt(i)
            val charStr = String(Character.toChars(cp))
            val bLen = charStr.toByteArray(Charsets.UTF_8).size
            if (used + bLen > maxBytes) break
            sb.append(charStr)
            used += bLen
            i += Character.charCount(cp)
        }
        return sb.toString().toByteArray(Charsets.UTF_8)
    }

    /** CMD_SET_MUSIC_INFO (68): [isArtist ? 1 : 0] + UTF-8 song/artist text */
    fun musicInfoPayload(text: String, isArtist: Boolean): ByteArray {
        val clean = text.replace("\n", " ").trim().take(60)
        val slice = utf8SafeTruncate(clean, 64)
        return byteArrayOf(if (isArtist) 1 else 0) + slice
    }

    /** CMD_SET_MUSIC_STATE (123): [1] playing / [0] paused */
    fun musicStatePayload(playing: Boolean): ByteArray = byteArrayOf(if (playing) 1 else 0)

    /** CMD_NOTIFY_PHONE_OP (103): [12, volume 0..16] syncs phone media volume to watch music screen */
    fun musicVolumePayload(level0to16: Int): ByteArray =
        byteArrayOf(OP_SEND_CURRENT_VOLUME.toByte(), level0to16.coerceIn(0, 16).toByte())

    /** CMD_QUERY_PAST_HR_1 (53): [index] (0..7) */
    fun pastHrQueryPayload(index: Int = 0): ByteArray = byteArrayOf((index and 0xFF).toByte())

    /** CMD_SYNC_PAST_SLEEP_AND_STEP (51): [1] query yesterday's steps triple. */
    fun yesterdayStepsQueryPayload(): ByteArray = byteArrayOf(ARG_SYNC_YESTERDAY_STEPS.toByte())

    /** Map Open-Meteo WMO weather code to MoYoung condition ID. */
    fun wmoToMoyoungWeather(wmo: Int): Int = when (wmo) {
        0, 1 -> WEATHER_SUNNY
        2 -> WEATHER_OVERCAST
        3 -> WEATHER_CLOUDY
        in 45..48 -> WEATHER_FOGGY
        in 51..67, in 80..82, in 95..99 -> WEATHER_RAINY
        in 71..77, in 85..86 -> WEATHER_SNOWY
        else -> WEATHER_CLOUDY
    }

    /** Exactly 4 chars, space-padded/truncated, UTF-16 big-endian (8 bytes). */
    private fun utf16beField4(s: String): ByteArray {
        val clean = s.trim()
        val padded = (if (clean.length > 4) clean.substring(0, 4) else clean).padEnd(4, ' ')
        return padded.toByteArray(Charsets.UTF_16BE)
    }

    /** CMD_SET_WEATHER_TODAY (67): [0, condId, tempC, lunar[8], city[8]] (19 bytes). */
    fun weatherTodayPayload(tempC: Int, condId: Int, city: String): ByteArray {
        return byteArrayOf(
            0x00,
            (condId and 0xFF).toByte(),
            tempC.coerceIn(-128, 127).toByte()
        ) + utf16beField4("") + utf16beField4(city)
    }

    /** CMD_SET_WEATHER_LOCATION (69): "HH:mm City" UTF-8. */
    fun weatherLocationPayload(hhmm: String, city: String): ByteArray {
        return utf8SafeTruncate("$hhmm $city".trim(), 48)
    }

    /** CMD_SET_WEATHER_FUTURE (66): 24 bytes [todayCond, todayTemp, todayTemp] + 7*(cond, high, low). */
    fun weatherForecastPayload(
        todayCond: Int,
        todayTempC: Int,
        days: List<Triple<Int, Int, Int>>
    ): ByteArray {
        val out = ArrayList<Byte>(24)
        out.add((todayCond and 0xFF).toByte())
        val t = todayTempC.coerceIn(-128, 127).toByte()
        out.add(t)
        out.add(t)
        for (i in 0 until 7) {
            if (i < days.size) {
                val (cond, high, low) = days[i]
                out.add((cond and 0xFF).toByte())
                out.add(high.coerceIn(-128, 127).toByte())
                out.add(low.coerceIn(-128, 127).toByte())
            } else {
                out.add(WEATHER_HAZE.toByte())
                out.add((-100).toByte())
                out.add((-100).toByte())
            }
        }
        return out.toByteArray()
    }

    /** CMD_SET_SUNRISE_SUNSET (181): [0, cond, temp, 0, 0, srH, srM, ssH, ssM] + city UTF-8. */
    fun sunriseSunsetPayload(
        condId: Int,
        tempC: Int,
        srH: Int,
        srM: Int,
        ssH: Int,
        ssM: Int,
        city: String
    ): ByteArray {
        return byteArrayOf(
            0x00,
            (condId and 0xFF).toByte(),
            tempC.coerceIn(-128, 127).toByte(),
            0x00,
            0x00,
            (srH and 0xFF).toByte(),
            (srM and 0xFF).toByte(),
            (ssH and 0xFF).toByte(),
            (ssM and 0xFF).toByte()
        ) + utf8SafeTruncate(city, 40)
    }

    /** CMD_SET_ALARM_CLOCK (17) legacy 8-byte payload. */
    fun alarmLegacyPayload(
        slotId: Int,
        enabled: Boolean,
        hour: Int,
        minute: Int,
        repeatMask: Int = 127
    ): ByteArray {
        val repeatType = when (repeatMask) {
            0 -> 0
            127 -> 1
            else -> 2
        }
        return byteArrayOf(
            (slotId.coerceIn(0, 7) and 0xFF).toByte(),
            if (enabled) 1 else 0,
            repeatType.toByte(),
            hour.coerceIn(0, 23).toByte(),
            minute.coerceIn(0, 59).toByte(),
            0,
            0,
            (repeatMask and 0x7F).toByte()
        )
    }

    /** CMD_ADVANCED_QUERY (0xB9) new 10-byte alarm payload. */
    fun alarmAdvancedPayload(
        slotId: Int,
        enabled: Boolean,
        hour: Int,
        minute: Int,
        repeatMask: Int = 127
    ): ByteArray {
        return byteArrayOf(ARG_ADVANCED_SET_ALARM.toByte(), ARG_ALARM_SET.toByte()) +
            alarmLegacyPayload(slotId, enabled, hour, minute, repeatMask)
    }

    /** CMD_ADVANCED_QUERY (0xB9): request daily Stress readings (0=today, 1=yesterday). */
    fun stressSyncPayload(daysAgo: Int = 0): ByteArray = byteArrayOf(
        ARG_ADVANCED_STRESS_PACKET.toByte(),
        0x03,
        daysAgo.coerceIn(0, 1).toByte()
    )

    /** CMD_FIND_MY_PHONE (98) outgoing stop payload. */
    fun findPhoneStopPayload(): ByteArray = byteArrayOf(0xFF.toByte())

    /** CMD_SET_USER_INFO (18): [heightCm, weightKg, age, sex (0=male, 1=female)]. */
    fun userInfoPayload(heightCm: Int, weightKg: Int, age: Int, female: Boolean): ByteArray = byteArrayOf(
        heightCm.coerceIn(100, 220).toByte(),
        weightKg.coerceIn(30, 200).toByte(),
        age.coerceIn(10, 99).toByte(),
        if (female) 1 else 0
    )

    /** CMD_SET_DOMINANT_HAND (20): [0=left, 1=right]. */
    fun dominantHandPayload(rightHand: Boolean): ByteArray = byteArrayOf(if (rightHand) 1 else 0)

    /** CMD_SET_POWER_SAVING (0x94): [0=off, 1=on]. */
    fun powerSavingPayload(enabled: Boolean): ByteArray = byteArrayOf(if (enabled) 1 else 0)

    /** CMD_SET_TIME_SYSTEM (23): [0=12h, 1=24h]. */
    fun timeSystemPayload(is24h: Boolean): ByteArray = byteArrayOf(if (is24h) 1 else 0)

    /** CMD_SET_QUICK_VIEW (24): [0=off, 1=on]. */
    fun quickViewPayload(enabled: Boolean): ByteArray = byteArrayOf(if (enabled) 1 else 0)

    /** CMD_SET_DISPLAY_WATCH_FACE (25): [slot 1..5]. */
    fun watchFaceSlotPayload(slot: Int): ByteArray = byteArrayOf(slot.coerceIn(1, 5).toByte())

    /** CMD_SET_SEDENTARY_REMINDER (29): [0=off, 1=on]. */
    fun sedentaryReminderPayload(enabled: Boolean): ByteArray = byteArrayOf(if (enabled) 1 else 0)

    /** CMD_SET_DO_NOT_DISTURB_TIME (113): [startH, startM, endH, endM] (all zeros disables). */
    fun dndTimePayload(enabled: Boolean, startH: Int, endH: Int): ByteArray = if (enabled) {
        byteArrayOf(startH.coerceIn(0, 23).toByte(), 0, endH.coerceIn(0, 23).toByte(), 0)
    } else {
        byteArrayOf(0, 0, 0, 0)
    }

    /** CMD_SET_STEP_LENGTH (84): stride length in cm (40..110). */
    fun stepLengthPayload(cm: Int): ByteArray = byteArrayOf(cm.coerceIn(40, 110).toByte())

    /** CMD_SET_QUICK_VIEW_TIME (114): restrict raise-to-wake to 07:00-22:00 when nightOff=true. */
    fun quickViewTimePayload(nightOff: Boolean): ByteArray = if (nightOff) {
        byteArrayOf(7, 0, 22, 0)
    } else {
        byteArrayOf(0, 0, 23, 59)
    }

    /** CMD_SET_METRIC_SYSTEM (26): 0 = metric (km, °C), 1 = imperial. */
    fun metricSystemPayload(metric: Boolean = true): ByteArray = byteArrayOf(if (metric) 0 else 1)

    /** CMD_SET_BREATHING_LIGHT (120): 0 = off, 1 = on. */
    fun breathingLightPayload(enabled: Boolean): ByteArray = byteArrayOf(if (enabled) 1 else 0)

    data class SleepSummary(
        val totalMin: Int,
        val deepMin: Int,
        val lightMin: Int,
        val remMin: Int
    )

    data class WatchSportRecord(
        val typeName: String,
        val durationSec: Int,
        val steps: Int,
        val distanceM: Int,
        val calories: Int,
        val avgHr: Int
    )

    /** Parse CMD_QUERY_MOVEMENT_HEART_RATE (55) sport sessions recorded directly on FB058. */
    fun parseWatchSportsPayload(data: ByteArray): List<WatchSportRecord> {
        if (data.size < 24) return emptyList()
        val (ver, stride) = when {
            data.size % 30 == 0 -> 3 to 30
            data.size % 26 == 0 -> 2 to 26
            data.size % 24 == 0 -> 1 to 24
            else -> return emptyList()
        }
        val list = mutableListOf<WatchSportRecord>()
        val count = data.size / stride
        for (i in 0 until count) {
            val offset = i * stride
            val buf = ByteBuffer.wrap(data, offset, stride).order(ByteOrder.LITTLE_ENDIAN)
            var avgHr = 0
            if (ver == 2 || ver == 3) {
                buf.get() // subtype
                buf.get() // entry num
            }
            val startRaw = buf.int
            val endRaw = buf.int
            val validSec = buf.short.toInt() and 0xFFFF
            if (ver == 1) {
                buf.get() // entry num
            } else if (ver == 2) {
                avgHr = buf.get().toInt() and 0xFF
            } else {
                buf.get() // reserved
            }
            val typeByte = buf.get().toInt() and 0xFF
            val steps = buf.int.coerceAtLeast(0)
            val distM = buf.int.coerceAtLeast(0)
            val kcal = if (ver == 2) {
                buf.int.coerceAtLeast(0)
            } else {
                (buf.short.toInt() and 0xFFFF)
            }
            if (ver == 3 && buf.hasRemaining()) {
                avgHr = buf.get().toInt() and 0xFF
            }
            if (startRaw == 0 && endRaw == 0 && validSec == 0 && steps == 0) continue
            if (validSec <= 0 && steps <= 0 && kcal <= 0) continue
            val name = when (typeByte) {
                0 -> "Đi bộ"
                1 -> "Chạy bộ"
                2 -> "Đạp xe"
                3 -> "Nhảy dây"
                4 -> "Cầu lông"
                5 -> "Bóng rổ"
                6 -> "Bóng đá"
                7 -> "Bơi lội"
                else -> "Thể thao FB058"
            }
            list.add(WatchSportRecord(name, validSec, steps, distM, kcal, if (avgHr in 30..240) avgHr else 0))
        }
        return list
    }

    /** Parse CMD_SYNC_SLEEP (50) triples: (type, start_h, start_m). */
    fun parseSleepPayload(payload: ByteArray): SleepSummary? {
        if (payload.size < 6 || payload.size % 3 != 0) return null
        val count = payload.size / 3
        var deep = 0
        var light = 0
        var rem = 0
        for (i in 0 until count - 1) {
            val type = payload[i * 3].toInt() and 0xFF
            val h1 = payload[i * 3 + 1].toInt() and 0xFF
            val m1 = payload[i * 3 + 2].toInt() and 0xFF
            val h2 = payload[(i + 1) * 3 + 1].toInt() and 0xFF
            val m2 = payload[(i + 1) * 3 + 2].toInt() and 0xFF
            if (h1 > 23 || m1 > 59 || h2 > 23 || m2 > 59) continue
            val t1 = h1 * 60 + m1
            var t2 = h2 * 60 + m2
            if (t2 < t1) t2 += 1440
            val dur = t2 - t1
            if (dur <= 0 || dur > 600) continue
            when (type) {
                2 -> deep += dur
                1 -> light += dur
                3 -> rem += dur
            }
        }
        val total = deep + light + rem
        return if (total > 0) SleepSummary(total, deep, light, rem) else null
    }

    fun notifyPayload(title: String, body: String, type: Int = NOTIFY_OTHER): ByteArray {
        val cleanTitle = title.replace("\n", " ").trim().take(32)
        val cleanBody = body.trim().take(220)
        val combined = if (cleanTitle.isNotEmpty() && cleanBody.isNotEmpty()) {
            "$cleanTitle:$cleanBody"
        } else {
            cleanTitle + cleanBody
        }
        val slice = utf8SafeTruncate(combined, 230)
        return byteArrayOf((type and 0xFF).toByte()) + slice
    }

    data class StepsSnapshot(
        val distanceM: Int,
        val steps: Int,
        val calories: Int
    )

    /** Parse 0xFEE1 live pedometer: distance / steps / calories (each uint24 LE). */
    fun parseStepsCharacteristic(raw: ByteArray): StepsSnapshot? {
        if (raw.size < 9) return null
        fun u24le(offset: Int): Int {
            return (raw[offset].toInt() and 0xFF) or
                ((raw[offset + 1].toInt() and 0xFF) shl 8) or
                ((raw[offset + 2].toInt() and 0xFF) shl 16)
        }
        return StepsSnapshot(
            distanceM = u24le(0),
            steps = u24le(3),
            calories = u24le(6)
        )
    }

    /** Parse standard BLE Heart Rate Measurement (0x2A37). */
    fun parseStandardHeartRate(raw: ByteArray): Int? {
        if (raw.size < 2) return null
        val is16Bit = (raw[0].toInt() and 0x01) != 0
        return if (is16Bit && raw.size >= 3) {
            (raw[1].toInt() and 0xFF) or ((raw[2].toInt() and 0xFF) shl 8)
        } else {
            raw[1].toInt() and 0xFF
        }
    }

    sealed class WatchEvent {
        data class HeartRate(val bpm: Int) : WatchEvent()
        data class DynamicHeartRate(val bpm: Int, val finished: Boolean) : WatchEvent()
        data class SpO2(val percent: Int) : WatchEvent()
        data class BloodPressure(val systolic: Int, val diastolic: Int) : WatchEvent()
        data class PhoneOperation(val op: Int) : WatchEvent()
        data class FindPhone(val start: Boolean) : WatchEvent()
        object WeatherRequest : WatchEvent()
        object CameraShutter : WatchEvent()
        object CameraClosed : WatchEvent()
        data class SleepData(val summary: SleepSummary) : WatchEvent()
        data class PastHeartRate(val packetIndex: Int, val samples: List<Int>) : WatchEvent()
        data class YesterdaySteps(val steps: Int, val distanceM: Int, val calories: Int) : WatchEvent()
        data class WatchFaceChanged(val slot: Int) : WatchEvent()
        data class WatchSportsData(val records: List<WatchSportRecord>) : WatchEvent()
        data class StressData(val latest: Int, val samples: List<Int>) : WatchEvent()
        data class RawFrame(val cmd: Int, val payload: ByteArray) : WatchEvent()
    }

    fun decodeFrame(cmd: Int, payload: ByteArray): WatchEvent {
        return when (cmd) {
            CMD_TRIGGER_MEASURE_HR -> {
                val bpm = if (payload.isNotEmpty()) payload[0].toInt() and 0xFF else 0
                if (bpm in 30..240) WatchEvent.HeartRate(bpm) else WatchEvent.RawFrame(cmd, payload)
            }
            CMD_START_STOP_DYNAMIC_HR -> {
                if (payload.isNotEmpty()) {
                    val v = payload[0].toInt() and 0xFF
                    if (v == 0xFF) {
                        WatchEvent.DynamicHeartRate(0, true)
                    } else if (v in 30..240) {
                        WatchEvent.DynamicHeartRate(v, false)
                    } else if (payload.size >= 2) {
                        val v2 = payload[1].toInt() and 0xFF
                        if (v2 in 30..240) WatchEvent.DynamicHeartRate(v2, false)
                        else WatchEvent.RawFrame(cmd, payload)
                    } else {
                        WatchEvent.RawFrame(cmd, payload)
                    }
                } else {
                    WatchEvent.RawFrame(cmd, payload)
                }
            }
            CMD_TRIGGER_MEASURE_SPO2 -> {
                val pct = if (payload.isNotEmpty()) payload[0].toInt() and 0xFF else 0
                if (pct in 70..100) WatchEvent.SpO2(pct) else WatchEvent.RawFrame(cmd, payload)
            }
            CMD_TRIGGER_MEASURE_BP -> {
                if (payload.size >= 3) {
                    val sys = payload[1].toInt() and 0xFF
                    val dia = payload[2].toInt() and 0xFF
                    if (sys in 60..240 && dia in 30..160) {
                        WatchEvent.BloodPressure(sys, dia)
                    } else {
                        WatchEvent.RawFrame(cmd, payload)
                    }
                } else {
                    WatchEvent.RawFrame(cmd, payload)
                }
            }
            CMD_NOTIFY_PHONE_OP -> {
                if (payload.isNotEmpty()) {
                    WatchEvent.PhoneOperation(payload[0].toInt() and 0xFF)
                } else {
                    WatchEvent.RawFrame(cmd, payload)
                }
            }
            CMD_FIND_MY_PHONE -> {
                val start = payload.isEmpty() || (payload[0].toInt() and 0xFF) == 0
                WatchEvent.FindPhone(start)
            }
            CMD_NOTIFY_WEATHER_CHANGE -> WatchEvent.WeatherRequest
            CMD_SWITCH_CAMERA_VIEW -> WatchEvent.CameraShutter
            CMD_RETURN_PRINCIPAL_SCREEN -> WatchEvent.CameraClosed
            CMD_SYNC_SLEEP -> {
                val summary = parseSleepPayload(payload)
                if (summary != null) WatchEvent.SleepData(summary) else WatchEvent.RawFrame(cmd, payload)
            }
            CMD_SYNC_PAST_SLEEP_AND_STEP -> {
                val snap = parseStepsCharacteristic(payload)
                if (snap != null) WatchEvent.YesterdaySteps(snap.steps, snap.distanceM, snap.calories)
                else WatchEvent.RawFrame(cmd, payload)
            }
            CMD_QUERY_PAST_HR_1 -> {
                if (payload.size >= 2) {
                    val idx = payload[0].toInt() and 0xFF
                    val samples = mutableListOf<Int>()
                    for (i in 1 until payload.size) {
                        val bpm = payload[i].toInt() and 0xFF
                        if (bpm in 30..240) samples.add(bpm)
                    }
                    WatchEvent.PastHeartRate(idx, samples)
                } else {
                    WatchEvent.RawFrame(cmd, payload)
                }
            }
            CMD_QUERY_DISPLAY_WATCH_FACE -> {
                val slot = if (payload.isNotEmpty()) (payload[0].toInt() and 0xFF).coerceIn(1, 5) else 1
                WatchEvent.WatchFaceChanged(slot)
            }
            CMD_QUERY_MOVEMENT_HEART_RATE -> {
                WatchEvent.WatchSportsData(parseWatchSportsPayload(payload))
            }
            CMD_ADVANCED_QUERY -> {
                if (payload.size >= 3 && (payload[0].toInt() and 0xFF) == ARG_ADVANCED_STRESS_PACKET) {
                    val sub = payload[1].toInt() and 0xFF
                    when (sub) {
                        0x00 -> {
                            val v = payload[2].toInt() and 0xFF
                            if (v in 1..100) WatchEvent.StressData(v, listOf(v))
                            else WatchEvent.RawFrame(cmd, payload)
                        }
                        0x03 -> {
                            val samples = mutableListOf<Int>()
                            for (i in 3 until payload.size) {
                                val v = payload[i].toInt() and 0xFF
                                if (v in 1..100) samples.add(v)
                            }
                            if (samples.isNotEmpty()) WatchEvent.StressData(samples.last(), samples)
                            else WatchEvent.RawFrame(cmd, payload)
                        }
                        else -> WatchEvent.RawFrame(cmd, payload)
                    }
                } else {
                    WatchEvent.RawFrame(cmd, payload)
                }
            }
            else -> WatchEvent.RawFrame(cmd, payload)
        }
    }

    /** Reassembles fragmented 0xFEE3 notifications into complete (cmd, payload) packets. */
    class PacketReassembler {
        private var buf = ByteArray(0)

        private fun parseTotalLength(data: ByteArray): Int {
            if (data.size < 4) return -1
            if ((data[0].toInt() and 0xFF) != 0xFE || (data[1].toInt() and 0xFF) != 0xEA) return -1
            val b2 = data[2].toInt() and 0xFF
            val lenH = when {
                b2 == 0x10 -> 0
                b2 >= 0x20 -> b2 - 0x20
                else -> return -1
            }
            val b3 = data[3].toInt() and 0xFF
            return (lenH shl 8) or b3
        }

        fun feed(fragment: ByteArray): List<Pair<Int, ByteArray>> {
            buf += fragment
            val out = mutableListOf<Pair<Int, ByteArray>>()
            while (buf.size >= 4) {
                val total = parseTotalLength(buf)
                if (total < 5 || total > 4096) {
                    // Resync by dropping leading byte
                    buf = buf.copyOfRange(1, buf.size)
                    continue
                }
                if (buf.size < total) break
                val cmd = buf[4].toInt() and 0xFF
                val payload = if (total > 5) buf.copyOfRange(5, total) else ByteArray(0)
                buf = buf.copyOfRange(total, buf.size)
                out.add(cmd to payload)
            }
            return out
        }

        fun reset() {
            buf = ByteArray(0)
        }
    }

    fun bytesToHex(bytes: ByteArray, limit: Int = 24): String {
        val slice = if (bytes.size > limit) bytes.copyOf(limit) else bytes
        return slice.joinToString(" ") { "%02X".format(it) } + if (bytes.size > limit) " ..." else ""
    }

    fun hexToBytes(hex: String): ByteArray {
        val clean = hex.replace(Regex("[^0-9A-Fa-f]"), "")
        if (clean.length < 2 || clean.length % 2 != 0) return ByteArray(0)
        return ByteArray(clean.length / 2) { i ->
            clean.substring(i * 2, i * 2 + 2).toInt(16).toByte()
        }
    }
}
