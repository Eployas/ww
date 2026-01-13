package com.screenconnect.app.services

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import com.google.gson.Gson
import com.google.gson.JsonObject
import com.screenconnect.app.MainActivity
import com.screenconnect.app.R
import com.screenconnect.app.ScreenConnectApp
import kotlinx.coroutines.*
import okhttp3.*
import java.util.*
import java.util.concurrent.TimeUnit

/**
 * Connection Service
 * Handles WebSocket connection to the PC panel server
 */
class ConnectionService : Service() {

    companion object {
        private const val TAG = "ConnectionService"
        private const val NOTIFICATION_ID = 1002
        private const val RECONNECT_DELAY = 5000L

        var isConnected = false
            private set
        var serverAddress: String? = null
            private set

        private var webSocket: WebSocket? = null
        private val gson = Gson()

        fun sendFrame(frame: String, width: Int, height: Int, size: Int) {
            if (!isConnected || webSocket == null) return

            val message = JsonObject().apply {
                addProperty("type", "screen_frame")
                addProperty("frame", frame)
                addProperty("width", width)
                addProperty("height", height)
                addProperty("size", size)
            }

            webSocket?.send(gson.toJson(message))
        }

        fun sendMessage(message: String) {
            webSocket?.send(message)
        }
    }

    private val serviceScope = CoroutineScope(Dispatchers.IO + Job())
    private val handler = Handler(Looper.getMainLooper())
    private val okHttpClient = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(0, TimeUnit.MILLISECONDS)
        .pingInterval(30, TimeUnit.SECONDS)
        .build()

    private var currentServerAddress: String = ""
    private var currentServerPort: Int = 8080
    private var connectionCode: String = ""
    private var deviceId: String = UUID.randomUUID().toString()

    private var reconnectJob: Job? = null
    private var shouldReconnect = true

