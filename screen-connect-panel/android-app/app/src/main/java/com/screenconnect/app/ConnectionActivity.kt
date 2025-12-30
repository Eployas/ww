package com.screenconnect.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.screenconnect.app.databinding.ActivityConnectionBinding
import com.screenconnect.app.services.ConnectionService
import com.screenconnect.app.services.ScreenCaptureService
import com.screenconnect.app.utils.PreferenceManager

/**
 * Connection Activity
 * Handles server connection configuration and initiation
 */
class ConnectionActivity : AppCompatActivity() {

    private lateinit var binding: ActivityConnectionBinding
    private lateinit var preferenceManager: PreferenceManager
    private lateinit var mediaProjectionManager: MediaProjectionManager

    private var pendingServerAddress: String = ""
    private var pendingServerPort: Int = 8080
    private var pendingConnectionCode: String = ""

    private val mediaProjectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            startScreenCapture(result.resultCode, result.data!!)
        } else {
            Toast.makeText(this, "Screen capture permission denied", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        binding = ActivityConnectionBinding.inflate(layoutInflater)
        setContentView(binding.root)

        preferenceManager = PreferenceManager(this)
        mediaProjectionManager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager

        setupUI()
        loadSavedSettings()

        // Check for intent data (from QR scanner)
        handleIntentData()
    }

    private fun setupUI() {
        // Back button
        binding.btnBack.setOnClickListener {
            finish()
        }

        // Connect button
        binding.btnConnect.setOnClickListener {
            validateAndConnect()
        }

        // Scan QR button
        binding.btnScanQr.setOnClickListener {
            startActivity(Intent(this, QRScannerActivity::class.java))
            finish()
        }
    }

    private fun loadSavedSettings() {
        binding.etServerAddress.setText(preferenceManager.serverAddress)
        binding.etServerPort.setText(preferenceManager.serverPort.toString())
        binding.etConnectionCode.setText(preferenceManager.connectionCode)
        binding.switchRememberServer.isChecked = preferenceManager.rememberServer
    }

    private fun handleIntentData() {
        intent?.let {
            val address = it.getStringExtra("server_address")
            val port = it.getIntExtra("server_port", 8080)
            val code = it.getStringExtra("connection_code")

            if (!address.isNullOrEmpty()) {
                binding.etServerAddress.setText(address)
                binding.etServerPort.setText(port.toString())
                code?.let { c -> binding.etConnectionCode.setText(c) }
            }
        }
    }

    private fun validateAndConnect() {
        val address = binding.etServerAddress.text.toString().trim()
        val portStr = binding.etServerPort.text.toString().trim()
        val code = binding.etConnectionCode.text.toString().trim()

        // Validate input
        if (address.isEmpty()) {
            binding.etServerAddress.error = "Server address is required"
            return
        }

        val port = try {
            portStr.toInt()
        } catch (e: NumberFormatException) {
            binding.etServerPort.error = "Invalid port number"
            return
        }

        if (port < 1 || port > 65535) {
            binding.etServerPort.error = "Port must be between 1 and 65535"
            return
        }

        // Save settings if requested
        if (binding.switchRememberServer.isChecked) {
            preferenceManager.serverAddress = address
            preferenceManager.serverPort = port
            preferenceManager.connectionCode = code
            preferenceManager.rememberServer = true
        }

        // Store pending connection info
        pendingServerAddress = address
        pendingServerPort = port
        pendingConnectionCode = code

        // Request screen capture permission
        requestScreenCapturePermission()
    }

    private fun requestScreenCapturePermission() {
        val captureIntent = mediaProjectionManager.createScreenCaptureIntent()
        mediaProjectionLauncher.launch(captureIntent)
    }

    private fun startScreenCapture(resultCode: Int, data: Intent) {
        // Start Connection Service first
        val connectionIntent = Intent(this, ConnectionService::class.java).apply {
            putExtra("server_address", pendingServerAddress)
            putExtra("server_port", pendingServerPort)
            putExtra("connection_code", pendingConnectionCode)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(connectionIntent)
        } else {
            startService(connectionIntent)
        }

        // Start Screen Capture Service
        val captureIntent = Intent(this, ScreenCaptureService::class.java).apply {
            putExtra("result_code", resultCode)
            putExtra("data", data)
            putExtra("server_address", pendingServerAddress)
            putExtra("server_port", pendingServerPort)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(captureIntent)
        } else {
            startService(captureIntent)
        }

        Toast.makeText(this, "Connecting to server...", Toast.LENGTH_SHORT).show()

        // Return to main activity
        val mainIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        startActivity(mainIntent)
        finish()
    }
}
