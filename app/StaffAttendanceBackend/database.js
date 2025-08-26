// app/StaffAttendanceBackend/database.js
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your_secret_key_here';

class Database {
    constructor(dbPath = './database.sqlite') {
        this.dbPath = dbPath;
        this.db = null;
    }

    async init() {
        this.db = await open({
            filename: this.dbPath,
            driver: sqlite3.Database
        });
        await this.runMigrations();
    }

    async runMigrations() {
        const createStaffTable = `
            CREATE TABLE IF NOT EXISTS staff (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                staff_id TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL
            );
        `;
        const createAttendanceTable = `
            CREATE TABLE IF NOT EXISTS attendance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                staff_id TEXT NOT NULL,
                check_in_time TEXT,
                check_out_time TEXT,
                hours_worked REAL,
                FOREIGN KEY (staff_id) REFERENCES staff(staff_id)
            );
        `;
        const createAbsencesTable = `
            CREATE TABLE IF NOT EXISTS absences (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                staff_id TEXT NOT NULL,
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                reason TEXT,
                hours_impact REAL,
                FOREIGN KEY (staff_id) REFERENCES staff(staff_id)
            );
        `;
        const createUsersTable = `
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'staff'
            );
        `;

        await this.db.run(createStaffTable);
        await this.db.run(createAttendanceTable);
        await this.db.run(createAbsencesTable);
        await this.db.run(createUsersTable);
    }

    async addUser(username, password, role = 'staff') {
        const password_hash = await bcrypt.hash(password, 10);
        const sql = `INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)`;
        return this.db.run(sql, [username, password_hash, role]);
    }

    async getUser(id) {
        const sql = `SELECT * FROM users WHERE id = ?`;
        return this.db.get(sql, [id]);
    }

    async getUsersByUsername(username) {
        const sql = `SELECT * FROM users WHERE username = ?`;
        return this.db.get(sql, [username]);
    }

    async getUsers() {
        const sql = `SELECT id, username, role FROM users`;
        return this.db.all(sql);
    }

    async updateUser(userData) {
        const { id, username, role } = userData;
        const sql = `UPDATE users SET username = ?, role = ? WHERE id = ?`;
        return this.db.run(sql, [username, role, id]);
    }

    async deleteUser(id) {
        const sql = `DELETE FROM users WHERE id = ?`;
        return this.db.run(sql, [id]);
    }

    // Staff Management
    async addStaff(staffId, name) {
        const sql = `INSERT INTO staff (staff_id, name) VALUES (?, ?)`;
        return this.db.run(sql, [staffId, name]);
    }

    async getStaff() {
        const sql = `SELECT * FROM staff`;
        return this.db.all(sql);
    }

    async deleteStaff(id) {
        const sql = `DELETE FROM staff WHERE id = ?`;
        return this.db.run(sql, [id]);
    }

    // Attendance Records
    async addAttendance(staffId, checkInTime) {
        const sql = `INSERT INTO attendance (staff_id, check_in_time) VALUES (?, ?)`;
        return this.db.run(sql, [staffId, checkInTime]);
    }

    async updateAttendance(staffId, checkOutTime, hoursWorked) {
        const sql = `UPDATE attendance SET check_out_time = ?, hours_worked = ? WHERE staff_id = ? AND check_out_time IS NULL`;
        return this.db.run(sql, [checkOutTime, hoursWorked, staffId]);
    }

    async getAttendance(filters = {}) {
        let sql = `SELECT * FROM attendance WHERE 1=1`;
        const params = [];
        if (filters.date) {
            sql += ` AND DATE(check_in_time) = ?`;
            params.push(filters.date);
        }
        if (filters.staffId) {
            sql += ` AND staff_id = ?`;
            params.push(filters.staffId);
        }
        return this.db.all(sql + ' ORDER BY check_in_time DESC', params);
    }

    async deleteAttendance(id) {
        const sql = `DELETE FROM attendance WHERE id = ?`;
        return this.db.run(sql, [id]);
    }

    // Absences
    async addAbsence({ staff_id, start_date, end_date, reason, hours_impact }) {
        const sql = `INSERT INTO absences (staff_id, start_date, end_date, reason, hours_impact) VALUES (?, ?, ?, ?, ?)`;
        return this.db.run(sql, [staff_id, start_date, end_date, reason, hours_impact]);
    }

    async getAbsences() {
        const sql = `SELECT * FROM absences`;
        return this.db.all(sql);
    }

    async deleteAbsence(id) {
        const sql = `DELETE FROM absences WHERE id = ?`;
        return this.db.run(sql, [id]);
    }

    async updateAbsence({ id, staff_id, start_date, end_date, reason, hours_impact }) {
        const sql = `UPDATE absences SET staff_id = ?, start_date = ?, end_date = ?, reason = ?, hours_impact = ? WHERE id = ?`;
        return this.db.run(sql, [staff_id, start_date, end_date, reason, hours_impact, id]);
    }

    // Reports
    async getDailyAttendanceReport(date) {
        const sql = `
            SELECT
                staff_id,
                check_in_time,
                check_out_time,
                hours_worked
            FROM
                attendance
            WHERE
                DATE(check_in_time) = ?
            ORDER BY
                check_in_time ASC
        `;
        return this.db.all(sql, [date]);
    }

    async getStaffTotalHoursReport(startDate, endDate) {
        return new Promise((resolve, reject) => {
            const sql = `
                SELECT
                    s.staff_id,
                    s.name,
                    COALESCE(SUM(a.hours_worked), 0) AS total_hours
                FROM
                    staff s
                LEFT JOIN
                    attendance a ON s.staff_id = a.staff_id AND DATE(a.check_in_time) BETWEEN ? AND ?
                GROUP BY
                    s.staff_id
                ORDER BY
                    total_hours DESC
            `;
            this.db.all(sql, [startDate, endDate], (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    // Kiosk Mode
    async handleKioskAction(staffId, action) {
        const now = new Date().toISOString();
        if (action === 'checkin') {
            const lastAttendance = await this.db.get(`SELECT * FROM attendance WHERE staff_id = ? AND check_out_time IS NULL`, [staffId]);
            if (lastAttendance) {
                return { success: false, message: 'Already checked in.' };
            }
            await this.addAttendance(staffId, now);
            return { success: true, message: 'Checked in successfully.' };
        } else if (action === 'checkout') {
            const lastAttendance = await this.db.get(`SELECT * FROM attendance WHERE staff_id = ? AND check_out_time IS NULL`, [staffId]);
            if (!lastAttendance) {
                return { success: false, message: 'Not currently checked in.' };
            }
            const checkInTime = new Date(lastAttendance.check_in_time);
            const checkOutTime = new Date(now);
            const hoursWorked = (checkOutTime - checkInTime) / (1000 * 60 * 60);
            await this.db.run(`UPDATE attendance SET check_out_time = ?, hours_worked = ? WHERE id = ?`, [now, hoursWorked, lastAttendance.id]);
            return { success: true, message: 'Checked out successfully.' };
        }
        return { success: false, message: 'Invalid action.' };
    }
}

const database = new Database();
database.init();

module.exports = database;