    override fun onCreate() {
        super.onCreate()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        startForeground(NOTIFICATION_ID, createNotification())

        currentServerAddress = intent.getStringExtra("server_address") ?: ""
        currentServerPort = intent.getIntExtra("server_port", 8080)
        connectionCode = intent.getStringExtra("connection_code") ?: ""

        if (currentServerAddress.isNotEmpty()) {
            serverAddress = "$currentServerAddress:$currentServerPort"
            connectToServer()
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        disconnect()
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun createNotification(): Notification {
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, ScreenConnectApp.CHANNEL_ID)
            .setContentTitle("Screen Connect")
            .setContentText("Connected to server")
            .setSmallIcon(R.drawable.ic_notification)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun connectToServer() {
        val wsUrl = "ws://$currentServerAddress:$currentServerPort"
        Log.d(TAG, "Connecting to: $wsUrl")

        val request = Request.Builder()
            .url(wsUrl)
            .build()

        webSocket = okHttpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                Log.d(TAG, "WebSocket connected")
                isConnected = true
                registerDevice()
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                handleMessage(text)
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                Log.d(TAG, "WebSocket closing: $code - $reason")
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                Log.d(TAG, "WebSocket closed: $code - $reason")
                isConnected = false
                scheduleReconnect()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                Log.e(TAG, "WebSocket failure: ${t.message}")
                isConnected = false
                scheduleReconnect()
            }
        })
    }

    private fun registerDevice() {
        val deviceInfo = JsonObject().apply {
            addProperty("type", "register_device")
            addProperty("deviceId", deviceId)
            addProperty("name", Build.MODEL)
            addProperty("model", "${Build.MANUFACTURER} ${Build.MODEL}")
            addProperty("androidVersion", Build.VERSION.RELEASE)
            addProperty("resolution", getScreenResolution())
            addProperty("battery", getBatteryLevel())
            addProperty("network", getNetworkType())
            addProperty("connectionCode", connectionCode)
        }

        webSocket?.send(gson.toJson(deviceInfo))
    }

    private fun handleMessage(text: String) {
        try {
            val message = gson.fromJson(text, JsonObject::class.java)
            val type = message.get("type")?.asString ?: return

            when (type) {
                "registered" -> {
                    Log.d(TAG, "Device registered successfully")
                }
                "start_stream" -> {
                    val quality = message.get("quality")?.asString ?: "high"
                    handleStartStream(quality)
                }
                "stop_stream" -> {
                    handleStopStream()
                }
                "set_quality" -> {
                    val quality = message.get("quality")?.asString ?: "high"
                    handleSetQuality(quality)
                }
                "touch" -> {
                    handleTouchEvent(message)
                }
                "command" -> {
                    handleCommand(message)
                }
                "list_files" -> {
                    handleListFiles(message)
                }
                "receive_file" -> {
                    handleReceiveFile(message)
                }
                "send_file" -> {
                    handleSendFile(message)
                }
                "disconnect" -> {
                    disconnect()
                }
                "ping" -> {
                    webSocket?.send(gson.toJson(JsonObject().apply {
                        addProperty("type", "pong")
                    }))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error handling message: ${e.message}")
        }
    }

    private fun handleStartStream(quality: String) {
        // Notify ScreenCaptureService to start
        val intent = Intent(this, ScreenCaptureService::class.java).apply {
            action = "START_STREAM"
            putExtra("quality", quality)
        }
        startService(intent)
    }

    private fun handleStopStream() {
        // Notify ScreenCaptureService to stop
        val intent = Intent(this, ScreenCaptureService::class.java).apply {
            action = "STOP_STREAM"
        }
        startService(intent)
    }

    private fun handleSetQuality(quality: String) {
        // Update quality settings
        Log.d(TAG, "Setting quality to: $quality")
    }

    private fun handleTouchEvent(message: JsonObject) {
        // Handle touch input from PC panel
        val action = message.get("action")?.asString ?: return
        val x = message.get("x")?.asFloat ?: return
        val y = message.get("y")?.asFloat ?: return

        // This requires Accessibility Service or root access for actual implementation
        Log.d(TAG, "Touch event: $action at ($x, $y)")
    }

    private fun handleCommand(message: JsonObject) {
        // Handle navigation commands
        val command = message.get("command")?.asString ?: return

        when (command) {
            "back" -> {
                // Simulate back button
                Log.d(TAG, "Back command received")
            }
            "home" -> {
                // Simulate home button
                Log.d(TAG, "Home command received")
            }
            "recent" -> {
                // Simulate recent apps button
                Log.d(TAG, "Recent apps command received")
            }
        }
    }

    private fun handleListFiles(message: JsonObject) {
        val path = message.get("path")?.asString ?: "/"
        serviceScope.launch {
            // List files implementation
            val response = JsonObject().apply {
                addProperty("type", "file_list")
                addProperty("path", path)
                // Add files array
            }
            webSocket?.send(gson.toJson(response))
        }
    }

    private fun handleReceiveFile(message: JsonObject) {
        // Handle incoming file transfer
        val fileName = message.get("fileName")?.asString ?: return
        val fileData = message.get("fileData")?.asString ?: return
        val path = message.get("path")?.asString ?: "/sdcard/Download/"

        serviceScope.launch {
            // Save file implementation
            Log.d(TAG, "Receiving file: $fileName to $path")
        }
    }

    private fun handleSendFile(message: JsonObject) {
        // Handle outgoing file transfer
        val filePath = message.get("filePath")?.asString ?: return

        serviceScope.launch {
            // Read and send file implementation
            Log.d(TAG, "Sending file: $filePath")
        }
    }

    private fun scheduleReconnect() {
        if (!shouldReconnect) return

        reconnectJob?.cancel()
        reconnectJob = serviceScope.launch {
            delay(RECONNECT_DELAY)
            if (shouldReconnect && !isConnected) {
                connectToServer()
            }
        }
    }

    private fun disconnect() {
        shouldReconnect = false
        reconnectJob?.cancel()
        webSocket?.close(1000, "Disconnecting")
        webSocket = null
        isConnected = false
        serverAddress = null
        stopSelf()
    }

    private fun getScreenResolution(): String {
        val metrics = resources.displayMetrics
        return "${metrics.widthPixels}x${metrics.heightPixels}"
    }

    private fun getBatteryLevel(): Int {
        // Get battery level from BatteryManager
        return 100 // Placeholder
    }

    private fun getNetworkType(): String {
        // Get network type
        return "WiFi" // Placeholder
    }

    fun updateDeviceInfo() {
        if (!isConnected) return

        val deviceInfo = JsonObject().apply {
            addProperty("type", "device_info")
            add("info", JsonObject().apply {
                addProperty("battery", getBatteryLevel())
                addProperty("network", getNetworkType())
            })
        }

        webSocket?.send(gson.toJson(deviceInfo))
    }
}
