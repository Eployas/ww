package com.screenconnect.app.services

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import com.screenconnect.app.MainActivity
import com.screenconnect.app.R
import com.screenconnect.app.ScreenConnectApp
import kotlinx.coroutines.*
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer

/**
 * Screen Capture Service
 * Captures device screen and streams to the connected PC panel
 */
class ScreenCaptureService : Service() {

    companion object {
        var isStreaming = false
            private set

        private const val NOTIFICATION_ID = 1001
        private const val VIRTUAL_DISPLAY_NAME = "ScreenConnect"
    }

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null

    private var screenWidth = 1080
    private var screenHeight = 1920
    private var screenDensity = 1

    private var quality = 80 // JPEG quality (1-100)
    private var scaleFactor = 1.0f // Scale factor for resolution
    private var frameRate = 30
    private var lastFrameTime = 0L

    private val handler = Handler(Looper.getMainLooper())
    private val serviceScope = CoroutineScope(Dispatchers.Default + Job())

    private var isCapturing = false

    override fun onCreate() {
        super.onCreate()
        getScreenMetrics()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        // Start foreground service
        startForeground(NOTIFICATION_ID, createNotification())

        val resultCode = intent.getIntExtra("result_code", -1)
        val data = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra("data", Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra("data")
        }

        if (resultCode != -1 && data != null) {
            startCapture(resultCode, data)
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        stopCapture()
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
            .setContentText("Screen mirroring is active")
            .setSmallIcon(R.drawable.ic_notification)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun getScreenMetrics() {
        val windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = windowManager.currentWindowMetrics.bounds
            screenWidth = bounds.width()
            screenHeight = bounds.height()
            screenDensity = resources.displayMetrics.densityDpi
        } else {
            @Suppress("DEPRECATION")
            windowManager.defaultDisplay.getRealMetrics(metrics)
            screenWidth = metrics.widthPixels
            screenHeight = metrics.heightPixels
            screenDensity = metrics.densityDpi
        }
    }

    private fun startCapture(resultCode: Int, data: Intent) {
        val projectionManager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager

        mediaProjection = projectionManager.getMediaProjection(resultCode, data)
        mediaProjection?.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                stopCapture()
            }
        }, handler)

        // Apply scaling
        val captureWidth = (screenWidth * scaleFactor).toInt()
        val captureHeight = (screenHeight * scaleFactor).toInt()

        // Create ImageReader
        imageReader = ImageReader.newInstance(
            captureWidth,
            captureHeight,
            PixelFormat.RGBA_8888,
            2
        )

        imageReader?.setOnImageAvailableListener({ reader ->
            processFrame(reader)
        }, handler)

        // Create VirtualDisplay
        virtualDisplay = mediaProjection?.createVirtualDisplay(
            VIRTUAL_DISPLAY_NAME,
            captureWidth,
            captureHeight,
            screenDensity,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader?.surface,
            null,
            handler
        )

        isCapturing = true
        isStreaming = true
    }

    private fun processFrame(reader: ImageReader) {
        if (!isCapturing) return

        // Limit frame rate
        val currentTime = System.currentTimeMillis()
        val frameInterval = 1000L / frameRate
        if (currentTime - lastFrameTime < frameInterval) {
            reader.acquireLatestImage()?.close()
            return
        }
        lastFrameTime = currentTime

        var image: Image? = null
        try {
            image = reader.acquireLatestImage() ?: return

            val planes = image.planes
            val buffer = planes[0].buffer
            val pixelStride = planes[0].pixelStride
            val rowStride = planes[0].rowStride
            val rowPadding = rowStride - pixelStride * image.width

            // Create bitmap
            val bitmap = Bitmap.createBitmap(
                image.width + rowPadding / pixelStride,
                image.height,
                Bitmap.Config.ARGB_8888
            )
            bitmap.copyPixelsFromBuffer(buffer)

            // Crop to actual size if needed
            val croppedBitmap = if (rowPadding > 0) {
                Bitmap.createBitmap(bitmap, 0, 0, image.width, image.height)
            } else {
                bitmap
            }

            // Compress and send
            serviceScope.launch {
                sendFrame(croppedBitmap)
                if (croppedBitmap != bitmap) {
                    bitmap.recycle()
                }
                croppedBitmap.recycle()
            }

        } catch (e: Exception) {
            e.printStackTrace()
        } finally {
            image?.close()
        }
    }

    private suspend fun sendFrame(bitmap: Bitmap) = withContext(Dispatchers.IO) {
        try {
            val outputStream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, outputStream)
            val frameData = outputStream.toByteArray()
            val base64Frame = Base64.encodeToString(frameData, Base64.NO_WRAP)

            // Send via ConnectionService
            ConnectionService.sendFrame(base64Frame, bitmap.width, bitmap.height, frameData.size)

        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun stopCapture() {
        isCapturing = false
        isStreaming = false

        virtualDisplay?.release()
        virtualDisplay = null

        imageReader?.close()
        imageReader = null

        mediaProjection?.stop()
        mediaProjection = null
    }

    fun setQuality(newQuality: String) {
        quality = when (newQuality) {
            "low" -> 40
            "medium" -> 60
            "high" -> 80
            "ultra" -> 95
            else -> 80
        }

        scaleFactor = when (newQuality) {
            "low" -> 0.5f
            "medium" -> 0.75f
            "high" -> 1.0f
            "ultra" -> 1.0f
            else -> 1.0f
        }
    }

    fun setFrameRate(fps: Int) {
        frameRate = fps.coerceIn(1, 60)
    }
}
