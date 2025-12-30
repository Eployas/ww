package com.screenconnect.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import com.screenconnect.app.databinding.ActivityMainBinding
import com.screenconnect.app.services.ConnectionService
import com.screenconnect.app.services.ScreenCaptureService
import com.screenconnect.app.utils.PreferenceManager
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Main Activity - Entry point of the application
 * Handles connection status display and navigation
 */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var preferenceManager: PreferenceManager

    private var isConnected = false

    private val permissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val allGranted = permissions.entries.all { it.value }
        if (allGranted) {
            checkOverlayPermission()
        } else {
            showPermissionDeniedMessage()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Initialize splash screen
        installSplashScreen()

        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        preferenceManager = PreferenceManager(this)

        setupUI()
        checkPermissions()
    }

    override fun onResume() {
        super.onResume()
        updateConnectionStatus()
    }

    private fun setupUI() {
        // Connect button
        binding.btnConnect.setOnClickListener {
            if (isConnected) {
                disconnectFromServer()
            } else {
                startActivity(Intent(this, ConnectionActivity::class.java))
            }
        }

        // QR Scanner button
        binding.btnScanQr.setOnClickListener {
            startActivity(Intent(this, QRScannerActivity::class.java))
        }

        // Settings button
        binding.btnSettings.setOnClickListener {
            startActivity(Intent(this, SettingsActivity::class.java))
        }

        // Device info
        binding.tvDeviceName.text = Build.MODEL
        binding.tvDeviceInfo.text = "Android ${Build.VERSION.RELEASE}"
    }

    private fun checkPermissions() {
        val permissions = mutableListOf<String>()

        // Camera permission for QR scanning
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED
        ) {
            permissions.add(Manifest.permission.CAMERA)
        }

        // Notification permission for Android 13+
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                permissions.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        if (permissions.isNotEmpty()) {
            permissionsLauncher.launch(permissions.toTypedArray())
        } else {
            checkOverlayPermission()
        }
    }

    private fun checkOverlayPermission() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(
                this,
                "Please enable overlay permission for touch input",
                Toast.LENGTH_LONG
            ).show()

            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            )
            startActivity(intent)
        }
    }

    private fun showPermissionDeniedMessage() {
        Toast.makeText(
            this,
            "Some permissions were denied. Some features may not work properly.",
            Toast.LENGTH_LONG
        ).show()
    }

    private fun updateConnectionStatus() {
        isConnected = ConnectionService.isConnected

        if (isConnected) {
            binding.statusIndicator.setBackgroundResource(R.drawable.status_connected)
            binding.tvStatus.text = "Connected"
            binding.tvServerInfo.text = ConnectionService.serverAddress ?: "Unknown server"
            binding.btnConnect.text = "Disconnect"
            binding.btnConnect.setBackgroundResource(R.drawable.btn_disconnect)
        } else {
            binding.statusIndicator.setBackgroundResource(R.drawable.status_disconnected)
            binding.tvStatus.text = "Not Connected"
            binding.tvServerInfo.text = "Tap Connect to start"
            binding.btnConnect.text = "Connect"
            binding.btnConnect.setBackgroundResource(R.drawable.btn_connect)
        }

        // Update streaming status
        val isStreaming = ScreenCaptureService.isStreaming
        binding.tvStreamStatus.text = if (isStreaming) "Streaming Active" else "Not Streaming"
    }

    private fun disconnectFromServer() {
        // Stop services
        stopService(Intent(this, ScreenCaptureService::class.java))
        stopService(Intent(this, ConnectionService::class.java))

        lifecycleScope.launch {
            delay(500)
            updateConnectionStatus()
            Toast.makeText(this@MainActivity, "Disconnected from server", Toast.LENGTH_SHORT).show()
        }
    }
}
