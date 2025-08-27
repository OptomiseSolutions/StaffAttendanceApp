console.log('MAIN PROCESS BOOTED');
// main.js
const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const bcrypt = require('bcrypt');
const log = require('electron-log');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');

log.transports.file.level = 'info';
log.transports.file.maxSize = 5 * 1024 * 1024;
autoUpdater.logger = log;

let db;
let mainWindow;
let kioskWindow;
let loggedInUserId = null;
let loggedInUserRole = null;

async function initializeDatabase() {
    log.info('App is ready. Initializing database.');
    const userDataPath = app.getPath('userData');
    const dbPath = path.join(userDataPath, 'attendance.db');

    log.info(`User Data Path: ${userDataPath}`);
    log.info(`Database Path: ${dbPath}`);

    const bundledDbPath = path.join(__dirname, 'attendance.db');
    const userDbExists = fs.existsSync(dbPath);

    if (!userDbExists) {
        log.info('User database does not exist. Attempting to copy bundled database.');
        try {
            if (fs.existsSync(bundledDbPath)) {
                fs.copyFileSync(bundledDbPath, dbPath);
                log.info('Bundled database copied to user data path.');
            } else {
                log.warn('No bundled database found. A new empty database will be created.');
            }
        } catch (copyError) {
            log.error('Error copying bundled database:', copyError);
        }
    } else {
        log.info('User database already exists. Using existing database.');
    }

    db = await open({
        filename: dbPath,
        driver: sqlite3.Database
    });

    log.info('Connected to the SQLite database (main process).');

    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT DEFAULT 'staff' NOT NULL
        );
    `);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS staff (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staff_id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL
        );
    `);

    await db.exec(`
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staff_id TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            type TEXT NOT NULL,
            FOREIGN KEY (staff_id) REFERENCES staff(staff_id) ON DELETE CASCADE
        );
    `);

    // Updated: Absences table now stores full datetime strings for startDate and endDate
    await db.exec(`
        CREATE TABLE IF NOT EXISTS absences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staff_id TEXT NOT NULL,
            startDate TEXT NOT NULL,
            endDate TEXT NOT NULL,
            reason TEXT NOT NULL,
            includeInWorkedHours INTEGER NOT NULL,
            FOREIGN KEY (staff_id) REFERENCES staff(staff_id) ON DELETE CASCADE
        );
    `);

    // Optionally, migrate legacy data if necessary (convert date-only to datetime)
    // If you previously stored date only ("YYYY-MM-DD"), you may want to update those rows to "YYYY-MM-DDT00:00" for compatibility.

    const adminUser = await db.get('SELECT * FROM users WHERE username = ?', ['admin']);
    if (!adminUser) {
        const hashedPassword = await bcrypt.hash('password123', 10);
        await db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', ['admin', hashedPassword, 'admin']);
        log.info('Default admin user created: admin / password123');
    }

    log.info('Database initialization complete.');
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 900,
        minHeight: 600,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'app', 'public', 'index.html'));

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
        if (process.env.NODE_ENV === 'development') {
            mainWindow.webContents.openDevTools();
        }
        log.info('Main window ready and shown.');
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
        log.info('Main window closed.');
        if (kioskWindow) {
            kioskWindow.close();
        }
    });
}

// --- IPC Main Handlers ---


ipcMain.handle('test', async () => {
  console.log('TEST IPC HANDLER CALLED');
  return { hello: 'world' };
});

// Authentication Handlers
ipcMain.handle('login', async (event, { username, password }) => {
    console.log('LOGIN IPC HANDLER CALLED', username);
    log.info(`Attempting login for user: ${username}`);
    try {
        const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);
        if (!user) {
            log.warn(`Login failed: User ${username} not found.`);
            return { success: false, message: 'Invalid username or password.' };
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (isPasswordValid) {
            loggedInUserId = user.id;
            loggedInUserRole = user.role;
            log.info(`Login successful for user: ${username} (Role: ${loggedInUserRole || 'N/A'})`);
            return { success: true, role: loggedInUserRole || 'staff' };
        } else {
            log.warn(`Login failed: Invalid password for user ${username}.`);
            return { success: false, message: 'Invalid username or password.' };
        }
    } catch (error) {
        log.error('Error during login:', error);
        return { success: false, message: 'An error occurred during login.' };
    }
});

