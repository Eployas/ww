// Screen Connect Panel - Renderer Process
const { ipcRenderer } = require('electron');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');

// Application State
const state = {
    devices: new Map(),
    selectedDevice: null,
    serverRunning: false,
    serverInfo: null,
    connectionCode: null,
    logs: [],
    activities: [],
    startTime: null,
    dataTransferred: 0,
    activeStreams: 0,
    socket: null
};

// DOM Elements
const elements = {
    serverStatus: document.getElementById('server-status'),
    connectedDevices: document.getElementById('connected-devices'),
    activeStreams: document.getElementById('active-streams'),
    dataTransferred: document.getElementById('data-transferred'),
    uptime: document.getElementById('uptime'),
    serverAddress: document.getElementById('server-address'),
    serverPort: document.getElementById('server-port'),
    connectionCode: document.getElementById('connection-code'),
    qrCode: document.getElementById('qr-code'),
    deviceCountBadge: document.getElementById('device-count-badge'),
    devicesGrid: document.getElementById('devices-grid'),
    activityList: document.getElementById('activity-list'),
    logsContainer: document.getElementById('logs-container'),
    screenCanvas: document.getElementById('screen-canvas'),
    screenContainer: document.getElementById('screen-container'),
    screenDeviceSelect: document.getElementById('screen-device-select'),
    fileDeviceSelect: document.getElementById('file-device-select')
};

// Initialize Application
async function init() {
    console.log('Initializing Screen Connect Panel...');

    // Load settings
    await loadSettings();

    // Get server info
    await updateServerInfo();

    // Generate connection code
    generateConnectionCode();

    // Setup event listeners
    setupEventListeners();

    // Setup navigation
    setupNavigation();

    // Setup IPC listeners
    setupIPC();

    // Start uptime counter
    startUptimeCounter();

    // Connect to WebSocket server
    connectToServer();

    // Log initialization
    addLog('info', 'Screen Connect Panel initialized');
}

// Settings Management
async function loadSettings() {
    try {
        const settings = await ipcRenderer.invoke('get-settings');
        document.getElementById('setting-port').value = settings.serverPort || 8080;
        document.getElementById('setting-autostart').checked = settings.autoStart !== false;
        document.getElementById('setting-max-connections').value = settings.maxDevices || 10;
        document.getElementById('setting-quality').value = settings.quality || 'high';
        document.getElementById('setting-framerate').value = settings.frameRate || 30;
        document.getElementById('setting-auth').checked = settings.requireAuth !== false;
        document.getElementById('setting-timeout').value = settings.connectionTimeout || 300;
        document.getElementById('setting-darkmode').checked = settings.darkMode !== false;
        document.getElementById('setting-notifications').checked = settings.notifications !== false;
    } catch (error) {
        console.error('Failed to load settings:', error);
    }
}

async function saveSettings() {
    try {
        const settings = {
            serverPort: parseInt(document.getElementById('setting-port').value),
            autoStart: document.getElementById('setting-autostart').checked,
            maxDevices: parseInt(document.getElementById('setting-max-connections').value),
            quality: document.getElementById('setting-quality').value,
            frameRate: parseInt(document.getElementById('setting-framerate').value),
            requireAuth: document.getElementById('setting-auth').checked,
            connectionTimeout: parseInt(document.getElementById('setting-timeout').value),
            darkMode: document.getElementById('setting-darkmode').checked,
            notifications: document.getElementById('setting-notifications').checked
        };

        await ipcRenderer.invoke('save-settings', settings);
        showToast('success', 'Settings Saved', 'Your settings have been saved successfully');
        addLog('info', 'Settings updated');
    } catch (error) {
        console.error('Failed to save settings:', error);
        showToast('error', 'Error', 'Failed to save settings');
    }
}

function resetSettings() {
    document.getElementById('setting-port').value = 8080;
    document.getElementById('setting-autostart').checked = true;
    document.getElementById('setting-max-connections').value = 10;
    document.getElementById('setting-quality').value = 'high';
    document.getElementById('setting-framerate').value = 30;
    document.getElementById('setting-auth').checked = true;
    document.getElementById('setting-timeout').value = 300;
    document.getElementById('setting-darkmode').checked = true;
    document.getElementById('setting-notifications').checked = true;
    showToast('info', 'Settings Reset', 'Settings have been reset to defaults');
}

