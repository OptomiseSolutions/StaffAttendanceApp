// main.js
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let mainWindow;

// Configure autoUpdater logging for debugging
autoUpdater.logger = require("electron-log");
autoUpdater.logger.transports.file.level = "info"; // Set log level
// Disable auto downloading updates. We will prompt the user.
autoUpdater.autoDownload = false;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 1000,
        minHeight: 700,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true
        },
        icon: path.join(__dirname, 'build/icon.png') // Provide a generic PNG icon for general use
    });

    mainWindow.loadFile(path.join(__dirname, 'app/public/index.html'));

    // Open the DevTools.
    // mainWindow.webContents.openDevTools();

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    // Check for updates after the window is ready
    // We only check for updates after the app is ready and window loaded to avoid issues.
    mainWindow.webContents.once('did-finish-load', () => {
        autoUpdater.checkForUpdates(); // Use checkForUpdates() as autoDownload is false
    });
}

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// --- Auto-Updater Events ---

autoUpdater.on('checking-for-update', () => {
    mainWindow.webContents.send('update_message', 'Checking for update...');
});

autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update_message', `Update available: v${info.version}. Downloading...`);
    dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Update Available',
        message: `A new version (${info.version}) is available. Do you want to download it now?`,
        buttons: ['Yes', 'No']
    }).then(result => {
        if (result.response === 0) { // 'Yes' button clicked
            autoUpdater.downloadUpdate();
        } else {
            mainWindow.webContents.send('update_message', 'Update deferred.');
        }
    });
});

autoUpdater.on('update-not-available', (info) => {
    mainWindow.webContents.send('update_message', 'No new update available.');
});

autoUpdater.on('error', (err) => {
    mainWindow.webContents.send('update_message', `Error in auto-updater: ${err.message || err}`);
});

autoUpdater.on('download-progress', (progressObj) => {
    let log_message = `Download speed: ${Math.round(progressObj.bytesPerSecond / 1024)} KB/s`;
    log_message += ` - Downloaded ${progressObj.percent.toFixed(2)}%`;
    log_message += ` (${(progressObj.transferred / (1024 * 1024)).toFixed(2)} MB / ${(progressObj.total / (1024 * 1024)).toFixed(2)} MB)`;
    mainWindow.webContents.send('update_message', log_message);
});

autoUpdater.on('update-downloaded', (info) => {
    mainWindow.webContents.send('update_message', 'Update downloaded. Restarting application...');
    dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Update Ready',
        message: 'A new version has been downloaded. Restart the application to apply updates.',
        buttons: ['Restart Now', 'Later']
    }).then(result => {
        if (result.response === 0) { // 'Restart Now' button clicked
            autoUpdater.quitAndInstall();
        } else {
            // User chose 'Later', they will apply update on next app launch
            mainWindow.webContents.send('update_message', 'Update will be applied on next restart.');
        }
    });
});

// Example IPC to trigger update check from renderer (optional, e.g., a "Check for Updates" button)
ipcMain.on('check_for_updates', () => {
    autoUpdater.checkForUpdates();
});