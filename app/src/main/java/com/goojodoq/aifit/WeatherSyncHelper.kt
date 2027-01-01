package com.goojodoq.aifit

import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Fetches live weather & 7-day forecast via free Open-Meteo API (no API key required)
 * and converts it for MoYoung V2 GOOJODOQ FB058 watch packets.
 */
object WeatherSyncHelper {

    data class WeatherData(
        val city: String,
        val tempC: Int,
        val condId: Int,
        val condLabel: String,
        val highC: Int,
        val lowC: Int,
        val sunriseH: Int,
        val sunriseM: Int,
        val sunsetH: Int,
        val sunsetM: Int,
        val days: List<Triple<Int, Int, Int>>,
        val updatedAt: String
    )

    private val vietnamPresets = mapOf(
        "hà nội" to Triple("Hà Nội", 21.0285, 105.8542),
        "ha noi" to Triple("Hà Nội", 21.0285, 105.8542),
        "hanoi" to Triple("Hà Nội", 21.0285, 105.8542),
        "tp.hcm" to Triple("TP.HCM", 10.8231, 106.6297),
        "tphcm" to Triple("TP.HCM", 10.8231, 106.6297),
        "hồ chí minh" to Triple("TP.HCM", 10.8231, 106.6297),
        "ho chi minh" to Triple("TP.HCM", 10.8231, 106.6297),
        "sài gòn" to Triple("TP.HCM", 10.8231, 106.6297),
        "sai gon" to Triple("TP.HCM", 10.8231, 106.6297),
        "đà nẵng" to Triple("Đà Nẵng", 16.0544, 108.2022),
        "da nang" to Triple("Đà Nẵng", 16.0544, 108.2022),
        "hải phòng" to Triple("Hải Phòng", 20.8449, 106.6881),
        "hai phong" to Triple("Hải Phòng", 20.8449, 106.6881),
        "cần thơ" to Triple("Cần Thơ", 10.0452, 105.7469),
        "can tho" to Triple("Cần Thơ", 10.0452, 105.7469),
        "nha trang" to Triple("Nha Trang", 12.2388, 109.1967),
        "đà lạt" to Triple("Đà Lạt", 11.9404, 108.4583),
        "da lat" to Triple("Đà Lạt", 11.9404, 108.4583),
        "huế" to Triple("Huế", 16.4637, 107.5909),
        "hue" to Triple("Huế", 16.4637, 107.5909)
    )

    private fun wmoLabel(wmo: Int): String = when (wmo) {
        0 -> "☀ Trời nắng quang"
        1 -> "🌤 Nắng nhẹ"
        2 -> "⛅ Ít mây"
        3 -> "☁ Nhiều mây"
        in 45..48 -> "🌫 Có sương mù"
        in 51..57 -> "🌦 Mưa phùn"
        in 61..67, in 80..82 -> "🌧 Có mưa"
        in 71..77, in 85..86 -> "❄ Tuyết rơi"
        in 95..99 -> "⛈ Mưa dông"
        else -> "☁ Nhiều mây"
    }

    private fun parseIsoHourMin(iso: String?): Pair<Int, Int> {
        if (iso.isNullOrBlank()) return 6 to 0
        val timePart = iso.substringAfter("T", "")
        val bits = timePart.split(":")
        val h = bits.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 6
        val m = bits.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
        return h to m
    }

    private fun httpGetString(urlStr: String): String {
        val conn = URL(urlStr).openConnection() as HttpURLConnection
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.requestMethod = "GET"
        conn.setRequestProperty("User-Agent", "GOOJODOQ-AI-Fit/2.3.0")
        return try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    fun fetchWeatherAsync(cityInput: String, callback: (WeatherData?, String?) -> Unit) {
        val query = cityInput.trim().ifEmpty { "Hà Nội" }
        Thread {
            try {
                val key = query.lowercase(Locale.getDefault())
                val preset = vietnamPresets[key]
                val resolvedName: String
                val lat: Double
                val lon: Double

                if (preset != null) {
                    resolvedName = preset.first
                    lat = preset.second
                    lon = preset.third
                } else {
                    val enc = URLEncoder.encode(query, "UTF-8")
                    val geoJson = JSONObject(
                        httpGetString("https://geocoding-api.open-meteo.com/v1/search?name=$enc&count=1&language=vi&format=json")
                    )
                    val results = geoJson.optJSONArray("results")
                    if (results == null || results.length() == 0) {
                        callback(null, "Không tìm thấy thành phố \"$query\".")
                        return@Thread
                    }
                    val first = results.getJSONObject(0)
                    resolvedName = first.optString("name", query)
                    lat = first.getDouble("latitude")
                    lon = first.getDouble("longitude")
                }

                val url = "https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon" +
                    "&current=temperature_2m,weather_code" +
                    "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset" +
                    "&timezone=auto&forecast_days=7"
                val json = JSONObject(httpGetString(url))
                val cur = json.getJSONObject("current")
                val curTemp = cur.getDouble("temperature_2m").roundToInt()
                val curWmo = cur.optInt("weather_code", 0)
                val curCond = MoyoungProtocol.wmoToMoyoungWeather(curWmo)

                val daily = json.getJSONObject("daily")
                val wmoArr = daily.optJSONArray("weather_code")
                val maxArr = daily.optJSONArray("temperature_2m_max")
                val minArr = daily.optJSONArray("temperature_2m_min")
                val srArr = daily.optJSONArray("sunrise")
                val ssArr = daily.optJSONArray("sunset")

                val days = mutableListOf<Triple<Int, Int, Int>>()
                val len = maxArr?.length() ?: 0
                for (i in 0 until len.coerceAtMost(7)) {
                    val c = MoyoungProtocol.wmoToMoyoungWeather(wmoArr?.optInt(i, curWmo) ?: curWmo)
                    val hi = (maxArr?.optDouble(i, curTemp.toDouble()) ?: curTemp.toDouble()).roundToInt()
                    val lo = (minArr?.optDouble(i, curTemp.toDouble()) ?: curTemp.toDouble()).roundToInt()
                    days.add(Triple(c, hi, lo))
                }
                val (srH, srM) = parseIsoHourMin(srArr?.optString(0))
                val (ssH, ssM) = parseIsoHourMin(ssArr?.optString(0))
                val hiToday = days.firstOrNull()?.second ?: curTemp
                val loToday = days.firstOrNull()?.third ?: curTemp
                val nowFmt = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

                callback(
                    WeatherData(
                        city = resolvedName,
                        tempC = curTemp,
                        condId = curCond,
                        condLabel = wmoLabel(curWmo),
                        highC = hiToday,
                        lowC = loToday,
                        sunriseH = srH,
                        sunriseM = srM,
                        sunsetH = ssH,
                        sunsetM = ssM,
                        days = days,
                        updatedAt = nowFmt
                    ),
                    null
                )
            } catch (e: Exception) {
                callback(null, e.message ?: "Lỗi kết nối API thời tiết")
            }
        }.apply { isDaemon = true }.start()
    }
}