// Server Connection
async function updateServerInfo() {
    try {
        state.serverInfo = await ipcRenderer.invoke('get-server-info');
        const addresses = state.serverInfo.addresses;

        if (addresses.length > 0) {
            elements.serverAddress.textContent = addresses[0];
        } else {
            elements.serverAddress.textContent = '127.0.0.1';
        }

        elements.serverPort.textContent = state.serverInfo.port;

        // Generate QR code
        generateQRCode();
    } catch (error) {
        console.error('Failed to get server info:', error);
    }
}

function generateConnectionCode() {
    state.connectionCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    elements.connectionCode.textContent = state.connectionCode;
}

async function generateQRCode() {
    if (!state.serverInfo) return;

    const connectionData = {
        host: elements.serverAddress.textContent,
        port: state.serverInfo.port,
        code: state.connectionCode,
        protocol: 'screenconnect'
    };

    try {
        const qrDataUrl = await QRCode.toDataURL(JSON.stringify(connectionData), {
            width: 160,
            margin: 2,
            color: {
                dark: '#000000',
                light: '#ffffff'
            }
        });

        elements.qrCode.innerHTML = `<img src="${qrDataUrl}" alt="QR Code">`;
    } catch (error) {
        console.error('Failed to generate QR code:', error);
    }
}

function refreshConnectionInfo() {
    generateConnectionCode();
    updateServerInfo();
    showToast('info', 'Refreshed', 'Connection info has been refreshed');
}

function copyConnectionInfo() {
    const info = `Server: ${elements.serverAddress.textContent}:${elements.serverPort.textContent}\nCode: ${state.connectionCode}`;
    navigator.clipboard.writeText(info).then(() => {
        showToast('success', 'Copied', 'Connection info copied to clipboard');
    });
}

// WebSocket Connection
function connectToServer() {
    const port = state.serverInfo?.port || 8080;

    try {
        // Use native WebSocket for simplicity
        state.socket = new WebSocket(`ws://localhost:${port}`);

        state.socket.onopen = () => {
            console.log('Connected to server');
            updateServerStatus(true);
            addLog('success', 'Connected to WebSocket server');

            // Register as panel
            state.socket.send(JSON.stringify({
                type: 'register_panel',
                id: uuidv4()
            }));
        };

        state.socket.onmessage = (event) => {
            handleServerMessage(JSON.parse(event.data));
        };

        state.socket.onclose = () => {
            console.log('Disconnected from server');
            updateServerStatus(false);
            addLog('warning', 'Disconnected from WebSocket server');

            // Retry connection after 5 seconds
            setTimeout(connectToServer, 5000);
        };

        state.socket.onerror = (error) => {
            console.error('WebSocket error:', error);
            addLog('error', 'WebSocket connection error');
        };
    } catch (error) {
        console.error('Failed to connect:', error);
        setTimeout(connectToServer, 5000);
    }
}

function handleServerMessage(message) {
    switch (message.type) {
        case 'device_connected':
            handleDeviceConnected(message.device);
            break;
        case 'device_disconnected':
            handleDeviceDisconnected(message.deviceId);
            break;
        case 'screen_frame':
            handleScreenFrame(message);
            break;
        case 'device_list':
            handleDeviceList(message.devices);
            break;
        case 'file_list':
            handleFileList(message);
            break;
        case 'transfer_progress':
            handleTransferProgress(message);
            break;
        case 'device_info':
            handleDeviceInfo(message);
            break;
        default:
            console.log('Unknown message type:', message.type);
    }
}

// Device Management
function handleDeviceConnected(device) {
    state.devices.set(device.id, device);
    updateDevicesList();
    updateDeviceSelects();
    updateStats();
    addActivity('connect', `${device.name} connected`, device.model);
    addLog('success', `Device connected: ${device.name} (${device.id})`);

    if (document.getElementById('setting-notifications').checked) {
        showToast('success', 'Device Connected', `${device.name} has connected`);
    }
}

function handleDeviceDisconnected(deviceId) {
    const device = state.devices.get(deviceId);
    if (device) {
        state.devices.delete(deviceId);
        updateDevicesList();
        updateDeviceSelects();
        updateStats();
        addActivity('disconnect', `${device.name} disconnected`);
        addLog('info', `Device disconnected: ${device.name}`);

        if (document.getElementById('setting-notifications').checked) {
            showToast('info', 'Device Disconnected', `${device.name} has disconnected`);
        }
    }
}

function handleDeviceList(devices) {
    state.devices.clear();
    devices.forEach(device => {
        state.devices.set(device.id, device);
    });
    updateDevicesList();
    updateDeviceSelects();
    updateStats();
}