ipcMain.handle('checkAuthStatus', async () => {
    return { isLoggedIn: loggedInUserId !== null, role: loggedInUserRole };
});

ipcMain.handle('logout', async () => {
    log.info('User logged out.');
    loggedInUserId = null;
    loggedInUserRole = null;
    return { success: true };
});

// Kiosk Functions Handlers
ipcMain.handle('showKiosk', async () => {
    if (!kioskWindow || kioskWindow.isDestroyed()) {
        kioskWindow = new BrowserWindow({
            height: 600,
            width: 800,
            show: false,
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false
            }
        });

        kioskWindow.loadFile(path.join(__dirname, 'app', 'public', 'staff_kiosk.html'));
        kioskWindow.once('ready-to-show', () => {
            kioskWindow.show();
        });
        kioskWindow.on('closed', () => {
            kioskWindow = null;
        });
        log.info('Kiosk window opened.');
    } else {
        kioskWindow.focus();
        log.info('Kiosk window focused.');
    }
    return { success: true };
});

// Kiosk action handler
ipcMain.handle('kioskAction', async (event, { staffId, action }) => {
    if (action === 'checkin') {
        return await ipcMain.handle('checkInStaff', event, staffId);
    } else if (action === 'checkout') {
        return await ipcMain.handle('checkOutStaff', event, staffId);
    } else {
        return { success: false, message: 'Invalid kiosk action.' };
    }
});

ipcMain.handle('checkInStaff', async (event, staffId) => {
    log.info(`Staff check-in requested for ID: ${staffId}`);
    try {
        const staff = await db.get('SELECT * FROM staff WHERE staff_id = ?', [staffId]);
        if (!staff) {
            log.warn(`Check-in failed: Staff ID ${staffId} not found.`);
            return { success: false, message: 'Staff ID not found.' };
        }

        const today = new Date().toISOString().split('T')[0];
        const lastEntry = await db.get(
            'SELECT * FROM attendance WHERE staff_id = ? AND DATE(timestamp) = ? ORDER BY timestamp DESC LIMIT 1',
            [staffId, today]
        );

        if (lastEntry && lastEntry.type === 'check-in') {
            log.warn(`Check-in failed: Staff ID ${staffId} already checked in today.`);
            return { success: false, message: 'Already checked in today.' };
        }

        await db.run('INSERT INTO attendance (staff_id, timestamp, type) VALUES (?, ?, ?)',
            [staffId, new Date().toISOString(), 'check-in']);
        log.info(`Staff ID ${staffId} checked in successfully.`);
        return { success: true, message: 'Check-in successful!' };
    } catch (error) {
        log.error(`Error during check-in for staff ID ${staffId}:`, error);
        return { success: false, message: 'Error during check-in.' };
    }
});

