# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.

# Keep Kotlin metadata
-keepattributes RuntimeVisibleAnnotations
-keep class kotlin.Metadata { *; }

# Keep Gson models
-keepattributes Signature
-keepattributes *Annotation*
-keep class com.google.gson.** { *; }
-keep class * extends com.google.gson.TypeAdapter
-keep class * implements com.google.gson.TypeAdapterFactory
-keep class * implements com.google.gson.JsonSerializer
-keep class * implements com.google.gson.JsonDeserializer

# Keep OkHttp
-dontwarn okhttp3.**
-dontwarn okio.**
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }

# Keep WebSocket listener
-keep class * extends okhttp3.WebSocketListener { *; }

# Keep model classes
-keep class com.screenconnect.app.models.** { *; }

# Keep service classes
-keep class com.screenconnect.app.services.** { *; }

# Zxing barcode scanner
-keep class com.journeyapps.** { *; }
-keep class com.google.zxing.** { *; }

# AndroidX
-keep class androidx.** { *; }
-keep interface androidx.** { *; }
