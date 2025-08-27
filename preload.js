// preload.js

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Authentication
    login: (data) => ipcRenderer.invoke('login', data),
    logout: () => ipcRenderer.invoke('logout'),
    checkAuthStatus: () => ipcRenderer.invoke('checkAuthStatus'),

    // Staff Kiosk Window
    showKiosk: () => ipcRenderer.invoke('showKiosk'),
    kioskAction: (data) => ipcRenderer.invoke('kioskAction', data),

    // Attendance
    getAttendance: (filters) => ipcRenderer.invoke('getAttendance', filters),
    deleteAttendance: (id) => ipcRenderer.invoke('deleteAttendance', id),
    getDailyAttendanceReport: (date) => ipcRenderer.invoke('getDailyAttendanceReport', date),

    // Staff
    getStaffMembers: () => ipcRenderer.invoke('getStaffMembers'),
    addStaffMember: (staffData) => ipcRenderer.invoke('addStaffMember', staffData),
    deleteStaff: (id) => ipcRenderer.invoke('deleteStaff', id),

    // Absences
    getAbsences: () => ipcRenderer.invoke('getAbsences'),
    addAbsence: (absenceData) => ipcRenderer.invoke('addAbsence', absenceData),
    updateAbsence: (absenceData) => ipcRenderer.invoke('updateAbsence', absenceData),
    deleteAbsence: (id) => ipcRenderer.invoke('deleteAbsence', id),

    // User Management
    addUser: (userData) => ipcRenderer.invoke('addUser', userData),
    getUsers: () => ipcRenderer.invoke('getUsers'),
    updateUser: (userData) => ipcRenderer.invoke('updateUser', userData),
    deleteUser: (id) => ipcRenderer.invoke('deleteUser', id),

    // Reports
    getStaffTotalHoursReport: (dates) => ipcRenderer.invoke('getStaffTotalHoursReport', dates),
});