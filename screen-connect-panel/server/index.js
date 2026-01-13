/**
 * Screen Connect Server
 * WebSocket server for handling Android device connections and screen streaming
 */

const WebSocket = require('ws');
const express = require('express');
const http = require('http');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

// Configuration
const PORT = process.env.PORT || 8080;
const MAX_CONNECTIONS = process.env.MAX_CONNECTIONS || 50;

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Initialize WebSocket server
const wss = new WebSocket.Server({
    server,
    maxPayload: 50 * 1024 * 1024, // 50MB max payload for screen frames
    perMessageDeflate: {
        zlibDeflateOptions: {
            chunkSize: 1024,
            memLevel: 7,
            level: 3
        },
        zlibInflateOptions: {
            chunkSize: 10 * 1024
        },
        clientNoContextTakeover: true,
        serverNoContextTakeover: true,
        serverMaxWindowBits: 10,
        concurrencyLimit: 10,
        threshold: 1024
    }
});

// Store connections
const connections = {
    panels: new Map(),      // PC panels
    devices: new Map(),     // Android devices
    streams: new Map()      // Active streams (deviceId -> panelId)
};

// Connection codes for authentication
const connectionCodes = new Map();

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// REST API endpoints
app.get('/api/status', (req, res) => {
    res.json({
        status: 'running',
        connectedDevices: connections.devices.size,
        connectedPanels: connections.panels.size,
        activeStreams: connections.streams.size,
        uptime: process.uptime()
    });
});

app.get('/api/devices', (req, res) => {
    const devices = [];
    connections.devices.forEach((device, id) => {
        devices.push({
            id,
            name: device.info?.name || 'Unknown',
            model: device.info?.model || 'Android Device',
            connected: true
        });
    });
    res.json(devices);
});

app.post('/api/generate-code', (req, res) => {
    const code = generateConnectionCode();
    res.json({ code });
});

// Generate connection code
function generateConnectionCode() {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    connectionCodes.set(code, {
        created: Date.now(),
        expires: Date.now() + 300000 // 5 minutes
    });
    return code;
}

// Clean up expired codes
setInterval(() => {
    const now = Date.now();
    connectionCodes.forEach((value, key) => {
        if (value.expires < now) {
            connectionCodes.delete(key);
        }
    });
}, 60000);

// WebSocket connection handler
wss.on('connection', (ws, req) => {
    const connectionId = uuidv4();
    console.log(`New connection: ${connectionId}`);

    ws.id = connectionId;
    ws.isAlive = true;
    ws.type = null;

    // Handle pong for heartbeat
    ws.on('pong', () => {
        ws.isAlive = true;
    });

    // Handle messages
    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            handleMessage(ws, message);
        } catch (error) {
            console.error('Failed to parse message:', error);
            sendError(ws, 'Invalid message format');
        }
    });

    // Handle close
    ws.on('close', () => {
        handleDisconnect(ws);
    });

    // Handle errors
    ws.on('error', (error) => {
        console.error(`Connection error (${ws.id}):`, error);
        handleDisconnect(ws);
    });
});

// Message handler
function handleMessage(ws, message) {
    switch (message.type) {
        // Panel registration
        case 'register_panel':
            registerPanel(ws, message);
            break;

        // Device registration
        case 'register_device':
            registerDevice(ws, message);
            break;

        // Request device list
        case 'request_device_list':
            sendDeviceList(ws);
            break;

        // Start screen stream
        case 'start_stream':
            startStream(ws, message);
            break;

        // Stop screen stream
        case 'stop_stream':
            stopStream(ws, message);
            break;

        // Screen frame from device
        case 'screen_frame':
            relayScreenFrame(ws, message);
            break;

        // Set stream quality
        case 'set_quality':
            setStreamQuality(ws, message);
            break;

        // Touch/input events
        case 'touch':
        case 'command':
            relayCommand(ws, message);
            break;

        // Disconnect device
        case 'disconnect_device':
            disconnectDevice(message.deviceId);
            break;

        // Disconnect all devices
        case 'disconnect_all':
            disconnectAllDevices();
            break;

        // File operations
        case 'list_files':
            requestFileList(ws, message);
            break;

        case 'file_list':
            relayFileList(ws, message);
            break;

        case 'upload_file':
            handleFileUpload(ws, message);
            break;

        case 'download_file':
            handleFileDownload(ws, message);
            break;

        // Device info update
        case 'device_info':
            updateDeviceInfo(ws, message);
            break;

        // Heartbeat
        case 'ping':
            ws.send(JSON.stringify({ type: 'pong' }));
            break;

        default:
            console.log('Unknown message type:', message.type);
    }
}

