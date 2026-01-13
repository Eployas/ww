package com.screenconnect.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

/**
 * Screen Connect Application class
 * Handles application-wide initialization and configuration
 */
class ScreenConnectApp : Application() {

    companion object {
        const val CHANNEL_ID = "screen_connect_service"
        const val CHANNEL_NAME = "Screen Connect Service"
        const val CHANNEL_DESCRIPTION = "Notifications for screen mirroring service"

        lateinit var instance: ScreenConnectApp
            private set
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
        createNotificationChannel()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = CHANNEL_DESCRIPTION
                setShowBadge(false)
            }

            val notificationManager = getSystemService(NotificationManager::class.java)
            notificationManager.createNotificationChannel(channel)
        }
    }
}