function updateDevicesList() {
    const grid = elements.devicesGrid;
    const count = state.devices.size;

    elements.deviceCountBadge.textContent = count;
    elements.connectedDevices.textContent = count;

    if (count === 0) {
        grid.innerHTML = `
            <div class="no-devices">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
                    <line x1="12" y1="18" x2="12" y2="18"/>
                </svg>
                <h3>No Devices Connected</h3>
                <p>Install the APK on your Android device and connect to this server</p>
                <button class="btn btn-primary" onclick="showSection('dashboard')">
                    View Connection Info
                </button>
            </div>
        `;
        return;
    }

    grid.innerHTML = '';
    state.devices.forEach((device, id) => {
        grid.appendChild(createDeviceCard(device));
    });
}

function createDeviceCard(device) {
    const card = document.createElement('div');
    card.className = 'device-card';
    card.dataset.id = device.id;

    const isStreaming = device.streaming || false;

    card.innerHTML = `
        <div class="device-header">
            <div class="device-avatar">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="5" y="2" width="14" height="20" rx="2" ry="2"/>
                    <line x1="12" y1="18" x2="12" y2="18"/>
                </svg>
            </div>
            <div class="device-info">
                <h3>${device.name || 'Unknown Device'}</h3>
                <p>${device.model || 'Android Device'}</p>
            </div>
        </div>
        <div class="device-status ${isStreaming ? 'streaming' : 'connected'}">
            <span class="status-dot ${isStreaming ? '' : 'online'}"></span>
            ${isStreaming ? 'Streaming' : 'Connected'}
        </div>
        <div class="device-stats">
            <div class="device-stat">
                <div class="device-stat-label">Resolution</div>
                <div class="device-stat-value">${device.resolution || '1920x1080'}</div>
            </div>
            <div class="device-stat">
                <div class="device-stat-label">Android</div>
                <div class="device-stat-value">${device.androidVersion || '11'}</div>
            </div>
            <div class="device-stat">
                <div class="device-stat-label">Battery</div>
                <div class="device-stat-value">${device.battery || 100}%</div>
            </div>
            <div class="device-stat">
                <div class="device-stat-label">Network</div>
                <div class="device-stat-value">${device.network || 'WiFi'}</div>
            </div>
        </div>
        <div class="device-actions">
            <button class="btn btn-primary btn-sm" onclick="viewDevice('${device.id}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                    <line x1="8" y1="21" x2="16" y2="21"/>
                    <line x1="12" y1="17" x2="12" y2="21"/>
                </svg>
                View
            </button>
            <button class="btn btn-danger btn-sm" onclick="disconnectDevice('${device.id}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
                Disconnect
            </button>
        </div>
    `;

    return card;
}

function updateDeviceSelects() {
    const options = ['<option value="">-- Select a device --</option>'];

    state.devices.forEach((device, id) => {
        options.push(`<option value="${id}">${device.name || 'Unknown'} (${device.model || 'Device'})</option>`);
    });

    const optionsHtml = options.join('');
    elements.screenDeviceSelect.innerHTML = optionsHtml;
    elements.fileDeviceSelect.innerHTML = optionsHtml;
}

function viewDevice(deviceId) {
    elements.screenDeviceSelect.value = deviceId;
    showSection('screen-view');
    startScreenStream(deviceId);
}

function disconnectDevice(deviceId) {
    if (state.socket && state.socket.readyState === WebSocket.OPEN) {
        state.socket.send(JSON.stringify({
            type: 'disconnect_device',
            deviceId: deviceId
        }));
    }
}

function disconnectAll() {
    if (state.socket && state.socket.readyState === WebSocket.OPEN) {
        state.socket.send(JSON.stringify({
            type: 'disconnect_all'
        }));
    }
    showToast('info', 'Disconnecting', 'Disconnecting all devices...');
}

function refreshDevices() {
    if (state.socket && state.socket.readyState === WebSocket.OPEN) {
        state.socket.send(JSON.stringify({
            type: 'request_device_list'
        }));
    }
    showToast('info', 'Refreshing', 'Refreshing device list...');
}

// Screen Streaming
function startScreenStream(deviceId) {
    if (!deviceId) return;

    state.selectedDevice = deviceId;

    if (state.socket && state.socket.readyState === WebSocket.OPEN) {
        state.socket.send(JSON.stringify({
            type: 'start_stream',
            deviceId: deviceId,
            quality: document.getElementById('stream-quality').value
        }));

        elements.screenCanvas.style.display = 'block';
        document.querySelector('.no-screen').style.display = 'none';
        addLog('info', `Started screen stream for device: ${deviceId}`);
    }
}