ipcMain.handle('checkOutStaff', async (event, staffId) => {
    log.info(`Staff check-out requested for ID: ${staffId}`);
    try {
        const staff = await db.get('SELECT * FROM staff WHERE staff_id = ?', [staffId]);
        if (!staff) {
            log.warn(`Check-out failed: Staff ID ${staffId} not found.`);
            return { success: false, message: 'Staff ID not found.' };
        }

        const lastCheckIn = await db.get(
            'SELECT id, timestamp FROM attendance WHERE staff_id = ? AND type = "check-in" ORDER BY timestamp DESC LIMIT 1',
            [staffId]
        );

        if (!lastCheckIn) {
            log.warn(`Check-out failed: No prior check-in found for staff ID ${staffId}.`);
            return { success: false, message: 'No prior check-in found.' };
        }

        const lastCheckOut = await db.get(
            'SELECT id, timestamp FROM attendance WHERE staff_id = ? AND type = "check-out" ORDER BY timestamp DESC LIMIT 1',
            [staffId]
        );

        if (lastCheckOut && new Date(lastCheckOut.timestamp) > new Date(lastCheckIn.timestamp)) {
            log.warn(`Check-out failed: Staff ID ${staffId} already checked out after last check-in.`);
            return { success: false, message: 'Already checked out.' };
        }

        await db.run('INSERT INTO attendance (staff_id, timestamp, type) VALUES (?, ?, ?)',
            [staffId, new Date().toISOString(), 'check-out']);
        log.info(`Staff ID ${staffId} checked out successfully.`);
        return { success: true, message: 'Check-out successful!' };
    } catch (error) {
        log.error(`Error during check-out for staff ID ${staffId}:`, error);
        return { success: false, message: 'Error during check-out.' };
    }
});

// Attendance Handlers - returns attendance pairs for frontend table
ipcMain.handle('getAttendance', async (event, filters) => {
    try {
        log.info('Fetching attendance records with filters:', filters);
        let sql = `SELECT * FROM attendance`;
        const params = [];
        const conditions = [];

        if (filters.date) {
            conditions.push('DATE(timestamp) = ?');
            params.push(filters.date);
        }
        if (filters.staffId) {
            conditions.push('staff_id = ?');
            params.push(filters.staffId);
        }
        if (conditions.length > 0) {
            sql += ' WHERE ' + conditions.join(' AND ');
        }
        sql += ' ORDER BY staff_id, timestamp';

        const records = await db.all(sql, params);

        // Group by staff and pair check-in/out
        const attendanceByStaff = {};
        records.forEach(record => {
            if (!attendanceByStaff[record.staff_id]) attendanceByStaff[record.staff_id] = [];
            attendanceByStaff[record.staff_id].push(record);
        });

        const processedRecords = [];
        for (const staffId in attendanceByStaff) {
            const staffRecords = attendanceByStaff[staffId];
            let lastCheckIn = null;
            staffRecords.forEach(record => {
                if (record.type === 'check-in') {
                    lastCheckIn = record.timestamp;
                } else if (record.type === 'check-out' && lastCheckIn) {
                    const checkInTime = lastCheckIn;
                    const checkOutTime = record.timestamp;
                    const hoursWorked = (new Date(checkOutTime) - new Date(checkInTime)) / (1000 * 60 * 60);
                    processedRecords.push({
                        id: record.id,
                        staffId: staffId,
                        checkInTime,
                        checkOutTime,
                        hoursWorked
                    });
                    lastCheckIn = null;
                }
            });
        }

        return { success: true, records: processedRecords };
    } catch (error) {
        log.error('Error fetching attendance records:', error);
        return { success: false, message: 'Failed to fetch attendance records.' };
    }
});

// Delete attendance record
ipcMain.handle('deleteAttendance', async (event, attendanceId) => {
    try {
        const result = await db.run('DELETE FROM attendance WHERE id = ?', [attendanceId]);
        if (result.changes > 0) {
            return { success: true };
        } else {
            return { success: false, message: 'Attendance record not found.' };
        }
    } catch (error) {
        return { success: false, message: error.message };
    }
});

// Daily attendance report
ipcMain.handle('getDailyAttendanceReport', async (event, date) => {
    const sql = `
        SELECT staff_id,
            MAX(CASE WHEN type='check-in' THEN timestamp END) as checkInTime,
            MAX(CASE WHEN type='check-out' THEN timestamp END) as checkOutTime
        FROM attendance
        WHERE DATE(timestamp) = ?
        GROUP BY staff_id
    `;
    const rows = await db.all(sql, [date]);
    const processed = rows.map(row => ({
        staffId: row.staff_id,
        checkInTime: row.checkInTime,
        checkOutTime: row.checkOutTime,
        hoursWorked: row.checkInTime && row.checkOutTime ?
            (new Date(row.checkOutTime) - new Date(row.checkInTime)) / (1000 * 60 * 60)
            : null
    }));
    return processed;
});