// Register panel (PC client)
function registerPanel(ws, message) {
    ws.type = 'panel';
    ws.panelId = message.id || ws.id;

    connections.panels.set(ws.panelId, ws);
    console.log(`Panel registered: ${ws.panelId}`);

    // Send current device list
    sendDeviceList(ws);

    // Notify panel of successful registration
    ws.send(JSON.stringify({
        type: 'registered',
        panelId: ws.panelId
    }));
}

// Register device (Android)
function registerDevice(ws, message) {
    ws.type = 'device';
    ws.deviceId = message.deviceId || ws.id;
    ws.info = {
        name: message.name || 'Android Device',
        model: message.model || 'Unknown Model',
        androidVersion: message.androidVersion || 'Unknown',
        resolution: message.resolution || '1920x1080',
        battery: message.battery || 100,
        network: message.network || 'WiFi'
    };

    connections.devices.set(ws.deviceId, ws);
    console.log(`Device registered: ${ws.deviceId} (${ws.info.name})`);

    // Notify all panels
    broadcastToPanels({
        type: 'device_connected',
        device: {
            id: ws.deviceId,
            ...ws.info
        }
    });

    // Confirm registration to device
    ws.send(JSON.stringify({
        type: 'registered',
        deviceId: ws.deviceId
    }));
}

// Send device list to panel
function sendDeviceList(ws) {
    const devices = [];
    connections.devices.forEach((device, id) => {
        devices.push({
            id,
            ...device.info,
            streaming: connections.streams.has(id)
        });
    });

    ws.send(JSON.stringify({
        type: 'device_list',
        devices
    }));
}

// Start screen stream
function startStream(ws, message) {
    const { deviceId, quality } = message;
    const device = connections.devices.get(deviceId);

    if (!device) {
        sendError(ws, 'Device not found');
        return;
    }

    // Store stream mapping
    connections.streams.set(deviceId, ws.panelId || ws.id);

    // Request stream from device
    device.send(JSON.stringify({
        type: 'start_stream',
        quality: quality || 'high',
        panelId: ws.panelId || ws.id
    }));

    console.log(`Stream started: ${deviceId} -> ${ws.panelId || ws.id}`);

    // Update device status for all panels
    broadcastToPanels({
        type: 'device_streaming',
        deviceId,
        streaming: true
    });
}

// Stop screen stream
function stopStream(ws, message) {
    const { deviceId } = message;
    const device = connections.devices.get(deviceId);

    if (device) {
        device.send(JSON.stringify({
            type: 'stop_stream'
        }));
    }

    connections.streams.delete(deviceId);
    console.log(`Stream stopped: ${deviceId}`);

    // Update device status for all panels
    broadcastToPanels({
        type: 'device_streaming',
        deviceId,
        streaming: false
    });
}

// Relay screen frame to panel
function relayScreenFrame(ws, message) {
    const panelId = connections.streams.get(ws.deviceId);
    if (!panelId) return;

    const panel = connections.panels.get(panelId);
    if (panel && panel.readyState === WebSocket.OPEN) {
        panel.send(JSON.stringify({
            type: 'screen_frame',
            deviceId: ws.deviceId,
            frame: message.frame,
            width: message.width,
            height: message.height,
            size: message.size || 0
        }));
    }
}

// Set stream quality
function setStreamQuality(ws, message) {
    const { deviceId, quality } = message;
    const device = connections.devices.get(deviceId);

    if (device) {
        device.send(JSON.stringify({
            type: 'set_quality',
            quality
        }));
    }
}

// Relay command to device
function relayCommand(ws, message) {
    const { deviceId } = message;
    const device = connections.devices.get(deviceId);

    if (device) {
        device.send(JSON.stringify(message));
    }
}