function handleScreenFrame(message) {
    if (message.deviceId !== state.selectedDevice) return;

    const canvas = elements.screenCanvas;
    const ctx = canvas.getContext('2d');

    // Decode and draw frame
    const img = new Image();
    img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Update data transferred
        state.dataTransferred += message.size || 0;
        updateStats();
    };
    img.src = 'data:image/jpeg;base64,' + message.frame;
}

// Screen Controls
function setupScreenControls() {
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
        elements.screenContainer.requestFullscreen();
    });

    document.getElementById('btn-screenshot').addEventListener('click', () => {
        takeScreenshot();
    });

    document.getElementById('btn-record').addEventListener('click', function() {
        this.classList.toggle('active');
        toggleRecording();
    });

    // Navigation buttons
    ['back', 'home', 'recent'].forEach(action => {
        document.getElementById(`btn-${action}`).addEventListener('click', () => {
            sendCommand(action);
        });
    });

    // Quality change
    document.getElementById('stream-quality').addEventListener('change', (e) => {
        if (state.selectedDevice && state.socket) {
            state.socket.send(JSON.stringify({
                type: 'set_quality',
                deviceId: state.selectedDevice,
                quality: e.target.value
            }));
        }
    });

    // Screen device select change
    elements.screenDeviceSelect.addEventListener('change', (e) => {
        if (e.target.value) {
            startScreenStream(e.target.value);
        } else {
            stopScreenStream();
        }
    });

    // Canvas click for touch input
    elements.screenCanvas.addEventListener('click', (e) => {
        sendTouch(e, 'tap');
    });

    elements.screenCanvas.addEventListener('mousedown', (e) => {
        sendTouch(e, 'down');
    });

    elements.screenCanvas.addEventListener('mouseup', (e) => {
        sendTouch(e, 'up');
    });

    elements.screenCanvas.addEventListener('mousemove', (e) => {
        if (e.buttons === 1) {
            sendTouch(e, 'move');
        }
    });
}

function sendCommand(command) {
    if (!state.selectedDevice || !state.socket) return;

    state.socket.send(JSON.stringify({
        type: 'command',
        deviceId: state.selectedDevice,
        command: command
    }));
}

function sendTouch(event, action) {
    if (!state.selectedDevice || !state.socket) return;

    const canvas = elements.screenCanvas;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;

    state.socket.send(JSON.stringify({
        type: 'touch',
        deviceId: state.selectedDevice,
        action: action,
        x: x,
        y: y
    }));
}

function takeScreenshot() {
    const canvas = elements.screenCanvas;
    const link = document.createElement('a');
    link.download = `screenshot_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('success', 'Screenshot Saved', 'Screenshot has been downloaded');
}

function toggleRecording() {
    // Recording implementation would go here
    showToast('info', 'Recording', 'Recording feature coming soon');
}

function stopScreenStream() {
    if (state.selectedDevice && state.socket) {
        state.socket.send(JSON.stringify({
            type: 'stop_stream',
            deviceId: state.selectedDevice
        }));
    }
    state.selectedDevice = null;
    elements.screenCanvas.style.display = 'none';
    document.querySelector('.no-screen').style.display = 'flex';
}

// File Transfer
function setupFileTransfer() {
    const dropZone = document.getElementById('upload-drop-zone');
    const fileInput = document.getElementById('file-input');

    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        handleFileUpload(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => {
        handleFileUpload(e.target.files);
    });
}

function handleFileUpload(files) {
    const deviceId = elements.fileDeviceSelect.value;
    if (!deviceId) {
        showToast('warning', 'No Device', 'Please select a device first');
        return;
    }

    Array.from(files).forEach(file => {
        addToUploadQueue(file, deviceId);
    });
}

function addToUploadQueue(file, deviceId) {
    const queue = document.getElementById('upload-queue');
    const item = document.createElement('div');
    item.className = 'transfer-item';
    item.id = `upload-${Date.now()}`;

    item.innerHTML = `
        <div class="transfer-item-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
                <polyline points="14,2 14,8 20,8"/>
            </svg>
        </div>
        <div class="transfer-item-info">
            <div class="transfer-item-name">${file.name}</div>
            <div class="transfer-progress">
                <div class="transfer-progress-bar" style="width: 0%"></div>
            </div>
        </div>
    `;

    queue.appendChild(item);

    // Simulate upload (actual implementation would send via WebSocket)
    simulateUpload(item.id, file, deviceId);
}

function simulateUpload(itemId, file, deviceId) {
    const progressBar = document.querySelector(`#${itemId} .transfer-progress-bar`);
    let progress = 0;

    const interval = setInterval(() => {
        progress += 10;
        progressBar.style.width = progress + '%';

        if (progress >= 100) {
            clearInterval(interval);
            showToast('success', 'Upload Complete', `${file.name} uploaded successfully`);

            setTimeout(() => {
                document.getElementById(itemId)?.remove();
            }, 2000);
        }
    }, 200);
}

