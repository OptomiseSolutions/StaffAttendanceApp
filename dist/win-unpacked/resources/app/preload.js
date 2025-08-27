// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // --- Auto-Update/App Info ---
    checkForUpdates: () => ipcRenderer.send('check_for_updates'),
    onUpdateMessage: (callback) => ipcRenderer.on('update_message', (event, message) => callback(message)),
    getAppVersion: () => ipcRenderer.invoke('get-app-version'),

    // --- Authentication ---
    login: (credentials) => ipcRenderer.invoke('login', credentials),
    logout: () => ipcRenderer.invoke('logout'), // Added for IPC logout
    checkAuthStatus: () => ipcRenderer.invoke('check-auth-status'), // Added for initial login check
    getUserRole: () => ipcRenderer.invoke('get-user-role'), // Added to get user role via IPC

    // --- Staff Management ---
    getStaff: () => ipcRenderer.invoke('get-staff'),
    addStaff: (staffData) => ipcRenderer.invoke('add-staff', staffData),
    updateStaff: (staffData) => ipcRenderer.invoke('update-staff', staffData),
    deleteStaff: (id) => ipcRenderer.invoke('delete-staff', id),

    // --- Attendance Management ---
    checkIn: (staffId) => ipcRenderer.invoke('check-in', staffId),
    checkOut: (staffId) => ipcRenderer.invoke('check-out', staffId),
    getCurrentAttendance: () => ipcRenderer.invoke('get-current-attendance'),
    addManualAttendance: (attendanceData) => ipcRenderer.invoke('add-manual-attendance', attendanceData),
    addAbsence: (absenceData) => ipcRenderer.invoke('add-absence', absenceData),

    // --- Reports ---
    getWorkedHoursReport: (params) => ipcRenderer.invoke('get-worked-hours-report', params),
    getAbsenceReport: (params) => ipcRenderer.invoke('get-absence-report', params),

    // --- User Management ---
    getUsers: () => ipcRenderer.invoke('get-users'),
    addUser: (userData) => ipcRenderer.invoke('addUser', userData),
    updateUser: (userData) => ipcRenderer.invoke('update-user', userData),
    deleteUser: (id) => ipcRenderer.invoke('delete-user', id),
});