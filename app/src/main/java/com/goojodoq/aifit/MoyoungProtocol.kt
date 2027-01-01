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
    const val CMD_SET_GOAL_STEP = 22
    const val CMD_SET_TIMING_MEASURE_HR = 31
    const val CMD_QUERY_TIMING_MEASURE_HR = 47
    const val CMD_SYNC_TIME = 49
    const val CMD_SYNC_SLEEP = 50
    const val CMD_QUERY_PAST_HR_1 = 53
    const val CMD_SEND_MESSAGE = 65
    const val CMD_SET_MUSIC_INFO = 68
    const val CMD_FIND_MY_WATCH = 97
    const val CMD_NOTIFY_PHONE_OP = 103
    const val CMD_START_STOP_DYNAMIC_HR = 104
    const val CMD_TRIGGER_MEASURE_BP = 105
    const val CMD_TRIGGER_MEASURE_SPO2 = 107
    const val CMD_TRIGGER_MEASURE_HR = 109
    const val CMD_SET_MUSIC_STATE = 123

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
