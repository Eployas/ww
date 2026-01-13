package com.screenconnect.app.utils

import android.content.Context
import android.content.SharedPreferences

/**
 * Preference Manager
 * Handles persistent storage of app settings
 */
class PreferenceManager(context: Context) {

    companion object {
        private const val PREFS_NAME = "screen_connect_prefs"

        // Connection keys
        private const val KEY_SERVER_ADDRESS = "server_address"
        private const val KEY_SERVER_PORT = "server_port"
        private const val KEY_CONNECTION_CODE = "connection_code"
        private const val KEY_AUTO_CONNECT = "auto_connect"
        private const val KEY_REMEMBER_SERVER = "remember_server"

        // Stream keys
        private const val KEY_STREAM_QUALITY = "stream_quality"
        private const val KEY_FRAME_RATE = "frame_rate"

        // Display keys
        private const val KEY_KEEP_SCREEN_ON = "keep_screen_on"
        private const val KEY_SHOW_NOTIFICATION = "show_notification"

        // Security keys
        private const val KEY_REQUIRE_CONNECTION_CODE = "require_connection_code"
        private const val KEY_DEVICE_ID = "device_id"

        // Defaults
        private const val DEFAULT_SERVER_ADDRESS = ""
        private const val DEFAULT_SERVER_PORT = 8080
        private const val DEFAULT_STREAM_QUALITY = "high"
        private const val DEFAULT_FRAME_RATE = 30
    }

    private val prefs: SharedPreferences = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    // Connection settings
    var serverAddress: String
        get() = prefs.getString(KEY_SERVER_ADDRESS, DEFAULT_SERVER_ADDRESS) ?: DEFAULT_SERVER_ADDRESS
        set(value) = prefs.edit().putString(KEY_SERVER_ADDRESS, value).apply()

    var serverPort: Int
        get() = prefs.getInt(KEY_SERVER_PORT, DEFAULT_SERVER_PORT)
        set(value) = prefs.edit().putInt(KEY_SERVER_PORT, value).apply()

    var connectionCode: String
        get() = prefs.getString(KEY_CONNECTION_CODE, "") ?: ""
        set(value) = prefs.edit().putString(KEY_CONNECTION_CODE, value).apply()

    var autoConnect: Boolean
        get() = prefs.getBoolean(KEY_AUTO_CONNECT, false)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_CONNECT, value).apply()

    var rememberServer: Boolean
        get() = prefs.getBoolean(KEY_REMEMBER_SERVER, true)
        set(value) = prefs.edit().putBoolean(KEY_REMEMBER_SERVER, value).apply()

    // Stream settings
    var streamQuality: String
        get() = prefs.getString(KEY_STREAM_QUALITY, DEFAULT_STREAM_QUALITY) ?: DEFAULT_STREAM_QUALITY
        set(value) = prefs.edit().putString(KEY_STREAM_QUALITY, value).apply()

    var frameRate: Int
        get() = prefs.getInt(KEY_FRAME_RATE, DEFAULT_FRAME_RATE)
        set(value) = prefs.edit().putInt(KEY_FRAME_RATE, value).apply()

    // Display settings
    var keepScreenOn: Boolean
        get() = prefs.getBoolean(KEY_KEEP_SCREEN_ON, true)
        set(value) = prefs.edit().putBoolean(KEY_KEEP_SCREEN_ON, value).apply()

    var showNotification: Boolean
        get() = prefs.getBoolean(KEY_SHOW_NOTIFICATION, true)
        set(value) = prefs.edit().putBoolean(KEY_SHOW_NOTIFICATION, value).apply()

    // Security settings
    var requireConnectionCode: Boolean
        get() = prefs.getBoolean(KEY_REQUIRE_CONNECTION_CODE, true)
        set(value) = prefs.edit().putBoolean(KEY_REQUIRE_CONNECTION_CODE, value).apply()

    var deviceId: String
        get() {
            var id = prefs.getString(KEY_DEVICE_ID, null)
            if (id == null) {
                id = java.util.UUID.randomUUID().toString()
                prefs.edit().putString(KEY_DEVICE_ID, id).apply()
            }
            return id
        }
        private set(_) {}

    fun resetToDefaults() {
        prefs.edit().apply {
            putString(KEY_SERVER_ADDRESS, DEFAULT_SERVER_ADDRESS)
            putInt(KEY_SERVER_PORT, DEFAULT_SERVER_PORT)
            putString(KEY_CONNECTION_CODE, "")
            putBoolean(KEY_AUTO_CONNECT, false)
            putBoolean(KEY_REMEMBER_SERVER, true)
            putString(KEY_STREAM_QUALITY, DEFAULT_STREAM_QUALITY)
            putInt(KEY_FRAME_RATE, DEFAULT_FRAME_RATE)
            putBoolean(KEY_KEEP_SCREEN_ON, true)
            putBoolean(KEY_SHOW_NOTIFICATION, true)
            putBoolean(KEY_REQUIRE_CONNECTION_CODE, true)
            apply()
        }
    }

    fun clearConnectionData() {
        prefs.edit().apply {
            remove(KEY_SERVER_ADDRESS)
            remove(KEY_SERVER_PORT)
            remove(KEY_CONNECTION_CODE)
            apply()
        }
    }
}
