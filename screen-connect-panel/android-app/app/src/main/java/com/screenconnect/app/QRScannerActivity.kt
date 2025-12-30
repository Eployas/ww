package com.screenconnect.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.zxing.BarcodeFormat
import com.google.zxing.ResultPoint
import com.journeyapps.barcodescanner.BarcodeCallback
import com.journeyapps.barcodescanner.BarcodeResult
import com.journeyapps.barcodescanner.DecoratedBarcodeView
import com.journeyapps.barcodescanner.DefaultDecoderFactory
import com.screenconnect.app.databinding.ActivityQrScannerBinding
import org.json.JSONObject

/**
 * QR Scanner Activity
 * Scans QR codes to get server connection information
 */
class QRScannerActivity : AppCompatActivity() {

    private lateinit var binding: ActivityQrScannerBinding
    private lateinit var barcodeView: DecoratedBarcodeView

    private var isScanning = true

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            startScanning()
        } else {
            Toast.makeText(this, "Camera permission is required to scan QR codes", Toast.LENGTH_SHORT).show()
            finish()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        binding = ActivityQrScannerBinding.inflate(layoutInflater)
        setContentView(binding.root)

        barcodeView = binding.barcodeScanner

        setupUI()
        checkCameraPermission()
    }

    override fun onResume() {
        super.onResume()
        barcodeView.resume()
    }

    override fun onPause() {
        super.onPause()
        barcodeView.pause()
    }

    private fun setupUI() {
        binding.btnBack.setOnClickListener {
            finish()
        }

        binding.btnFlash.setOnClickListener {
            toggleFlash()
        }

        binding.tvInstruction.text = "Point camera at QR code shown on PC panel"
    }

    private fun checkCameraPermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED
        ) {
            startScanning()
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    private fun startScanning() {
        val formats = listOf(BarcodeFormat.QR_CODE)
        barcodeView.barcodeView.decoderFactory = DefaultDecoderFactory(formats)
        barcodeView.initializeFromIntent(intent)

        barcodeView.decodeContinuous(object : BarcodeCallback {
            override fun barcodeResult(result: BarcodeResult?) {
                if (!isScanning || result == null) return

                isScanning = false
                handleScanResult(result.text)
            }

            override fun possibleResultPoints(resultPoints: MutableList<ResultPoint>?) {
                // Not used
            }
        })
    }

    private fun handleScanResult(result: String) {
        try {
            val json = JSONObject(result)

            val host = json.optString("host", "")
            val port = json.optInt("port", 8080)
            val code = json.optString("code", "")
            val protocol = json.optString("protocol", "")

            if (protocol != "screenconnect") {
                showInvalidQRError()
                return
            }

            if (host.isEmpty()) {
                showInvalidQRError()
                return
            }

            // Valid QR code - navigate to connection activity
            val intent = Intent(this, ConnectionActivity::class.java).apply {
                putExtra("server_address", host)
                putExtra("server_port", port)
                putExtra("connection_code", code)
            }
            startActivity(intent)
            finish()

        } catch (e: Exception) {
            showInvalidQRError()
        }
    }

    private fun showInvalidQRError() {
        Toast.makeText(this, "Invalid QR code. Please scan the code from PC panel.", Toast.LENGTH_LONG).show()
        isScanning = true
    }

    private fun toggleFlash() {
        if (barcodeView.barcodeView.isTorchOn) {
            barcodeView.setTorchOff()
            binding.btnFlash.setImageResource(R.drawable.ic_flash_off)
        } else {
            barcodeView.setTorchOn()
            binding.btnFlash.setImageResource(R.drawable.ic_flash_on)
        }
    }
}
