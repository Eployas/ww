# Screen Connect Panel

An advanced Android screen mirroring solution for PC. Connect your Android device to view and control its screen remotely from a professional desktop application.

## Features

### PC Panel Application
- **Professional Dark Theme UI** - Modern, sleek interface built with Electron.js
- **Real-time Screen Mirroring** - View Android device screens with low latency
- **Multi-device Support** - Connect and manage multiple Android devices simultaneously
- **Device Management** - View device info, battery level, connection status
- **QR Code Connection** - Easy device pairing via QR code scanning
- **Touch Input** - Control Android device remotely via mouse clicks
- **Screenshot & Recording** - Capture screenshots and record screen sessions
- **File Transfer** - Send and receive files between PC and Android
- **System Tray** - Runs in background with quick access menu
- **Cross-platform** - Works on Windows, macOS, and Linux

### Android Application
- **One-tap Connection** - Easy connection via QR code or manual entry
- **High-quality Streaming** - Multiple quality presets (Low/Medium/High/Ultra)
- **Adjustable Frame Rate** - 15/24/30/60 FPS options
- **Battery Optimized** - Efficient screen capture with minimal battery drain
- **Background Service** - Continues streaming even when app is minimized
- **Secure Connection** - Optional connection code authentication

## Project Structure

```
screen-connect-panel/
├── pc-panel/               # Electron.js PC application
│   ├── main.js            # Main process
│   ├── renderer.js        # Renderer process
│   ├── index.html         # Main UI
│   ├── styles.css         # Styling
│   └── package.json       # Dependencies
├── server/                 # WebSocket server
│   ├── index.js           # Server implementation
│   └── package.json       # Dependencies
├── android-app/           # Android application
│   ├── app/
│   │   └── src/main/
│   │       ├── java/      # Kotlin source files
│   │       ├── res/       # Android resources
│   │       └── AndroidManifest.xml
│   ├── build.gradle
│   └── settings.gradle
└── README.md
```

## Installation & Setup

### Prerequisites
- Node.js 16+ (for PC panel and server)
- Android Studio (for Android app development)
- Android device with Android 7.0+ (API 24+)

### PC Panel Setup

1. **Install dependencies:**
   ```bash
   cd screen-connect-panel/pc-panel
   npm install

   cd ../server
   npm install
   ```

2. **Start the server:**
   ```bash
   cd server
   npm start
   ```

3. **Run the PC panel:**
   ```bash
   cd pc-panel
   npm start
   ```

4. **Build for distribution:**
   ```bash
   cd pc-panel
   npm run build:win   # Windows
   npm run build:mac   # macOS
   npm run build:linux # Linux
   ```

### Android App Setup

1. **Open in Android Studio:**
   - Open Android Studio
   - Select "Open an existing project"
   - Navigate to `screen-connect-panel/android-app`

2. **Build the APK:**
   - Click Build > Build Bundle(s) / APK(s) > Build APK(s)
   - APK will be generated in `app/build/outputs/apk/`

3. **Install on device:**
   - Enable "Install from unknown sources" on your Android device
   - Transfer and install the APK

## Usage

### Connecting a Device

1. **Start the PC Panel** application on your computer
2. **Note the connection details** shown on the Dashboard:
   - Server Address (your PC's IP address)
   - Port (default: 8080)
   - Connection Code (optional security feature)

3. **On your Android device:**
   - Open the Screen Connect app
   - Either scan the QR code shown on PC, or
   - Enter the server address and port manually

4. **Grant permissions** when prompted:
   - Screen capture permission (required for streaming)
   - Overlay permission (optional, for touch input)

5. **Start streaming** - Your Android screen will appear in the PC panel

### Screen Controls

- **Mouse click** - Tap on Android device
- **Mouse drag** - Swipe gesture
- **Navigation buttons** - Back, Home, Recent apps
- **Screenshot** - Capture current screen
- **Record** - Start/stop screen recording
- **Quality** - Adjust stream quality in real-time

### File Transfer

1. Select the target device from the dropdown
2. Drag files to upload to the device
3. Browse device files and download to PC

## Configuration

### PC Panel Settings

| Setting | Description | Default |
|---------|-------------|---------|
| Server Port | WebSocket server port | 8080 |
| Auto-start Server | Start server on launch | true |
| Max Connections | Maximum simultaneous devices | 10 |
| Default Quality | Initial stream quality | High |
| Frame Rate | Target FPS | 30 |
| Require Auth | Require connection code | true |
| Connection Timeout | Auto-disconnect time | 300s |

### Android App Settings

| Setting | Description | Default |
|---------|-------------|---------|
| Default Server | Pre-filled server address | (empty) |
| Auto Connect | Connect on app launch | false |
| Remember Server | Save last connection | true |
| Stream Quality | Video quality preset | High |
| Frame Rate | Target FPS | 30 |
| Keep Screen On | Prevent sleep while streaming | true |

## Technical Details

### Communication Protocol

The system uses WebSocket for real-time bidirectional communication:

```
PC Panel <---> WebSocket Server <---> Android App
```

#### Message Types:

| Type | Direction | Description |
|------|-----------|-------------|
| register_panel | Panel → Server | Register PC client |
| register_device | Device → Server | Register Android device |
| device_connected | Server → Panel | Device connected notification |
| device_disconnected | Server → Panel | Device disconnected notification |
| start_stream | Panel → Device | Request screen stream |
| screen_frame | Device → Panel | Screen frame data (JPEG base64) |
| touch | Panel → Device | Touch input event |
| command | Panel → Device | Navigation command |

### Screen Capture

The Android app uses MediaProjection API for screen capture:
- Captures screen as RGBA bitmap
- Compresses to JPEG (configurable quality)
- Encodes to Base64 for transmission
- Sends via WebSocket to server
- Server relays to connected panel

## Security Considerations

- **Local Network Only** - By default, connections work only on local network
- **Connection Codes** - Optional 6-character codes for authentication
- **No Data Storage** - Screen data is not stored on the server
- **Clear Text** - WebSocket uses unencrypted connection (use on trusted networks)

For enhanced security, consider:
- Running behind a VPN
- Implementing TLS/WSS encryption
- Adding password authentication

## Troubleshooting

### Connection Issues

1. **Device can't connect:**
   - Ensure PC and Android are on the same network
   - Check firewall settings on PC
   - Verify correct IP address and port

2. **Screen not showing:**
   - Restart the Android app
   - Re-grant screen capture permission
   - Check quality settings

3. **High latency:**
   - Lower stream quality
   - Reduce frame rate
   - Check network bandwidth

### Build Issues

1. **Android build fails:**
   - Update Android Studio and Gradle
   - Sync project with Gradle files
   - Check SDK version compatibility

2. **Electron build fails:**
   - Clear node_modules and reinstall
   - Update Node.js to latest LTS
   - Check electron-builder configuration

## License

MIT License - See LICENSE file for details

## Contributing

Contributions are welcome! Please read the contributing guidelines before submitting pull requests.

## Support

For issues and feature requests, please use the GitHub issue tracker.
