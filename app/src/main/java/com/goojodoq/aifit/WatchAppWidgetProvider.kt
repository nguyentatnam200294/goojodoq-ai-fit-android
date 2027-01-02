package com.goojodoq.aifit

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.widget.RemoteViews

/**
 * Android Home Screen Widget showing live GOOJODOQ FB058 battery, steps, HR, SpO2,
 * and 1-tap Heart Rate / Find Watch buttons.
 */
class WatchAppWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            updateOne(context, appWidgetManager, id)
        }
    }

    companion object {
        fun updateAll(context: Context) {
            try {
                val mgr = AppWidgetManager.getInstance(context)
                val cn = ComponentName(context, WatchAppWidgetProvider::class.java)
                val ids = mgr.getAppWidgetIds(cn)
                for (id in ids) {
                    updateOne(context, mgr, id)
                }
            } catch (_: Exception) {
                // ignore widget update issues
            }
        }

        private fun servicePendingIntent(context: Context, action: String, reqCode: Int): PendingIntent {
            val intent = Intent(context, WatchBleService::class.java).setAction(action)
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                PendingIntent.getForegroundService(context, reqCode, intent, flags)
            } else {
                PendingIntent.getService(context, reqCode, intent, flags)
            }
        }

        private fun updateOne(context: Context, mgr: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_watch_status)
            val batStr = if (WatchStateBus.battery >= 0) "🔋 ${WatchStateBus.battery}%" else "🔋 --%"
            val statusStr = if (WatchStateBus.connected) "● Đã nối" else "● Chờ BLE"
            val hrStr = if (WatchStateBus.heartRate > 0) "${WatchStateBus.heartRate}" else "--"
            val spStr = if (WatchStateBus.spo2 > 0) "${WatchStateBus.spo2}%" else "--%"
            val goal = WatchStateBus.goalSteps.coerceAtLeast(1000)
            val pct = ((WatchStateBus.steps * 100) / goal).coerceIn(0, 999)
            val metricsStr = "👟 ${WatchStateBus.steps} ($pct%)  •  ♥ $hrStr  •  O₂ $spStr"

            views.setTextViewText(R.id.widgetBattery, batStr)
            views.setTextViewText(R.id.widgetStatus, statusStr)
            views.setTextColor(
                R.id.widgetStatus,
                if (WatchStateBus.connected) 0xFF34D399.toInt() else 0xFF94A3B8.toInt()
            )
            views.setTextViewText(R.id.widgetMetrics, metricsStr)

            val openIntent = Intent(context, MainActivity::class.java)
            val openPi = PendingIntent.getActivity(
                context, 100, openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widgetRoot, openPi)
            views.setOnClickPendingIntent(
                R.id.widgetBtnHr,
                servicePendingIntent(context, WatchBleService.ACTION_START_HR, 101)
            )
            views.setOnClickPendingIntent(
                R.id.widgetBtnFind,
                servicePendingIntent(context, WatchBleService.ACTION_FIND_WATCH, 102)
            )
            views.setOnClickPendingIntent(
                R.id.widgetBtnSync,
                servicePendingIntent(context, WatchBleService.ACTION_SYNC_ALL, 103)
            )
            mgr.updateAppWidget(appWidgetId, views)
        }
    }
}
