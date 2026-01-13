package com.screenconnect.app.services

import android.app.Service
import android.content.Intent
import android.os.IBinder
import android.util.Base64
import android.util.Log
import kotlinx.coroutines.*
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

/**
 * File Transfer Service
 * Handles file upload and download operations between PC and Android device
 */
class FileTransferService : Service() {

    companion object {
        private const val TAG = "FileTransferService"
    }

    private val serviceScope = CoroutineScope(Dispatchers.IO + Job())

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        serviceScope.cancel()
        super.onDestroy()
    }

    /**
     * List files in a directory
     */
    fun listFiles(path: String): List<FileInfo> {
        val directory = File(path)
        if (!directory.exists() || !directory.isDirectory) {
            return emptyList()
        }

        return directory.listFiles()?.map { file ->
            FileInfo(
                name = file.name,
                path = file.absolutePath,
                size = file.length(),
                isDirectory = file.isDirectory,
                lastModified = file.lastModified()
            )
        } ?: emptyList()
    }

    /**
     * Read file and encode to Base64
     */
    suspend fun readFile(filePath: String): String? = withContext(Dispatchers.IO) {
        try {
            val file = File(filePath)
            if (!file.exists()) return@withContext null

            val bytes = FileInputStream(file).use { it.readBytes() }
            Base64.encodeToString(bytes, Base64.NO_WRAP)
        } catch (e: Exception) {
            Log.e(TAG, "Error reading file: ${e.message}")
            null
        }
    }

    /**
     * Decode Base64 and write file
     */
    suspend fun writeFile(filePath: String, base64Data: String): Boolean = withContext(Dispatchers.IO) {
        try {
            val file = File(filePath)
            file.parentFile?.mkdirs()

            val bytes = Base64.decode(base64Data, Base64.DEFAULT)
            FileOutputStream(file).use { it.write(bytes) }

            true
        } catch (e: Exception) {
            Log.e(TAG, "Error writing file: ${e.message}")
            false
        }
    }

    /**
     * Delete file
     */
    fun deleteFile(filePath: String): Boolean {
        return try {
            File(filePath).delete()
        } catch (e: Exception) {
            Log.e(TAG, "Error deleting file: ${e.message}")
            false
        }
    }

    /**
     * Get file info
     */
    fun getFileInfo(filePath: String): FileInfo? {
        val file = File(filePath)
        if (!file.exists()) return null

        return FileInfo(
            name = file.name,
            path = file.absolutePath,
            size = file.length(),
            isDirectory = file.isDirectory,
            lastModified = file.lastModified()
        )
    }

    data class FileInfo(
        val name: String,
        val path: String,
        val size: Long,
        val isDirectory: Boolean,
        val lastModified: Long
    )
}
