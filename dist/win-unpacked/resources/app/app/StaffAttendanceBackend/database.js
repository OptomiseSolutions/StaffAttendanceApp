// app/StaffAttendanceBackend/database.js
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const bcrypt = require('bcrypt');

async function initializeDatabase() {
    const db = await open({
        filename: './database.sqlite',
        driver: sqlite3.Database
    });

    console.log('Connected to the SQLite database (backend).');

    // Create users table (for admin login)
    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        );
    `);

    // Create staff table
    await db.exec(`
        CREATE TABLE IF NOT EXISTS staff (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staffId TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL
        );
    `);

    // Create attendance table
    await db.exec(`
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staffId TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            type TEXT NOT NULL,
            FOREIGN KEY (staffId) REFERENCES staff(staffId) ON DELETE CASCADE
        );
    `);

    // Create absences table (NEW)
    await db.exec(`
        CREATE TABLE IF NOT EXISTS absences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            staffId TEXT NOT NULL,
            startDate TEXT NOT NULL,
            endDate TEXT NOT NULL,
            reason TEXT NOT NULL,
            includeInWorkedHours INTEGER NOT NULL, -- 0 for false, 1 for true
            FOREIGN KEY (staffId) REFERENCES staff(staffId) ON DELETE CASCADE
        );
    `);

    // Insert a default admin user if one doesn't exist
    const adminUser = await db.get('SELECT * FROM users WHERE username = ?', ['admin']);
    if (!adminUser) {
        const hashedPassword = await bcrypt.hash('password123', 10);
        await db.run('INSERT INTO users (username, password) VALUES (?, ?)', ['admin', hashedPassword]);
        console.log('Default admin user created: admin / password123');
    }

    return db;
}

module.exports = initializeDatabase;