package com.goojodoq.aifit

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Automatically restarts WatchBleService and reconnects to GOOJODOQ FB058
 * after phone reboot or in-place APK update.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            try {
                val prefs = context.getSharedPreferences(WatchBleService.PREFS_NAME, Context.MODE_PRIVATE)
                val mac = prefs.getString(WatchBleService.KEY_MAC, WatchBleService.DEFAULT_MAC)
                if (!mac.isNullOrBlank()) {
                    WatchBleService.dispatch(context, WatchBleService.ACTION_CONNECT) {
                        putExtra(WatchBleService.EXTRA_ADDRESS, mac)
                    }
                } else {
                    WatchBleService.dispatch(context, WatchBleService.ACTION_START)
                }
            } catch (_: Exception) {
                // ignore background start restrictions on OEM ROMs
            }
        }
    }
}