// Staff Management Handlers
ipcMain.handle('getStaffMembers', async () => {
    log.info('Received request for getStaffMembers');
    try {
        const staffMembers = await db.all('SELECT * FROM staff');
        log.info(`Fetched ${staffMembers.length} staff members.`);
        return staffMembers;
    } catch (error) {
        log.error('Error fetching staff members:', error);
        throw new Error('Failed to fetch staff members.');
    }
});

ipcMain.handle('addStaffMember', async (event, staffData) => {
    log.info('Received request to add staff member:', staffData);
    try {
        const { staffId, name } = staffData;
        const result = await db.run('INSERT INTO staff (staff_id, name) VALUES (?, ?)', [staffId, name]);
        log.info(`Staff member added: ${name} (ID: ${result.lastID})`);
        return { success: true, message: 'Staff member added successfully!', id: result.lastID };
    } catch (error) {
        log.error('Error adding staff member:', error);
        if (error.message.includes('SQLITE_CONSTRAINT: UNIQUE constraint failed: staff.staff_id')) {
            return { success: false, message: 'Staff ID already exists. Please use a unique ID.' };
        }
        return { success: false, message: `Failed to add staff member: ${error.message}` };
    }
});

ipcMain.handle('deleteStaff', async (event, staffId) => {
    try {
        log.info(`Received request to delete staff member with ID: ${staffId}`);
        const result = await db.run("DELETE FROM staff WHERE id = ?", staffId);
        if (result.changes > 0) {
            log.info(`Successfully deleted staff member with ID: ${staffId}`);
            return { success: true, message: "Staff member deleted successfully." };
        } else {
            log.warn(`No staff member found with ID: ${staffId}`);
            return { success: false, message: "Staff member not found." };
        }
    } catch (error) {
        log.error('Error deleting staff member:', error);
        return { success: false, message: `Failed to delete staff member: ${error.message}` };
    }
});

// Absence Management Handlers
ipcMain.handle('getAbsences', async () => {
    log.info('Received request for getAbsences');
    try {
        const absences = await db.all('SELECT *, staff.name AS staffName FROM absences JOIN staff ON absences.staff_id = staff.staff_id');
        log.info(`Fetched ${absences.length} absences.`);
        return absences.map(a => ({
            id: a.id,
            staffId: a.staff_id,
            staffName: a.staffName,
            // startDate and endDate now store full datetime strings (YYYY-MM-DDTHH:MM)
            startDate: a.startDate,
            endDate: a.endDate,
            reason: a.reason,
            includeInWorkedHours: a.includeInWorkedHours
        }));
    } catch (error) {
        log.error('Error fetching absences:', error);
        throw new Error('Failed to fetch absences.');
    }
});

ipcMain.handle('addAbsence', async (event, absenceData) => {
    log.info('Received request to add absence:', absenceData);
    try {
        const { staffId, startDate, endDate, reason, includeInWorkedHours } = absenceData;
        const result = await db.run(
            'INSERT INTO absences (staff_id, startDate, endDate, reason, includeInWorkedHours) VALUES (?, ?, ?, ?, ?)',
            [staffId, startDate, endDate, reason, includeInWorkedHours ? 1 : 0]
        );
        log.info(`Absence added for staff ID ${staffId} (ID: ${result.lastID})`);
        return { success: true, message: 'Absence added successfully!', id: result.lastID };
    } catch (error) {
        log.error('Error adding absence:', error);
        throw new Error('Failed to add absence.');
    }
});