function refreshDeviceFiles() {
    const deviceId = elements.fileDeviceSelect.value;
    if (!deviceId) {
        showToast('warning', 'No Device', 'Please select a device first');
        return;
    }

    if (state.socket && state.socket.readyState === WebSocket.OPEN) {
        state.socket.send(JSON.stringify({
            type: 'list_files',
            deviceId: deviceId,
            path: '/'
        }));
    }
}

function handleFileList(message) {
    const fileList = document.getElementById('device-file-list');
    const files = message.files || [];

    if (files.length === 0) {
        fileList.innerHTML = '<p class="placeholder">No files found</p>';
        return;
    }

    fileList.innerHTML = files.map(file => `
        <div class="file-item" data-path="${file.path}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                ${file.isDirectory ?
                    '<path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>' :
                    '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/>'
                }
            </svg>
            <span>${file.name}</span>
            <span class="file-size">${file.isDirectory ? '' : formatFileSize(file.size)}</span>
        </div>
    `).join('');
}

function handleTransferProgress(message) {
    // Handle transfer progress updates
}

function handleDeviceInfo(message) {
    const device = state.devices.get(message.deviceId);
    if (device) {
        Object.assign(device, message.info);
        updateDevicesList();
    }
}

// UI Utilities
function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });

    document.getElementById(sectionId).classList.add('active');
    document.querySelector(`[data-section="${sectionId}"]`).classList.add('active');
}

function setupNavigation() {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;
            if (section) {
                showSection(section);
            }
        });
    });
}

function updateServerStatus(online) {
    state.serverRunning = online;
    const statusDot = elements.serverStatus.querySelector('.status-dot');
    const statusText = elements.serverStatus.querySelector('.status-text');

    if (online) {
        statusDot.classList.add('online');
        statusDot.classList.remove('offline');
        statusText.textContent = 'Server Online';
        state.startTime = new Date();
    } else {
        statusDot.classList.remove('online');
        statusDot.classList.add('offline');
        statusText.textContent = 'Server Offline';
    }
}

function updateStats() {
    elements.connectedDevices.textContent = state.devices.size;
    elements.activeStreams.textContent = state.activeStreams;
    elements.dataTransferred.textContent = formatFileSize(state.dataTransferred);
}

function startUptimeCounter() {
    setInterval(() => {
        if (state.startTime) {
            const elapsed = Math.floor((new Date() - state.startTime) / 1000);
            const hours = Math.floor(elapsed / 3600).toString().padStart(2, '0');
            const minutes = Math.floor((elapsed % 3600) / 60).toString().padStart(2, '0');
            const seconds = (elapsed % 60).toString().padStart(2, '0');
            elements.uptime.textContent = `${hours}:${minutes}:${seconds}`;
        }
    }, 1000);
}

// Activity & Logs
function addActivity(type, title, subtitle = '') {
    const activity = {
        type,
        title,
        subtitle,
        time: new Date()
    };

    state.activities.unshift(activity);
    if (state.activities.length > 50) {
        state.activities.pop();
    }

    renderActivities();
}

function renderActivities() {
    if (state.activities.length === 0) {
        elements.activityList.innerHTML = `
            <div class="activity-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12" y2="16"/>
                </svg>
                <p>No recent activity</p>
            </div>
        `;
        return;
    }

    elements.activityList.innerHTML = state.activities.slice(0, 10).map(activity => {
        const icon = {
            connect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>',
            disconnect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
            stream: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>'
        }[activity.type] || '';

        return `
            <div class="activity-item">
                <div class="activity-icon ${activity.type}">
                    ${icon}
                </div>
                <div class="activity-info">
                    <div class="activity-title">${activity.title}</div>
                    <div class="activity-time">${formatTime(activity.time)}</div>
                </div>
            </div>
        `;
    }).join('');
}

function addLog(level, message) {
    const log = {
        level,
        message,
        time: new Date()
    };

    state.logs.unshift(log);
    if (state.logs.length > 500) {
        state.logs.pop();
    }

    renderLogs();
}