// Disconnect specific device
function disconnectDevice(deviceId) {
    const device = connections.devices.get(deviceId);
    if (device) {
        device.send(JSON.stringify({
            type: 'disconnect'
        }));
        device.close();
    }
}

// Disconnect all devices
function disconnectAllDevices() {
    connections.devices.forEach((device, id) => {
        device.send(JSON.stringify({
            type: 'disconnect'
        }));
        device.close();
    });
}

// Request file list from device
function requestFileList(ws, message) {
    const { deviceId, path } = message;
    const device = connections.devices.get(deviceId);

    if (device) {
        device.send(JSON.stringify({
            type: 'list_files',
            path: path || '/',
            requestId: message.requestId || uuidv4()
        }));
    }
}

// Relay file list to panel
function relayFileList(ws, message) {
    const panelId = message.panelId;
    const panel = connections.panels.get(panelId);

    if (panel) {
        panel.send(JSON.stringify({
            type: 'file_list',
            deviceId: ws.deviceId,
            files: message.files,
            path: message.path
        }));
    } else {
        // Broadcast to all panels if no specific panel
        broadcastToPanels({
            type: 'file_list',
            deviceId: ws.deviceId,
            files: message.files,
            path: message.path
        });
    }
}

// Handle file upload request
function handleFileUpload(ws, message) {
    const { deviceId, fileName, fileData, path } = message;
    const device = connections.devices.get(deviceId);

    if (device) {
        device.send(JSON.stringify({
            type: 'receive_file',
            fileName,
            fileData,
            path: path || '/sdcard/Download/'
        }));
    }
}

// Handle file download request
function handleFileDownload(ws, message) {
    const { deviceId, filePath } = message;
    const device = connections.devices.get(deviceId);

    if (device) {
        device.send(JSON.stringify({
            type: 'send_file',
            filePath,
            panelId: ws.panelId || ws.id
        }));
    }
}

// Update device info
function updateDeviceInfo(ws, message) {
    if (ws.type !== 'device') return;

    ws.info = { ...ws.info, ...message.info };

    broadcastToPanels({
        type: 'device_info',
        deviceId: ws.deviceId,
        info: ws.info
    });
}

// Handle disconnect
function handleDisconnect(ws) {
    if (ws.type === 'panel') {
        connections.panels.delete(ws.panelId);
        console.log(`Panel disconnected: ${ws.panelId}`);

        // Stop any streams to this panel
        connections.streams.forEach((panelId, deviceId) => {
            if (panelId === ws.panelId) {
                connections.streams.delete(deviceId);
                const device = connections.devices.get(deviceId);
                if (device) {
                    device.send(JSON.stringify({ type: 'stop_stream' }));
                }
            }
        });
    } else if (ws.type === 'device') {
        connections.devices.delete(ws.deviceId);
        connections.streams.delete(ws.deviceId);
        console.log(`Device disconnected: ${ws.deviceId}`);

        broadcastToPanels({
            type: 'device_disconnected',
            deviceId: ws.deviceId
        });
    }
}

// Broadcast to all panels
function broadcastToPanels(message) {
    const data = JSON.stringify(message);
    connections.panels.forEach((panel) => {
        if (panel.readyState === WebSocket.OPEN) {
            panel.send(data);
        }
    });
}

// Send error message
function sendError(ws, error) {
    ws.send(JSON.stringify({
        type: 'error',
        message: error
    }));
}

// Heartbeat to detect dead connections
const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
        if (ws.isAlive === false) {
            handleDisconnect(ws);
            return ws.terminate();
        }

        ws.isAlive = false;
        ws.ping();
    });
}, 30000);

// Cleanup on server close
wss.on('close', () => {
    clearInterval(heartbeatInterval);
});

// Start server
server.listen(PORT, '0.0.0.0', () => {
    console.log('====================================');
    console.log('   Screen Connect Server Started');
    console.log('====================================');
    console.log(`WebSocket Server: ws://0.0.0.0:${PORT}`);
    console.log(`HTTP Server: http://0.0.0.0:${PORT}`);
    console.log(`Max Connections: ${MAX_CONNECTIONS}`);
    console.log('====================================');
});

// Handle process signals
process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    wss.close();
    server.close();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\nShutting down server...');
    wss.close();
    server.close();
    process.exit(0);
});

module.exports = { app, server, wss };