ipcMain.handle('updateAbsence', async (event, absenceData) => {
    log.info('Received request to update absence:', absenceData);
    try {
        const { id, staffId, startDate, endDate, reason, includeInWorkedHours } = absenceData;
        const result = await db.run(
            'UPDATE absences SET staff_id = ?, startDate = ?, endDate = ?, reason = ?, includeInWorkedHours = ? WHERE id = ?',
            [staffId, startDate, endDate, reason, includeInWorkedHours ? 1 : 0, id]
        );
        if (result.changes > 0) {
            log.info(`Absence ID ${id} updated successfully.`);
            return { success: true, message: 'Absence updated successfully!' };
        } else {
            log.warn(`Absence ID ${id} not found for update.`);
            return { success: false, message: 'Absence not found.' };
        }
    } catch (error) {
        log.error('Error updating absence:', error);
        throw new Error('Failed to update absence.');
    }
});

ipcMain.handle('deleteAbsence', async (event, id) => {
    log.info('Received request to delete absence with ID:', id);
    try {
        const result = await db.run('DELETE FROM absences WHERE id = ?', [id]);
        if (result.changes > 0) {
            log.info(`Absence ID ${id} deleted successfully.`);
            return { success: true, message: 'Absence deleted successfully!' };
        } else {
            log.warn(`Absence ID ${id} not found for deletion.`);
            return { success: false, message: 'Absence not found.' };
        }
    } catch (error) {
        log.error('Error deleting absence:', error);
        throw new Error('Failed to delete absence.');
    }
});

// Reporting Handlers
ipcMain.handle('getStaffTotalHoursReport', async (event, dates) => {
    log.info('Received request for Staff Total Hours Report for dates:', dates);
    try {
        let query = `
            SELECT
                s.staff_id as staffId,
                s.name,
                SUM(CASE
                    WHEN a.type = 'check-out' AND ci.timestamp IS NOT NULL
                    THEN (CAST(strftime('%s', a.timestamp) AS REAL) - CAST(strftime('%s', ci.timestamp) AS REAL)) / 3600
                    ELSE 0
                END) AS totalHours
            FROM staff s
            LEFT JOIN attendance a ON s.staff_id = a.staff_id
            LEFT JOIN attendance ci ON ci.staff_id = a.staff_id AND ci.type = 'check-in' AND DATE(ci.timestamp) = DATE(a.timestamp)
            WHERE 1=1
        `;
        const params = [];

        if (dates && dates.startDate) {
            query += ' AND DATE(a.timestamp) >= ?';
            params.push(dates.startDate);
        }
        if (dates && dates.endDate) {
            query += ' AND DATE(a.timestamp) <= ?';
            params.push(dates.endDate);
        }

        query += ' GROUP BY s.staff_id, s.name ORDER BY s.name;';

        const reportData = await db.all(query, params);
        log.info(`Generated total hours report with ${reportData.length} entries.`);
        return reportData;
    } catch (error) {
        log.error('Error generating staff total hours report:', error);
        throw new Error('Failed to generate staff total hours report.');
    }
});

// User Management Handlers
ipcMain.handle('addUser', async (event, userData) => {
    log.info('Received request to add user:', userData.username);
    try {
        const { username, password, role } = userData;
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', [username, hashedPassword, role || 'staff']);
        log.info(`User added: ${username} (ID: ${result.lastID})`);
        return { success: true, message: 'User added successfully!', id: result.lastID };
    } catch (error) {
        log.error('Error adding user:', error);
        if (error.message.includes('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.username')) {
            return { success: false, message: 'Username already exists. Please choose a different username.' };
        }
        throw new Error('Failed to add user.');
    }
});

ipcMain.handle('getUsers', async () => {
    log.info('Received request for getUsers');
    try {
        const users = await db.all('SELECT id, username, role FROM users');
        log.info(`Fetched ${users.length} users.`);
        return users;
    } catch (error) {
        log.error('Error fetching users:', error);
        throw new Error('Failed to fetch users.');
    }
});

