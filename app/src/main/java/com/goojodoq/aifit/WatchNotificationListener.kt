package com.goojodoq.aifit

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * Replaces Da Fit's notification bridge by forwarding:
 * 1) Google Maps turn-by-turn directions (ongoing) -> CMD_SEND_MESSAGE (65)
 * 2) Active Music / Media track info via MediaSessionManager (primary) + notification fallback
 *    -> CMD_SET_MUSIC_INFO (68) + CMD_SET_MUSIC_STATE (123)
 * 3) Standard notifications (Zalo / Messenger / SMS / Calls) -> CMD_SEND_MESSAGE (65)
 */
class WatchNotificationListener : NotificationListenerService() {

    companion object {
        @Volatile
        private var activeController: MediaController? = null

        @Volatile
        private var lastBroadcastKey: String = ""

        fun pickBestController(controllers: List<MediaController>): MediaController? {
            if (controllers.isEmpty()) return null
            controllers.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }?.let { return it }
            controllers.firstOrNull { it.playbackState?.state == PlaybackState.STATE_BUFFERING }?.let { return it }
            controllers.firstOrNull { c ->
                val md = c.metadata
                val t = md?.getString(MediaMetadata.METADATA_KEY_TITLE)
                    ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
                !t.isNullOrBlank()
            }?.let { return it }
            return controllers.firstOrNull()
        }

        private fun extractMeta(controller: MediaController): Triple<String, String, Boolean> {
            val md = controller.metadata
            val title = (md?.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
                ?: "").trim()
            val artist = (md?.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: md?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                ?: md?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
                ?: "").trim()
            val playing = controller.playbackState?.state == PlaybackState.STATE_PLAYING
            return Triple(title, artist, playing)
        }

        fun syncCurrentMediaNow(context: Context, forcePush: Boolean = true): Boolean {
            val mgr = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
            val cn = ComponentName(context, WatchNotificationListener::class.java)
            val controllers: List<MediaController> = try {
                mgr?.getActiveSessions(cn) ?: emptyList()
            } catch (_: SecurityException) {
                if (forcePush) {
                    WatchStateBus.addLog("warn", "Chưa bật quyền Đọc thông báo nên chưa đọc được bài hát đang phát!")
                }
                return false
            } catch (_: Exception) {
                emptyList()
            }

            val best = pickBestController(controllers)
            activeController = best

            if (best != null) {
                val (title, artist, playing) = extractMeta(best)
                if (title.isNotEmpty()) {
                    val key = "$title|$artist|$playing"
                    WatchStateBus.musicTitle = title
                    WatchStateBus.musicArtist = artist
                    WatchStateBus.musicPlaying = playing
                    WatchStateBus.emitState()

                    if (forcePush || key != lastBroadcastKey) {
                        lastBroadcastKey = key
                        if (WatchStateBus.connected || forcePush) {
                            WatchBleService.dispatch(context, WatchBleService.ACTION_SYNC_MUSIC_INFO) {
                                putExtra(WatchBleService.EXTRA_TITLE, title)
                                putExtra(WatchBleService.EXTRA_ARTIST, artist)
                                putExtra(WatchBleService.EXTRA_PLAYING, playing)
                            }
                        }
                    }
                    return true
                }
            }

            if (forcePush && WatchStateBus.musicTitle.isNotBlank()) {
                WatchBleService.dispatch(context, WatchBleService.ACTION_SYNC_MUSIC_INFO) {
                    putExtra(WatchBleService.EXTRA_TITLE, WatchStateBus.musicTitle)
                    putExtra(WatchBleService.EXTRA_ARTIST, WatchStateBus.musicArtist)
                    putExtra(WatchBleService.EXTRA_PLAYING, WatchStateBus.musicPlaying)
                }
                return true
            }

            if (forcePush) {
                WatchStateBus.addLog("info", "Không thấy app nhạc nào đang phát (hãy mở Spotify / YouTube / Zing MP3).")
            }
            return false
        }

