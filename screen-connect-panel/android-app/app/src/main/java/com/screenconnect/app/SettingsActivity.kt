package com.screenconnect.app

import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.screenconnect.app.databinding.ActivitySettingsBinding
import com.screenconnect.app.utils.PreferenceManager

/**
 * Settings Activity
 * Allows users to configure app preferences
 */
class SettingsActivity : AppCompatActivity() {

    private lateinit var binding: ActivitySettingsBinding
    private lateinit var preferenceManager: PreferenceManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        binding = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        preferenceManager = PreferenceManager(this)

        setupUI()
        loadSettings()
    }

    private fun setupUI() {
        // Back button
        binding.btnBack.setOnClickListener {
            finish()
        }

        // Save button
        binding.btnSave.setOnClickListener {
            saveSettings()
        }

        // Reset button
        binding.btnReset.setOnClickListener {
            resetSettings()
        }

        // Setup quality spinner
        val qualities = arrayOf("Low (480p)", "Medium (720p)", "High (1080p)", "Ultra (Original)")
        val qualityAdapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, qualities)
        binding.spinnerQuality.adapter = qualityAdapter

        // Setup frame rate spinner
        val frameRates = arrayOf("15 FPS", "24 FPS", "30 FPS", "60 FPS")
        val fpsAdapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, frameRates)
        binding.spinnerFrameRate.adapter = fpsAdapter
    }

    private fun loadSettings() {
        // Connection settings
        binding.etDefaultServer.setText(preferenceManager.serverAddress)
        binding.etDefaultPort.setText(preferenceManager.serverPort.toString())
        binding.switchAutoConnect.isChecked = preferenceManager.autoConnect
        binding.switchRememberServer.isChecked = preferenceManager.rememberServer

        // Stream settings
        val qualityIndex = when (preferenceManager.streamQuality) {
            "low" -> 0
            "medium" -> 1
            "high" -> 2
            "ultra" -> 3
            else -> 2
        }
        binding.spinnerQuality.setSelection(qualityIndex)

        val fpsIndex = when (preferenceManager.frameRate) {
            15 -> 0
            24 -> 1
            30 -> 2
            60 -> 3
            else -> 2
        }
        binding.spinnerFrameRate.setSelection(fpsIndex)

        // Display settings
        binding.switchKeepScreenOn.isChecked = preferenceManager.keepScreenOn
        binding.switchShowNotification.isChecked = preferenceManager.showNotification

        // Security settings
        binding.switchRequireCode.isChecked = preferenceManager.requireConnectionCode
    }

    private fun saveSettings() {
        // Connection settings
        preferenceManager.serverAddress = binding.etDefaultServer.text.toString()
        preferenceManager.serverPort = try {
            binding.etDefaultPort.text.toString().toInt()
        } catch (e: NumberFormatException) {
            8080
        }
        preferenceManager.autoConnect = binding.switchAutoConnect.isChecked
        preferenceManager.rememberServer = binding.switchRememberServer.isChecked

        // Stream settings
        preferenceManager.streamQuality = when (binding.spinnerQuality.selectedItemPosition) {
            0 -> "low"
            1 -> "medium"
            2 -> "high"
            3 -> "ultra"
            else -> "high"
        }
        preferenceManager.frameRate = when (binding.spinnerFrameRate.selectedItemPosition) {
            0 -> 15
            1 -> 24
            2 -> 30
            3 -> 60
            else -> 30
        }

        // Display settings
        preferenceManager.keepScreenOn = binding.switchKeepScreenOn.isChecked
        preferenceManager.showNotification = binding.switchShowNotification.isChecked

        // Security settings
        preferenceManager.requireConnectionCode = binding.switchRequireCode.isChecked

        Toast.makeText(this, "Settings saved", Toast.LENGTH_SHORT).show()
        finish()
    }

    private fun resetSettings() {
        preferenceManager.resetToDefaults()
        loadSettings()
        Toast.makeText(this, "Settings reset to defaults", Toast.LENGTH_SHORT).show()
    }
}