function renderLogs() {
    const filter = document.querySelector('.filter-btn.active')?.dataset.filter || 'all';
    const logs = filter === 'all' ? state.logs : state.logs.filter(l => l.level === filter);

    elements.logsContainer.innerHTML = logs.map(log => `
        <div class="log-entry ${log.level}">
            <span class="log-time">${formatLogTime(log.time)}</span>
            <span class="log-level">${log.level.toUpperCase()}</span>
            <span class="log-message">${log.message}</span>
        </div>
    `).join('');

    // Auto-scroll to bottom
    elements.logsContainer.scrollTop = elements.logsContainer.scrollHeight;
}

function clearLogs() {
    state.logs = [];
    renderLogs();
    showToast('info', 'Logs Cleared', 'All logs have been cleared');
}

function exportLogs() {
    const logText = state.logs.map(log =>
        `[${formatLogTime(log.time)}] [${log.level.toUpperCase()}] ${log.message}`
    ).join('\n');

    const blob = new Blob([logText], { type: 'text/plain' });
    const link = document.createElement('a');
    link.download = `screen-connect-logs-${Date.now()}.txt`;
    link.href = URL.createObjectURL(blob);
    link.click();

    showToast('success', 'Logs Exported', 'Logs have been downloaded');
}

// Toast Notifications
function showToast(type, title, message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = {
        success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>',
        error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17"/></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="8"/></svg>'
    };

    toast.innerHTML = `
        <div class="toast-icon">${icons[type]}</div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
        <button class="toast-close" onclick="this.parentElement.remove()">&times;</button>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 5000);
}

// Modal
function openModal(title, body, footer = '') {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = body;
    document.getElementById('modal-footer').innerHTML = footer;
    document.getElementById('modal-overlay').classList.add('active');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('active');
}

// Utility Functions
function formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatTime(date) {
    const now = new Date();
    const diff = Math.floor((now - date) / 1000);

    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return date.toLocaleDateString();
}

function formatLogTime(date) {
    return date.toTimeString().split(' ')[0];
}

// Window Controls
function minimizeWindow() {
    ipcRenderer.send('minimize-window');
}

function maximizeWindow() {
    ipcRenderer.send('maximize-window');
}

function closeWindow() {
    ipcRenderer.send('close-window');
}

// Event Listeners
function setupEventListeners() {
    // Log filters
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderLogs();
        });
    });

    // Device search
    document.getElementById('device-search').addEventListener('input', (e) => {
        const search = e.target.value.toLowerCase();
        document.querySelectorAll('.device-card').forEach(card => {
            const name = card.querySelector('h3').textContent.toLowerCase();
            card.style.display = name.includes(search) ? '' : 'none';
        });
    });

    // Screen controls
    setupScreenControls();

    // File transfer
    setupFileTransfer();
}

// IPC Listeners
function setupIPC() {
    ipcRenderer.on('server-started', (event, data) => {
        updateServerStatus(true);
        addLog('success', `Server started on port ${data.port}`);
        showToast('success', 'Server Started', `Listening on port ${data.port}`);
    });

    ipcRenderer.on('server-stopped', () => {
        updateServerStatus(false);
        addLog('info', 'Server stopped');
    });

    ipcRenderer.on('server-log', (event, data) => {
        addLog('info', data.trim());
    });

    ipcRenderer.on('server-error', (event, data) => {
        addLog('error', data.trim());
    });

    ipcRenderer.on('open-settings', () => {
        showSection('settings');
    });

    ipcRenderer.on('refresh-devices', () => {
        refreshDevices();
    });

    ipcRenderer.on('disconnect-all', () => {
        disconnectAll();
    });
}

// Global functions for onclick handlers
window.showSection = showSection;
window.refreshConnectionInfo = refreshConnectionInfo;
window.copyConnectionInfo = copyConnectionInfo;
window.refreshDevices = refreshDevices;
window.disconnectAll = disconnectAll;
window.viewDevice = viewDevice;
window.disconnectDevice = disconnectDevice;
window.refreshDeviceFiles = refreshDeviceFiles;
window.clearLogs = clearLogs;
window.exportLogs = exportLogs;
window.saveSettings = saveSettings;
window.resetSettings = resetSettings;
window.closeModal = closeModal;
window.minimizeWindow = minimizeWindow;
window.maximizeWindow = maximizeWindow;
window.closeWindow = closeWindow;

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', init);
