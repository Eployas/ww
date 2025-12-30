const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, dialog, shell } = require('electron');
const path = require('path');
const Store = require('electron-store');
const { spawn } = require('child_process');

const store = new Store();
let mainWindow;
let tray;
let serverProcess;

// Default settings
const defaultSettings = {
    serverPort: 8080,
    autoConnect: true,
    quality: 'high',
    frameRate: 30,
    darkMode: true,
    notifications: true,
    autoStart: false,
    connectionTimeout: 30000,
    maxDevices: 10
};

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
        frame: false,
        transparent: false,
        backgroundColor: '#0a0a0f',
        icon: path.join(__dirname, 'assets', 'icon.png'),
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            enableRemoteModule: true,
            webSecurity: true
        },
        show: false
    });

    mainWindow.loadFile('index.html');

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();

        // Start server
        startServer();
    });

    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            mainWindow.hide();
        }
        return false;
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    // Create application menu
    createMenu();

    // Create system tray
    createTray();
}

function createMenu() {
    const template = [
        {
            label: 'File',
            submenu: [
                { label: 'Settings', click: () => mainWindow.webContents.send('open-settings') },
                { type: 'separator' },
                { label: 'Exit', click: () => { app.isQuitting = true; app.quit(); } }
            ]
        },
        {
            label: 'View',
            submenu: [
                { role: 'reload' },
                { role: 'forceReload' },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        },
        {
            label: 'Devices',
            submenu: [
                { label: 'Refresh Devices', click: () => mainWindow.webContents.send('refresh-devices') },
                { label: 'Disconnect All', click: () => mainWindow.webContents.send('disconnect-all') }
            ]
        },
        {
            label: 'Help',
            submenu: [
                { label: 'Documentation', click: () => shell.openExternal('https://github.com/screenconnect/docs') },
                { label: 'Report Issue', click: () => shell.openExternal('https://github.com/screenconnect/issues') },
                { type: 'separator' },
                { label: 'About', click: showAboutDialog }
            ]
        }
    ];

    if (process.platform === 'darwin') {
        template.unshift({
            label: app.name,
            submenu: [
                { role: 'about' },
                { type: 'separator' },
                { role: 'services' },
                { type: 'separator' },
                { role: 'hide' },
                { role: 'hideOthers' },
                { role: 'unhide' },
                { type: 'separator' },
                { role: 'quit' }
            ]
        });
    }

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);
}

function createTray() {
    const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');

    try {
        const icon = nativeImage.createFromPath(iconPath);
        tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
    } catch (e) {
        tray = new Tray(nativeImage.createEmpty());
    }

    const contextMenu = Menu.buildFromTemplate([
        { label: 'Show Panel', click: () => mainWindow.show() },
        { type: 'separator' },
        { label: 'Connected Devices: 0', enabled: false, id: 'device-count' },
        { type: 'separator' },
        { label: 'Start Server', click: startServer },
        { label: 'Stop Server', click: stopServer },
        { type: 'separator' },
        { label: 'Settings', click: () => { mainWindow.show(); mainWindow.webContents.send('open-settings'); } },
        { type: 'separator' },
        { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
    ]);

    tray.setToolTip('Screen Connect Panel');
    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
    });
}

function showAboutDialog() {
    dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'About Screen Connect Panel',
        message: 'Screen Connect Panel v1.0.0',
        detail: 'Advanced Android Screen Mirroring Solution\n\n© 2024 ScreenConnect\nAll rights reserved.',
        buttons: ['OK']
    });
}

function startServer() {
    const serverPath = path.join(__dirname, '..', 'server', 'index.js');
    const port = store.get('serverPort', defaultSettings.serverPort);

    if (serverProcess) {
        stopServer();
    }

    serverProcess = spawn('node', [serverPath], {
        env: { ...process.env, PORT: port }
    });

    serverProcess.stdout.on('data', (data) => {
        console.log(`Server: ${data}`);
        mainWindow.webContents.send('server-log', data.toString());
    });

    serverProcess.stderr.on('data', (data) => {
        console.error(`Server Error: ${data}`);
        mainWindow.webContents.send('server-error', data.toString());
    });

    serverProcess.on('close', (code) => {
        console.log(`Server exited with code ${code}`);
        mainWindow.webContents.send('server-stopped');
    });

    mainWindow.webContents.send('server-started', { port });
}

function stopServer() {
    if (serverProcess) {
        serverProcess.kill();
        serverProcess = null;
    }
}

// IPC Handlers
ipcMain.handle('get-settings', () => {
    return { ...defaultSettings, ...store.store };
});

ipcMain.handle('save-settings', (event, settings) => {
    Object.keys(settings).forEach(key => {
        store.set(key, settings[key]);
    });
    return true;
});

ipcMain.handle('get-server-info', () => {
    const port = store.get('serverPort', defaultSettings.serverPort);
    const os = require('os');
    const interfaces = os.networkInterfaces();
    const addresses = [];

    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                addresses.push(iface.address);
            }
        }
    }

    return {
        port,
        addresses,
        running: serverProcess !== null
    };
});

ipcMain.on('minimize-window', () => {
    mainWindow.minimize();
});

ipcMain.on('maximize-window', () => {
    if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
    } else {
        mainWindow.maximize();
    }
});

ipcMain.on('close-window', () => {
    mainWindow.hide();
});

ipcMain.on('restart-server', () => {
    startServer();
});

ipcMain.on('stop-server', () => {
    stopServer();
});

ipcMain.handle('select-download-path', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    });
    return result.filePaths[0];
});

// App lifecycle
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        stopServer();
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

app.on('before-quit', () => {
    app.isQuitting = true;
    stopServer();
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    dialog.showErrorBox('Error', error.message);
});