        fun dispatchTransportControl(context: Context, op: Int): Boolean {
            if (op == MoyoungProtocol.OP_VOL_UP || op == MoyoungProtocol.OP_VOL_DOWN) {
                return false
            }
            var controller = activeController
            if (controller == null) {
                try {
                    val mgr = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
                    val cn = ComponentName(context, WatchNotificationListener::class.java)
                    val list = mgr?.getActiveSessions(cn) ?: emptyList()
                    controller = pickBestController(list)
                    activeController = controller
                } catch (_: SecurityException) {
                    return false
                } catch (_: Exception) {
                    return false
                }
            }
            val target = controller ?: return false
            return try {
                val tc = target.transportControls
                when (op) {
                    MoyoungProtocol.OP_PLAY_PAUSE -> {
                        if (target.playbackState?.state == PlaybackState.STATE_PLAYING) {
                            tc.pause()
                            WatchStateBus.musicPlaying = false
                        } else {
                            tc.play()
                            WatchStateBus.musicPlaying = true
                        }
                        true
                    }
                    MoyoungProtocol.OP_PLAY -> {
                        tc.play()
                        WatchStateBus.musicPlaying = true
                        true
                    }
                    MoyoungProtocol.OP_PAUSE -> {
                        tc.pause()
                        WatchStateBus.musicPlaying = false
                        true
                    }
                    MoyoungProtocol.OP_NEXT -> {
                        tc.skipToNext()
                        true
                    }
                    MoyoungProtocol.OP_PREV -> {
                        tc.skipToPrevious()
                        true
                    }
                    else -> false
                }
            } catch (_: Exception) {
                false
            }
        }
    }

    private var lastKey = ""
    private var lastSentAt = 0L
    private var lastMapsText = ""
    private var lastMapsBucket = ""
    private var lastMapsAt = 0L
    private var lastMusicKey = ""
    private val timeFmt = SimpleDateFormat("HH:mm", Locale.getDefault())

    private var mediaSessionManager: MediaSessionManager? = null
    private val trackedControllers = mutableListOf<MediaController>()
    private val callbacks = mutableMapOf<MediaController, MediaController.Callback>()

    private val sessionsChangedListener = MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
        rebindControllers(controllers ?: emptyList())
        syncCurrentMediaNow(this@WatchNotificationListener, forcePush = false)
    }

    private val musicPackages = listOf(
        "spotify", "youtubemusic", "youtube.music", "zing", "nhaccuatui",
        "soundcloud", "apple.android.music", "miui.player", "samsung.android.app.music",
        "music", "audio"
    )

    override fun onListenerConnected() {
        super.onListenerConnected()
        try {
            val mgr = getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
            mediaSessionManager = mgr
            val cn = ComponentName(this, WatchNotificationListener::class.java)
            mgr?.addOnActiveSessionsChangedListener(sessionsChangedListener, cn)
            val current = mgr?.getActiveSessions(cn) ?: emptyList()
            rebindControllers(current)
            syncCurrentMediaNow(this, forcePush = false)
        } catch (_: Exception) {
            // ignore if permission revoked or OEM restricts call
        }
    }

    override fun onListenerDisconnected() {
        clearMediaListeners()
        super.onListenerDisconnected()
    }

    override fun onDestroy() {
        clearMediaListeners()
        super.onDestroy()
    }

    private fun clearMediaListeners() {
        try {
            mediaSessionManager?.removeOnActiveSessionsChangedListener(sessionsChangedListener)
        } catch (_: Exception) {
            // ignore
        }
        callbacks.forEach { (controller, cb) ->
            try { controller.unregisterCallback(cb) } catch (_: Exception) { /* ignore */ }
        }
        callbacks.clear()
        trackedControllers.clear()
        activeController = null
    }

    private fun rebindControllers(controllers: List<MediaController>) {
        callbacks.forEach { (controller, cb) ->
            try { controller.unregisterCallback(cb) } catch (_: Exception) { /* ignore */ }
        }
        callbacks.clear()
        trackedControllers.clear()

        for (controller in controllers) {
            val cb = object : MediaController.Callback() {
                override fun onMetadataChanged(metadata: MediaMetadata?) {
                    syncCurrentMediaNow(this@WatchNotificationListener, forcePush = false)
                }

                override fun onPlaybackStateChanged(state: PlaybackState?) {
                    syncCurrentMediaNow(this@WatchNotificationListener, forcePush = false)
                }
            }
            try {
                controller.registerCallback(cb)
                trackedControllers.add(controller)
                callbacks[controller] = cb
            } catch (_: Exception) {
                // ignore
            }
        }
        activeController = pickBestController(trackedControllers)
    }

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

        // 2) Active Media / Music Playback -> notification fallback only when MediaSession is empty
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

        // Night DND: mute non-call watch alerts during configured sleep window
        val dndEnabled = prefs.getBoolean(WatchBleService.KEY_DND_ENABLED, true)
        if (dndEnabled && nType != MoyoungProtocol.NOTIFY_CALL) {
            val startH = prefs.getInt(WatchBleService.KEY_DND_START_HOUR, 23)
            val endH = prefs.getInt(WatchBleService.KEY_DND_END_HOUR, 6)
            val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
            val inDnd = if (startH > endH) (hour >= startH || hour < endH) else (hour in startH until endH)
            if (inDnd) return
        }

        // Smart Notification Filter: allow only messaging, calls, SMS, mail, calendar & Vietnam banking/wallets
        val filterMode = prefs.getString(WatchBleService.KEY_NOTIF_FILTER_MODE, "smart") ?: "smart"
        if (filterMode == "smart" && nType != MoyoungProtocol.NOTIFY_CALL && nType != MoyoungProtocol.NOTIFY_SMS) {
            if (!isImportantPackage(pkg)) return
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
        val currentCtrl = activeController
        val sessionTitle = currentCtrl?.metadata?.let { md ->
            (md.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: md.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
                ?: "").trim()
        }.orEmpty()
        if (sessionTitle.isNotEmpty()) return

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val artist = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        if (title.isEmpty()) return

        val key = "$title|$artist|true"
        if (key == lastMusicKey && key == lastBroadcastKey) return
        lastMusicKey = key
        lastBroadcastKey = key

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

    private fun isImportantPackage(pkg: String): Boolean {
        val lower = pkg.lowercase(Locale.getDefault())
        val allowKeywords = listOf(
            "zalo", "orca", "facebook.katana", "telegram", "whatsapp", "viber", "line",
            "messaging", "mms", "sms", "dialer", "telecom", "gmail", "outlook", "mail",
            "calendar", "clock", "alarm",
            "vcb", "mbmobile", "techcombank", "bidv", "vietinbank", "tpb", "acb",
            "vpbank", "momo", "zalopay", "sacombank", "agribank", "vib", "cake",
            "timo", "bank", "shb", "ocb", "hdbank", "msb", "eximbank"
        )
        return allowKeywords.any { lower.contains(it) }
    }
}
