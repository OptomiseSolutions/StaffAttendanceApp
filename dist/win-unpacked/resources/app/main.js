// main.js
const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');
const path = require('path');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const bcrypt = require('bcrypt');
const log = require('electron-log');
const { autoUpdater } = require('electron-updater');
const fs = require('fs'); // Added for file system operations

// Configure electron-log
log.transports.file.level = 'info';
autoUpdater.logger = log;

let db; // Global database connection object
let mainWindow;
let loggedInUserId = null; // To track the logged-in user's ID
let loggedInUserRole = null; // To track the logged-in user's role

async function initializeDatabase() {
    log.info('App is ready. Initializing database.');
    const userDataPath = app.getPath('userData');
    const dbPath = path.join(userDataPath, 'attendance.db');

    log.info(`User Data Path: ${userDataPath}`);

    // This section handles copying the bundled database if it's the first run
    const bundledDbPath = path.join(__dirname, 'attendance.db');
    const userDbExists = fs.existsSync(dbPath); // Use fs.existsSync

    if (!userDbExists) {
        log.info(`attendance.db does not exist in user data at ${dbPath}. Attempting to copy from bundled path.`);
        if (fs.existsSync(bundledDbPath)) { // Use fs.existsSync
            try {
                fs.copyFileSync(bundledDbPath, dbPath); // Use fs.copyFileSync
                log.info('attendance.db copied from bundled assets to user data.');
            } catch (copyError) {
                log.error(`Error copying bundled attendance.db: ${copyError.message}`);
                // Handle error: perhaps proceed with an empty DB or exit
                dialog.showErrorBox('Database Error', 'Could not copy initial database. The application may not function correctly.');
                app.quit();
            }
        } else {
            log.warn('Bundled attendance.db not found. A new, empty database will be created.');
        }
    } else {
        log.info(`attendance.db already exists in user data at ${dbPath}. Will use existing database.`);
    }

    log.info(`Attempting to open/create database connection to: ${dbPath}`);

    try {
        db = await open({
            filename: dbPath,
            driver: sqlite3.Database
        });
        log.info('Successfully connected to the SQLite database.');

        // Initialize tables if they don't exist
        await db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'staff' -- Updated: Added NOT NULL
            );

            CREATE TABLE IF NOT EXISTS staff (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                contact TEXT,
                role TEXT NOT NULL DEFAULT 'staff'
            );

            CREATE TABLE IF NOT EXISTS attendance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                staff_id INTEGER NOT NULL,
                time_in DATETIME NOT NULL,
                time_out DATETIME,
                total_hours REAL,
                FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS absences (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                staff_id INTEGER NOT NULL,
                date DATE NOT NULL,
                reason TEXT NOT NULL,
                details TEXT,
                hours_impact REAL,
                FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE
            );
        `);
        log.info('Database tables checked/created.');

        // Add default admin user if not exists
        await addDefaultAdminUser();

    } catch (error) {
        log.error(`Database initialization error: ${error.message}`);
        dialog.showErrorBox('Database Error', `Failed to initialize the database: ${error.message}. The application will now exit.`);
        app.quit();
    }
}

async function addDefaultAdminUser() {
    log.info('Checking for admin user...');
    const adminUser = await db.get('SELECT * FROM users WHERE username = ?', 'admin');
    if (!adminUser) {
        log.info('Admin user not found. Creating default admin user.');
        const hashedPassword = await bcrypt.hash('password123', 10); // Hash default password
        await db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', 'admin', hashedPassword, 'admin');
        log.info('Default admin user created successfully.');
    } else {
        // Added this block to ensure existing admin user has the 'admin' role
        if (adminUser.role !== 'admin') {
            log.info('Admin user found but role is not "admin". Updating role to "admin".');
            await db.run('UPDATE users SET role = ? WHERE id = ?', 'admin', adminUser.id);
        }
        log.info('Admin user already exists with correct role.');
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1024,
        height: 768,
        minWidth: 800,
        minHeight: 600,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true, // Crucial for security
            nodeIntegration: false,
        },
    });

    // Assume index.html is in the same directory as main.js
    mainWindow.loadFile(path.join(__dirname, 'app', 'public', 'index.html'));

    // Open DevTools in development mode
    if (process.env.NODE_ENV === 'development') {
        mainWindow.webContents.openDevTools();
    }
}

app.on('ready', async () => {
    await initializeDatabase();
    createWindow();

    // Initial check for updates (only if packaged)
    if (app.isPackaged) {
        log.info('Initial auto-update check.');
        autoUpdater.checkForUpdatesAndNotify();
    } else {
        log.info('Initial auto-update check skipped: App is not packaged.');
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

// --- Auto-Updater Events (for electron-updater) ---
autoUpdater.on('checking-for-update', () => {
    log.info('Checking for update...');
    if (mainWindow) mainWindow.webContents.send('update_message', 'Checking for update...');
});
autoUpdater.on('update-available', (info) => {
    log.info('Update available.');
    if (mainWindow) mainWindow.webContents.send('update_message', `Update available. Version: ${info.version}. Downloading...`);
});
autoUpdater.on('update-not-available', () => {
    log.info('Update not available.');
    if (mainWindow) mainWindow.webContents.send('update_message', 'No new updates available.');
});
autoUpdater.on('error', (err) => {
    log.error('Error in auto-updater.', err);
    if (mainWindow) mainWindow.webContents.send('update_message', 'Update Error: ' + err.message);
});
autoUpdater.on('download-progress', (progressObj) => {
    let log_message = `Download speed: ${progressObj.bytesPerSecond}`;
    log_message = log_message + ` - Downloaded ${progressObj.percent}%`;
    log_message = log_message + ` (${progressObj.transferred}/${progressObj.total})`;
    log.info(log_message);
    if (mainWindow) mainWindow.webContents.send('update_message', `Downloading update: ${progressObj.percent.toFixed(0)}%`);
});
autoUpdater.on('update-downloaded', (info) => {
    log.info('Update downloaded.');
    if (mainWindow) mainWindow.webContents.send('update_message', 'Update downloaded. Restarting app in 5 seconds...');
    // Optional: auto-restart app after 5 seconds
    setTimeout(() => {
        autoUpdater.quitAndInstall();
    }, 5000);
});

// Manual check for updates (if exposed in preload)
ipcMain.on('check_for_updates', () => {
    if (app.isPackaged) {
        autoUpdater.checkForUpdatesAndNotify();
    } else {
        log.info('Manual update check skipped: App is not packaged.');
        if (mainWindow) mainWindow.webContents.send('update_message', 'Manual update check skipped: App not packaged.');
    }
});

// --- IPC Main Handlers (Backend Logic) ---

// Get App Version
ipcMain.handle('get-app-version', async () => {
    return app.getVersion();
});

// Authentication
ipcMain.handle('login', async (event, { username, password }) => {
    log.info(`Login attempt for user: ${username}`);
    try {
        const user = await db.get('SELECT * FROM users WHERE username = ?', username);
        if (user && await bcrypt.compare(password, user.password)) {
            loggedInUserId = user.id; // Store ID
            loggedInUserRole = user.role; // Store role
            log.info(`Login successful for user: ${username}, Role: ${user.role}`);
            return { success: true, message: 'Login successful', role: user.role }; // Return role to frontend
        } else {
            log.warn(`Login failed for user: ${username}`);
            return { success: false, message: 'Invalid username or password' };
        }
    } catch (error) {
        log.error(`Login error: ${error.message}`);
        return { success: false, message: 'An internal error occurred during login.' };
    }
});

ipcMain.handle('logout', async () => {
    loggedInUserId = null;
    loggedInUserRole = null;
    log.info('User logged out.');
    return { success: true };
});

ipcMain.handle('check-auth-status', async () => {
    // Return true if a user ID is stored, false otherwise
    return { success: loggedInUserId !== null, role: loggedInUserRole }; // Also return the role
});

ipcMain.handle('get-user-role', async () => {
    return loggedInUserRole;
});

// Staff Management
ipcMain.handle('get-staff', async () => {
    try {
        return await db.all('SELECT * FROM staff');
    } catch (error) {
        log.error('Error getting staff:', error);
        throw new Error('Failed to fetch staff data: ' + error.message);
    }
});

ipcMain.handle('add-staff', async (event, { name, contact, role }) => {
    try {
        const result = await db.run('INSERT INTO staff (name, contact, role) VALUES (?, ?, ?)', name, contact, role);
        return { id: result.lastID, name, contact, role };
    } catch (error) {
        log.error('Error adding staff:', error);
        throw new Error('Failed to add staff member: ' + error.message);
    }
});

ipcMain.handle('update-staff', async (event, { id, name, contact, role }) => {
    try {
        await db.run('UPDATE staff SET name = ?, contact = ?, role = ? WHERE id = ?', name, contact, role, id);
        return { success: true };
    } catch (error) {
        log.error('Error updating staff:', error);
        throw new Error('Failed to update staff member: ' + error.message);
    }
});

ipcMain.handle('delete-staff', async (event, id) => {
    try {
        await db.run('DELETE FROM staff WHERE id = ?', id);
        return { success: true };
    } catch (error) {
        log.error('Error deleting staff:', error);
        throw new Error('Failed to delete staff member: ' + error.message);
    }
});

// Attendance Management
ipcMain.handle('check-in', async (event, staffId) => {
    try {
        const existingCheckIn = await db.get('SELECT * FROM attendance WHERE staff_id = ? AND time_out IS NULL', staffId);
        if (existingCheckIn) {
            throw new Error('Staff member is already checked in.');
        }
        await db.run('INSERT INTO attendance (staff_id, time_in) VALUES (?, ?)', staffId, new Date().toISOString());
        return { success: true };
    } catch (error) {
        log.error('Error during check-in:', error);
        throw new Error('Check-in failed: ' + error.message);
    }
});

ipcMain.handle('check-out', async (event, staffId) => {
    try {
        const lastCheckIn = await db.get('SELECT id, time_in FROM attendance WHERE staff_id = ? AND time_out IS NULL ORDER BY time_in DESC LIMIT 1', staffId);
        if (!lastCheckIn) {
            throw new Error('Staff member is not currently checked in.');
        }

        const timeIn = new Date(lastCheckIn.time_in);
        const timeOut = new Date();
        const totalHours = (timeOut - timeIn) / (1000 * 60 * 60); // Convert milliseconds to hours

        await db.run('UPDATE attendance SET time_out = ?, total_hours = ? WHERE id = ?', timeOut.toISOString(), totalHours, lastCheckIn.id);
        return { success: true };
    } catch (error) {
        log.error('Error during check-out:', error);
        throw new Error('Check-out failed: ' + error.message);
    }
});

ipcMain.handle('get-current-attendance', async () => {
    try {
        const records = await db.all(`
            SELECT a.*, s.name as staff_name
            FROM attendance a
            JOIN staff s ON a.staff_id = s.id
            WHERE a.time_out IS NULL
        `);
        return records;
    } catch (error) {
        log.error('Error getting current attendance:', error);
        throw new Error('Failed to fetch current attendance: ' + error.message);
    }
});

ipcMain.handle('add-manual-attendance', async (event, { staffId, timeIn, timeOut }) => {
    try {
        const dtIn = new Date(timeIn);
        const dtOut = new Date(timeOut);
        if (isNaN(dtIn) || isNaN(dtOut) || dtOut <= dtIn) {
            throw new Error('Invalid date/time provided. Ensure Time Out is after Time In.');
        }
        const totalHours = (dtOut - dtIn) / (1000 * 60 * 60);

        await db.run('INSERT INTO attendance (staff_id, time_in, time_out, total_hours) VALUES (?, ?, ?, ?)', staffId, dtIn.toISOString(), dtOut.toISOString(), totalHours);
        return { success: true };
    } catch (error) {
        log.error('Error adding manual attendance:', error);
        throw new Error('Failed to add manual attendance: ' + error.message);
    }
});

ipcMain.handle('add-absence', async (event, { staffId, date, reason, details, hoursImpact }) => {
    try {
        await db.run('INSERT INTO absences (staff_id, date, reason, details, hours_impact) VALUES (?, ?, ?, ?, ?)', staffId, date, reason, details, hoursImpact);
        return { success: true };
    } catch (error) {
        log.error('Error adding absence:', error);
        throw new Error('Failed to add absence record: ' + error.message);
    }
});

// Reports
ipcMain.handle('get-worked-hours-report', async (event, { startDate, endDate, staffId }) => {
    try {
        let query = `
            SELECT a.*, s.name as staff_name, date(a.time_in) as date
            FROM attendance a
            JOIN staff s ON a.staff_id = s.id
            WHERE date(a.time_in) BETWEEN ? AND ?
        `;
        let params = [startDate, endDate];

        if (staffId) {
            query += ' AND a.staff_id = ?';
            params.push(staffId);
        }
        query += ' ORDER BY a.time_in ASC';

        const records = await db.all(query, params);

        let totalWorkedHours = 0;
        records.forEach(record => {
            totalWorkedHours += record.total_hours || 0; // Use 0 if total_hours is null (e.g., if check-out never happened)
        });

        // Fetch total absent hours for the summary (needs to be calculated from absence records)
        let absenceQuery = `
            SELECT SUM(hours_impact) as total_absent_hours
            FROM absences
            WHERE date BETWEEN ? AND ?
        `;
        let absenceParams = [startDate, endDate];
        if (staffId) {
            absenceQuery += ' AND staff_id = ?';
            absenceParams.push(staffId);
        }
        const absenceResult = await db.get(absenceQuery, absenceParams);
        const totalAbsentHours = absenceResult.total_absent_hours || 0;
        const netHours = totalWorkedHours - totalAbsentHours;

        // Generate CSV
        let csv = "Staff Name,Date,Time In,Time Out,Total Hours\n";
        records.forEach(record => {
            const timeInStr = new Date(record.time_in).toLocaleString();
            const timeOutStr = record.time_out ? new Date(record.time_out).toLocaleString() : 'N/A';
            csv += `"${record.staff_name}","${record.date}","${timeInStr}","${timeOutStr}",${record.total_hours ? record.total_hours.toFixed(2) : '0.00'}\n`;
        });
        csv += `\nTotal Worked Hours:,${totalWorkedHours.toFixed(2)}\n`;
        csv += `Total Absent Hours:,${totalAbsentHours.toFixed(2)}\n`;
        csv += `Net Hours:,${netHours.toFixed(2)}\n`;


        return { records, summary: { totalWorkedHours, totalAbsentHours, netHours }, csv };
    } catch (error) {
        log.error('Error generating worked hours report:', error);
        throw new Error('Failed to generate worked hours report: ' + error.message);
    }
});

ipcMain.handle('get-absence-report', async (event, { startDate, endDate, staffId }) => {
    try {
        let detailQuery = `
            SELECT ab.*, s.name as staff_name
            FROM absences ab
            JOIN staff s ON ab.staff_id = s.id
            WHERE ab.date BETWEEN ? AND ?
        `;
        let detailParams = [startDate, endDate];
        if (staffId) {
            detailQuery += ' AND ab.staff_id = ?';
            detailParams.push(staffId);
        }
        detailQuery += ' ORDER BY ab.date ASC, s.name ASC';
        const detailRecords = await db.all(detailQuery, detailParams);

        // Summaries
        const reasonSummary = {};
        const staffSummary = {};
        detailRecords.forEach(record => {
            reasonSummary[record.reason] = (reasonSummary[record.reason] || 0) + record.hours_impact;
            staffSummary[record.staff_name] = (staffSummary[record.staff_name] || 0) + record.hours_impact;
        });

        // Generate CSV
        let csv = "Absence Report\n";
        csv += "Staff Name,Date,Reason,Details,Hours Impact\n";
        detailRecords.forEach(record => {
            csv += `"${record.staff_name}","${record.date}","${record.reason}","${record.details || ''}",${record.hours_impact.toFixed(2)}\n`;
        });
        csv += "\nSummary by Reason:\nReason,Total Hours\n";
        for (const reason in reasonSummary) {
            csv += `"${reason}",${reasonSummary[reason].toFixed(2)}\n`;
        }
        csv += "\nSummary by Staff:\nStaff Name,Total Hours\n";
        for (const name in staffSummary) {
            csv += `"${name}",${staffSummary[name].toFixed(2)}\n`;
        }

        return { detail: detailRecords, reasonSummary, staffSummary, csv };
    } catch (error) {
        log.error('Error generating absence report:', error);
        throw new Error('Failed to generate absence report: ' + error.message);
    }
});

// User Management
ipcMain.handle('get-users', async () => {
    // Only return non-sensitive data and exclude passwords
    try {
        const users = await db.all('SELECT id, username, role FROM users');
        return users;
    } catch (error) {
        log.error('Error getting users:', error);
        throw new Error('Failed to fetch user data: ' + error.message);
    }
});

ipcMain.handle('addUser', async (event, { username, password, role }) => {
    try {
        // Basic validation
        if (!username || !password || !role) {
            throw new Error('Username, password, and role are required.');
        }
        const existingUser = await db.get('SELECT id FROM users WHERE username = ?', username);
        if (existingUser) {
            throw new Error('Username already exists.');
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)', username, hashedPassword, role);
        return { id: result.lastID, username, role };
    } catch (error) {
        log.error('Error adding user:', error);
        throw new Error('Failed to add user: ' + error.message);
    }
});

ipcMain.handle('update-user', async (event, { id, username, password, role }) => {
    try {
        let query = 'UPDATE users SET username = ?, role = ?';
        const params = [username, role];
        if (password) {
            const hashedPassword = await bcrypt.hash(password, 10);
            query += ', password = ?';
            params.push(hashedPassword);
        }
        query += ' WHERE id = ?';
        params.push(id);

        await db.run(query, params);
        return { success: true };
    } catch (error) {
        log.error('Error updating user:', error);
        throw new Error('Failed to update user: ' + error.message);
    }
});

ipcMain.handle('delete-user', async (event, id) => {
    try {
        // Prevent deleting the currently logged-in user
        if (id === loggedInUserId) {
            throw new Error('Cannot delete the currently logged-in user.');
        }
        await db.run('DELETE FROM users WHERE id = ?', id);
        return { success: true };
    } catch (error) {
        log.error('Error deleting user:', error);
        throw new Error('Failed to delete user: ' + error.message);
    }
});