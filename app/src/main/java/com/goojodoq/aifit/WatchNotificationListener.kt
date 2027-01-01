package com.goojodoq.aifit

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Replaces Da Fit's notification bridge by forwarding:
 * 1) Google Maps turn-by-turn directions (ongoing) -> CMD_SEND_MESSAGE (65)
 * 2) Active Music / Media track info (ongoing) -> CMD_SET_MUSIC_INFO (68) + STATE (123)
 * 3) Standard notifications (Zalo / Messenger / SMS / Calls) -> CMD_SEND_MESSAGE (65)
 */
class WatchNotificationListener : NotificationListenerService() {

    private var lastKey = ""
    private var lastSentAt = 0L
    private var lastMapsText = ""
    private var lastMapsBucket = ""
    private var lastMapsAt = 0L
    private var lastMusicKey = ""
    private val timeFmt = SimpleDateFormat("HH:mm", Locale.getDefault())

    private val musicPackages = listOf(
        "spotify", "youtubemusic", "youtube.music", "zing", "nhaccuatui",
        "soundcloud", "apple.android.music", "miui.player", "samsung.android.app.music",
        "music", "audio"
    )

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (pkg == packageName) return

        val extras = sbn.notification?.extras ?: return
        val prefs = getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE)

        // 1) Google Maps Turn-by-Turn Navigation (isOngoing == true during navigation)
        if (pkg == "com.google.android.apps.maps") {
            handleGoogleMaps(extras, prefs.getBoolean(WatchBleService.KEY_MAPS_NAV, true))
            return
        }

        // 2) Active Media / Music Playback -> push track title & artist straight to FB058
        val isMedia = extras.containsKey(Notification.EXTRA_MEDIA_SESSION) ||
            sbn.notification.category == Notification.CATEGORY_TRANSPORT ||
            musicPackages.any { pkg.contains(it, ignoreCase = true) }
        if (isMedia) {
            handleMusicNotification(extras)
            return
        }

        // 3) Standard non-ongoing notifications (Zalo / Messenger / SMS / Calls)
        if (sbn.isOngoing) return
        if (!prefs.getBoolean(WatchBleService.KEY_FORWARD_NOTIF, true)) return
        if (!WatchStateBus.connected) return

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()

        if (title.isEmpty() && text.isEmpty()) return

        val dedupKey = "$pkg|$title|$text"
        val now = System.currentTimeMillis()
        if (dedupKey == lastKey && now - lastSentAt < 2000L) return
        lastKey = dedupKey
        lastSentAt = now

        val nType = when {
            pkg.contains("dialer", true) || pkg.contains("telecom", true) || sbn.notification.category == Notification.CATEGORY_CALL ->
                MoyoungProtocol.NOTIFY_CALL
            pkg.contains("messaging", true) || pkg.contains("mms", true) || pkg.contains("sms", true) ->
                MoyoungProtocol.NOTIFY_SMS
            else -> MoyoungProtocol.NOTIFY_OTHER
        }

        WatchBleService.dispatch(this, WatchBleService.ACTION_SEND_NOTIF) {
            putExtra(WatchBleService.EXTRA_TITLE, title.ifEmpty { pkg.substringAfterLast('.') })
            putExtra(WatchBleService.EXTRA_BODY, text)
            putExtra(WatchBleService.EXTRA_TYPE, nType)
        }
    }

    private fun handleGoogleMaps(extras: android.os.Bundle, enabled: Boolean) {
        val rawTitle = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val rawText = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()

        if (rawTitle.isEmpty() && rawText.isEmpty()) return

        // Add clear direction arrow + distinct vibration count for eyes-free riding
        val combinedLower = (rawTitle + " " + rawText).lowercase(Locale.getDefault())
        val (arrow, vibCount) = when {
            combinedLower.contains("rẽ trái") || combinedLower.contains("turn left") || combinedLower.contains("left") -> "⬅ " to 1
            combinedLower.contains("rẽ phải") || combinedLower.contains("turn right") || combinedLower.contains("right") -> "➡ " to 2
            combinedLower.contains("quay đầu") || combinedLower.contains("u-turn") -> "🔄 " to 3
            combinedLower.contains("đến") || combinedLower.contains("arrived") || combinedLower.contains("destination") -> "🏁 " to 3
            combinedLower.contains("đi thẳng") || combinedLower.contains("straight") || combinedLower.contains("continue") -> "⬆ " to 1
            else -> "🧭 " to 1
        }

        // Detect close-turn distance buckets (<= 100m, <= 200m) to trigger timely re-buzz
        val distMatch = Regex("""(\d+)\s*m\b""").find(combinedLower)
        val distMeters = distMatch?.groupValues?.get(1)?.toIntOrNull()
        val bucket = when {
            distMeters != null && distMeters <= 100 -> "100m"
            distMeters != null && distMeters <= 200 -> "200m"
            else -> "far"
        }

        val instruction = (arrow + rawTitle.ifEmpty { rawText }).take(60)
        val detail = listOf(rawText, subText).filter { it.isNotEmpty() && it != rawTitle }.joinToString(" • ").take(120)

        WatchStateBus.navActive = true
        WatchStateBus.navInstruction = instruction
        WatchStateBus.navSubtext = detail
        WatchStateBus.navUpdatedAt = timeFmt.format(Date())
        WatchStateBus.emitState()

        if (!enabled || !WatchStateBus.connected) return

        val now = System.currentTimeMillis()
        val normKey = "$instruction|$detail"
        val enteredCloserZone = (bucket != "far" && bucket != lastMapsBucket)
        if (!enteredCloserZone && normKey == lastMapsText && now - lastMapsAt < 6000L) return
        lastMapsText = normKey
        lastMapsBucket = bucket
        lastMapsAt = now

        WatchBleService.dispatch(this, WatchBleService.ACTION_SEND_MAPS_NAV) {
            putExtra(WatchBleService.EXTRA_TITLE, "Maps")
            putExtra(WatchBleService.EXTRA_BODY, if (detail.isNotEmpty()) "$instruction\n$detail" else instruction)
            putExtra(WatchBleService.EXTRA_VIBRATE_COUNT, vibCount)
        }
    }

    private fun handleMusicNotification(extras: android.os.Bundle) {
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val artist = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        if (title.isEmpty()) return

        val key = "$title|$artist"
        if (key == lastMusicKey) return
        lastMusicKey = key

        WatchStateBus.musicTitle = title
        WatchStateBus.musicArtist = artist
        WatchStateBus.musicPlaying = true
        WatchStateBus.emitState()

        if (!WatchStateBus.connected) return

        WatchBleService.dispatch(this, WatchBleService.ACTION_SYNC_MUSIC_INFO) {
            putExtra(WatchBleService.EXTRA_TITLE, title)
            putExtra(WatchBleService.EXTRA_ARTIST, artist)
            putExtra(WatchBleService.EXTRA_PLAYING, true)
        }
    }
}
