package com.goojodoq.aifit

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Replaces Da Fit's notification bridge by forwarding incoming Zalo/Messenger/SMS/Calls
 * directly over BLE (CMD_SEND_MESSAGE = 65) to GOOJODOQ FB058.
 */
class WatchNotificationListener : NotificationListenerService() {

    private var lastKey = ""
    private var lastSentAt = 0L

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (pkg == packageName) return // Don't echo our own foreground service notification
        if (sbn.isOngoing) return

        val prefs = getSharedPreferences(WatchBleService.PREFS_NAME, MODE_PRIVATE)
        if (!prefs.getBoolean(WatchBleService.KEY_FORWARD_NOTIF, true)) return
        if (!WatchStateBus.connected) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()

        if (title.isEmpty() && text.isEmpty()) return

        // Simple 2-second deduplication for noisy chat updates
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
}
