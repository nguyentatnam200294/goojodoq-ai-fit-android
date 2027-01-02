package com.goojodoq.aifit

import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * Android Quick Settings Tile ("GOOJODOQ FB058") for the pull-down control center.
 * Shows live steps / heart rate / battery and triggers 1-tap Sync All (or BLE connect).
 */
class WatchQuickTileService : TileService() {

    override fun onStartListening() {
        super.onStartListening()
        refreshTile()
    }

    override fun onClick() {
        super.onClick()
        if (WatchStateBus.connected) {
            WatchBleService.dispatch(this, WatchBleService.ACTION_SYNC_ALL)
        } else {
            WatchBleService.dispatch(this, WatchBleService.ACTION_CONNECT)
        }
        refreshTile()
    }

    private fun refreshTile() {
        val tile = qsTile ?: return
        if (WatchStateBus.connected) {
            tile.state = Tile.STATE_ACTIVE
            tile.label = "FB058 • ${WatchStateBus.steps}b"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val hrStr = if (WatchStateBus.heartRate > 0) "${WatchStateBus.heartRate}" else "--"
                val batStr = if (WatchStateBus.battery >= 0) "${WatchStateBus.battery}%" else "--"
                tile.subtitle = "♥ $hrStr • $batStr"
            }
        } else {
            tile.state = Tile.STATE_INACTIVE
            tile.label = "GOOJODOQ FB058"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                tile.subtitle = "Chạm để kết nối"
            }
        }
        tile.updateTile()
    }
}