ipcMain.handle('updateUser', async (event, userData) => {
    log.info('Received request to update user:', userData.id);
    try {
        const { id, username, role } = userData;
        const result = await db.run('UPDATE users SET username = ?, role = ? WHERE id = ?', [username, role, id]);
        if (result.changes > 0) {
            log.info(`User ID ${id} updated successfully.`);
            return { success: true, message: 'User updated successfully!' };
        } else {
            log.warn(`User ID ${id} not found for update.`);
            return { success: false, message: 'User not found.' };
        }
    } catch (error) {
        log.error('Error updating user:', error);
        if (error.message.includes('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.username')) {
            return { success: false, message: 'Username already exists. Please choose a different username.' };
        }
        throw new Error('Failed to update user.');
    }
});

ipcMain.handle('deleteUser', async (event, id) => {
    log.info('Received request to delete user with ID:', id);
    try {
        if (id === loggedInUserId) {
            log.warn(`Attempted to delete currently logged-in user: ${id}`);
            return { success: false, message: 'Cannot delete the currently logged-in user.' };
        }
        const result = await db.run('DELETE FROM users WHERE id = ?', [id]);
        if (result.changes > 0) {
            log.info(`User ID ${id} deleted successfully.`);
            return { success: true, message: 'User deleted successfully!' };
        } else {
            log.warn(`User ID ${id} not found for deletion.`);
            return { success: false, message: 'User not found.' };
        }
    } catch (error) {
        log.error('Error deleting user:', error);
        throw new Error('Failed to delete user.');
    }
});

ipcMain.on('any', (event, ...args) => {
  console.log('Caught IPC on "any":', args);
});

// --- Electron App Lifecycle ---
app.whenReady().then(async () => {
    log.info('App is ready. Creating window and initializing database.');
    try {
        await initializeDatabase();
        createWindow();
        log.info('Database initialized and window created.');

        session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
            callback({
                responseHeaders: {
                    ...details.responseHeaders,
                    'Content-Security-Policy': ["default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' http://localhost:3000;"]
                }
            });
        });

        setTimeout(() => {
            autoUpdater.checkForUpdatesAndNotify();
        }, 5000);
    } catch (error) {
        log.error('Failed to initialize app:', error);
        dialog.showErrorBox('Initialization Error', `Failed to start the application: ${error.message}\nCheck logs for more details.`);
        app.quit();
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
        log.info('All windows closed. App quitting.');
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
        log.info('App activated, no windows open. Creating new window.');
    }
});

// --- Auto-update events (to communicate status to renderer) ---
autoUpdater.on('checking-for-update', () => {
    mainWindow.webContents.send('update_message', 'Checking for update...');
});
autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update_message', 'Update available. Downloading...');
});
autoUpdater.on('update-not-available', (info) => {
    mainWindow.webContents.send('update_message', 'No update available.');
});
autoUpdater.on('error', (err) => {
    mainWindow.webContents.send('update_message', `Error in auto-updater: ${err.message}`);
    log.error('Auto-updater error:', err);
});
autoUpdater.on('download-progress', (progressObj) => {
    let log_message = `Download speed: ${progressObj.bytesPerSecond}`;
    log_message = log_message + ' - Downloaded ' + progressObj.percent.toFixed(2) + '%';
    log_message = log_message + ' (' + progressObj.transferred + '/' + progressObj.total + ')';
    mainWindow.webContents.send('update_message', `Downloading update: ${progressObj.percent.toFixed(2)}%`);
});
autoUpdater.on('update-downloaded', (info) => {
    mainWindow.webContents.send('update_message', 'Update downloaded. App will restart to install.');
    dialog.showMessageBox({
        type: 'info',
        title: 'Update Ready',
        message: 'A new version of the application has been downloaded. Restart to apply the update.',
        buttons: ['Restart', 'Later']
    }).then(result => {
        if (result.response === 0) {
            autoUpdater.quitAndInstall();
        }
    });
});