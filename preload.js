// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Expose a way for renderer to send messages to main process (e.g., to manually check for updates)
    checkForUpdates: () => ipcRenderer.send('check_for_updates'),

    // Expose a way for renderer to receive messages from main process (e.g., update status)
    onUpdateMessage: (callback) => ipcRenderer.on('update_message', (event, message) => callback(message))
});

// Original exposure for backend communication (assuming your frontend uses this pattern)
// Ensure your existing `api` object (if any) is correctly merged or exposed separately.
// For simplicity, assuming your script.js uses direct `fetch` to your backend URL:
// `const API_BASE_URL = 'http://localhost:3000/api';`
// If you previously exposed a `window.api.sendRequest`, you'd include it here.
// Example of existing `api` exposure from previous steps:
/*
contextBridge.exposeInMainWorld('api', {
    sendRequest: async (endpoint, options) => {
        const token = localStorage.getItem('token');
        const headers = {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
            ...(options.headers || {})
        };
        const response = await fetch(`http://localhost:3000/api/${endpoint}`, {
            ...options,
            headers
        });
        return response.json();
    }
});
*/