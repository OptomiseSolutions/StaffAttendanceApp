// app/StaffAttendanceBackend/index.js

const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const initializeDatabase = require('./database');
const path = require('path');
const { Parser } = require('json2csv');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, '..', 'public')));

const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_here_please_change_this_to_a_random_string';

const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) return res.status(401).json({ message: 'Authorization token required.' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            console.error("JWT verification error:", err);
            return res.status(403).json({ message: 'Invalid or expired token.' });
        }
        req.user = user;
        next();
    });
};

async function startServer() {
    const db = await initializeDatabase();

    // --- API Routes ---

    // Login Endpoint
    app.post('/api/login', async (req, res) => {
        const { username, password } = req.body;
        try {
            const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);

            if (user && await bcrypt.compare(password, user.password)) {
                const accessToken = jwt.sign({ username: user.username }, JWT_SECRET, { expiresIn: '1h' });
                res.json({ message: 'Login successful', token: accessToken });
            } else {
                res.status(401).json({ message: 'Invalid credentials' });
            }
        } catch (error) {
            console.error('Login error:', error);
            res.status(500).json({ message: 'Internal server error' });
        }
    });

    // Get all attendance records (protected)
    app.get('/api/attendance', authenticateToken, async (req, res) => {
        try {
            const records = await db.all(`
                SELECT
                    a.id,
                    a.staffId,
                    s.name AS staffName,
                    a.timestamp,
                    a.type
                FROM attendance a
                LEFT JOIN staff s ON a.staffId = s.staffId
                ORDER BY a.timestamp DESC
            `);
            res.json(records);
        } catch (error) {
            console.error('Error fetching attendance:', error);
            res.status(500).json({ message: 'Internal server error' });
        }
    });

    // Add new attendance record (protected)
    app.post('/api/attendance/add', authenticateToken, async (req, res) => {
        const { staffId, timestamp, type } = req.body;
        if (!staffId || !timestamp || !type) {
            return res.status(400).json({ message: 'Staff ID, timestamp, and type are required.' });
        }
        try {
            const staffExists = await db.get('SELECT 1 FROM staff WHERE staffId = ?', [staffId]);
            if (!staffExists) {
                return res.status(404).json({ message: 'Staff ID does not exist. Please add staff first.' });
            }

            await db.run('INSERT INTO attendance (staffId, timestamp, type) VALUES (?, ?, ?)', [staffId, timestamp, type]);
            res.status(201).json({ message: 'Attendance record added successfully.' });
        } catch (error) {
            console.error('Error adding attendance record:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Update attendance record (protected)
    app.put('/api/attendance/:id', authenticateToken, async (req, res) => {
        const { id } = req.params;
        const { staffId, timestamp, type } = req.body;
        if (!staffId || !timestamp || !type) {
            return res.status(400).json({ message: 'Staff ID, timestamp, and type are required.' });
        }
        try {
            const staffExists = await db.get('SELECT 1 FROM staff WHERE staffId = ?', [staffId]);
            if (!staffExists) {
                return res.status(404).json({ message: 'Staff ID does not exist. Please add staff first.' });
            }

            const result = await db.run(
                'UPDATE attendance SET staffId = ?, timestamp = ?, type = ? WHERE id = ?',
                [staffId, timestamp, type, id]
            );
            if (result.changes > 0) {
                res.json({ message: 'Attendance record updated successfully.' });
            } else {
                res.status(404).json({ message: 'Attendance record not found.' });
            }
        } catch (error) {
            console.error('Error updating attendance record:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Delete attendance record (protected)
    app.delete('/api/attendance/:id', authenticateToken, async (req, res) => {
        const { id } = req.params;
        try {
            const result = await db.run('DELETE FROM attendance WHERE id = ?', [id]);
            if (result.changes > 0) {
                res.json({ message: 'Record deleted successfully' });
            } else {
                res.status(404).json({ message: 'Record not found' });
            }
        } catch (error) {
            console.error('Error deleting attendance record:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Check-in endpoint (from kiosk) - Now validates staffId against staff table and previous action
    app.post('/api/checkin', async (req, res) => {
        const { staffId } = req.body;
        if (!staffId) {
            return res.status(400).json({ message: 'Staff ID is required.' });
        }
        try {
            const staffMember = await db.get('SELECT name FROM staff WHERE staffId = ?', [staffId]);
            if (!staffMember) {
                return res.status(404).json({ message: 'Invalid Staff ID. Please contact administration.' });
            }

            const lastRecord = await db.get(
                'SELECT type FROM attendance WHERE staffId = ? ORDER BY timestamp DESC LIMIT 1',
                [staffId]
            );

            if (lastRecord && lastRecord.type === 'checkin') {
                return res.status(409).json({ message: `${staffMember.name} is already checked in.` });
            }

            const timestamp = new Date().toISOString();
            await db.run('INSERT INTO attendance (staffId, timestamp, type) VALUES (?, ?, ?)', [staffId, timestamp, 'checkin']);
            res.status(201).json({ message: `${staffMember.name} checked in successfully.`, staffName: staffMember.name });
        } catch (error) {
                console.error('Check-in error:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Check-out endpoint (from kiosk) - Now validates staffId against staff table and previous action
    app.post('/api/checkout', async (req, res) => {
        const { staffId } = req.body;
        if (!staffId) {
            return res.status(400).json({ message: 'Staff ID is required.' });
        }
        try {
            const staffMember = await db.get('SELECT name FROM staff WHERE staffId = ?', [staffId]);
            if (!staffMember) {
                return res.status(404).json({ message: 'Invalid Staff ID. Please contact administration.' });
            }

            const lastRecord = await db.get(
                'SELECT type FROM attendance WHERE staffId = ? ORDER BY timestamp DESC LIMIT 1',
                [staffId]
            );

            if (!lastRecord || lastRecord.type === 'checkout') {
                return res.status(409).json({ message: `${staffMember.name} is already checked out or has no prior check-in.` });
            }

            const timestamp = new Date().toISOString();
            await db.run('INSERT INTO attendance (staffId, timestamp, type) VALUES (?, ?, ?)', [staffId, timestamp, 'checkout']);
            res.status(201).json({ message: `${staffMember.name} checked out successfully.`, staffName: staffMember.name });
        } catch (error) {
            console.error('Check-out error:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // --- STAFF MANAGEMENT ENDPOINTS ---

    // Get all staff
    app.get('/api/staff', authenticateToken, async (req, res) => {
        try {
            const staff = await db.all('SELECT id, staffId, name FROM staff ORDER BY name ASC');
            res.json(staff);
        } catch (error) {
            console.error('Error fetching staff:', error);
            res.status(500).json({ message: 'Internal server error' });
        }
    });

    // Add new staff
    app.post('/api/staff/add', authenticateToken, async (req, res) => {
        const { staffId, name } = req.body;
        if (!staffId || !name) {
            return res.status(400).json({ message: 'Staff ID and Name are required.' });
        }
        try {
            const existingStaff = await db.get('SELECT staffId FROM staff WHERE staffId = ?', [staffId]);
            if (existingStaff) {
                return res.status(409).json({ message: 'Staff ID already exists.' });
            }
            await db.run('INSERT INTO staff (staffId, name) VALUES (?, ?)', [staffId, name]);
            res.status(201).json({ message: `Staff "${name}" (${staffId}) added successfully.` });
        } catch (error) {
            console.error('Error adding staff:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Update staff
    app.put('/api/staff/:id', authenticateToken, async (req, res) => {
        const { id } = req.params;
        const { staffId, name } = req.body;
        if (!staffId || !name) {
            return res.status(400).json({ message: 'Staff ID and Name are required.' });
        }
        try {
            const conflict = await db.get('SELECT id FROM staff WHERE staffId = ? AND id != ?', [staffId, id]);
            if (conflict) {
                return res.status(409).json({ message: 'Staff ID already exists for another staff member.' });
            }

            const result = await db.run('UPDATE staff SET staffId = ?, name = ? WHERE id = ?', [staffId, name, id]);
            if (result.changes > 0) {
                res.json({ message: `Staff ID ${staffId} updated successfully.` });
            } else {
                res.status(404).json({ message: 'Staff member not found.' });
            }
        } catch (error) {
            console.error('Error updating staff:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Delete staff
    app.delete('/api/staff/:id', authenticateToken, async (req, res) => {
        const { id } = req.params;
        try {
            const result = await db.run('DELETE FROM staff WHERE id = ?', [id]);
            if (result.changes > 0) {
                res.json({ message: 'Staff member deleted successfully.' });
            } else {
                res.status(404).json({ message: 'Staff member not found.' });
            }
        } catch (error) {
            console.error('Error deleting staff:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // --- ABSENCE MANAGEMENT ENDPOINTS ---

    // Get all absences
    app.get('/api/absences', authenticateToken, async (req, res) => {
        try {
            const absences = await db.all(`
                SELECT
                    a.id,
                    a.staffId,
                    s.name AS staffName,
                    a.startDate,
                    a.endDate,
                    a.reason,
                    a.includeInWorkedHours
                FROM absences a
                LEFT JOIN staff s ON a.staffId = s.staffId
                ORDER BY a.startDate DESC
            `);
            res.json(absences);
        } catch (error) {
            console.error('Error fetching absences:', error);
            res.status(500).json({ message: 'Internal server error' });
        }
    });

    // Add new absence
    app.post('/api/absences/add', authenticateToken, async (req, res) => {
        const { staffId, startDate, endDate, reason, includeInWorkedHours } = req.body;
        if (!staffId || !startDate || !endDate || !reason || includeInWorkedHours === undefined) {
            return res.status(400).json({ message: 'All absence fields are required.' });
        }
        try {
            const staffExists = await db.get('SELECT 1 FROM staff WHERE staffId = ?', [staffId]);
            if (!staffExists) {
                return res.status(404).json({ message: 'Staff ID does not exist.' });
            }

            // Basic date validation (startDate <= endDate)
            if (new Date(startDate) > new Date(endDate)) {
                return res.status(400).json({ message: 'Start date cannot be after end date.' });
            }

            await db.run(
                'INSERT INTO absences (staffId, startDate, endDate, reason, includeInWorkedHours) VALUES (?, ?, ?, ?, ?)',
                [staffId, startDate, endDate, reason, includeInWorkedHours ? 1 : 0] // Store boolean as 0 or 1
            );
            res.status(201).json({ message: 'Absence record added successfully.' });
        } catch (error) {
            console.error('Error adding absence:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Update absence
    app.put('/api/absences/:id', authenticateToken, async (req, res) => {
        const { id } = req.params;
        const { staffId, startDate, endDate, reason, includeInWorkedHours } = req.body;
        if (!staffId || !startDate || !endDate || !reason || includeInWorkedHours === undefined) {
            return res.status(400).json({ message: 'All absence fields are required.' });
        }
        try {
            const staffExists = await db.get('SELECT 1 FROM staff WHERE staffId = ?', [staffId]);
            if (!staffExists) {
                return res.status(404).json({ message: 'Staff ID does not exist.' });
            }

            // Basic date validation (startDate <= endDate)
            if (new Date(startDate) > new Date(endDate)) {
                return res.status(400).json({ message: 'Start date cannot be after end date.' });
            }

            const result = await db.run(
                'UPDATE absences SET staffId = ?, startDate = ?, endDate = ?, reason = ?, includeInWorkedHours = ? WHERE id = ?',
                [staffId, startDate, endDate, reason, includeInWorkedHours ? 1 : 0, id]
            );
            if (result.changes > 0) {
                res.json({ message: 'Absence record updated successfully.' });
            } else {
                res.status(404).json({ message: 'Absence record not found.' });
            }
        } catch (error) {
            console.error('Error updating absence:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Delete absence
    app.delete('/api/absences/:id', authenticateToken, async (req, res) => {
        const { id } = req.params;
        try {
            const result = await db.run('DELETE FROM absences WHERE id = ?', [id]);
            if (result.changes > 0) {
                res.json({ message: 'Absence record deleted successfully.' });
            } else {
                res.status(404).json({ message: 'Absence record not found.' });
            }
        } catch (error) {
            console.error('Error deleting absence:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // --- USER MANAGEMENT ENDPOINTS ---

    // Get all users (for admin to see and select for reset)
    app.get('/api/users', authenticateToken, async (req, res) => {
        try {
            const users = await db.all('SELECT id, username FROM users');
            res.json(users);
        } catch (error) {
            console.error('Error fetching users:', error);
            res.status(500).json({ message: 'Internal server error' });
        }
    });

    // Reset user password (admin function)
    app.post('/api/users/reset-password', authenticateToken, async (req, res) => {
        const { username, newPassword } = req.body;

        if (!username || !newPassword) {
            return res.status(400).json({ message: 'Username and new password are required.' });
        }

        try {
            const hashedPassword = await bcrypt.hash(newPassword, 10);
            const result = await db.run('UPDATE users SET password = ? WHERE username = ?', [hashedPassword, username]);

            if (result.changes > 0) {
                res.json({ message: `Password for user ${username} reset successfully.` });
            } else {
                res.status(404).json({ message: 'User not found.' });
            }
        } catch (error) {
            console.error('Error resetting user password:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Add new user (admin function)
    app.post('/api/users/add', authenticateToken, async (req, res) => {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password are required.' });
        }

        try {
            const existingUser = await db.get('SELECT username FROM users WHERE username = ?', [username]);
            if (existingUser) {
                return res.status(409).json({ message: 'Username already exists.' });
            }

            const hashedPassword = await bcrypt.hash(password, 10);
            await db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hashedPassword]);
            res.status(201).json({ message: `User ${username} added successfully.` });
        } catch (error) {
            console.error('Error adding new user:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // Delete user (admin function)
    app.delete('/api/users/:username', authenticateToken, async (req, res) => {
        const { username } = req.params;
        if (username === req.user.username) {
            return res.status(403).json({ message: 'You cannot delete your own user account.' });
        }
        try {
            const result = await db.run('DELETE FROM users WHERE username = ?', [username]);
            if (result.changes > 0) {
                res.json({ message: `User "${username}" deleted successfully.` });
            } else {
                res.status(404).json({ message: 'User not found.' });
            }
        } catch (error) {
            console.error('Error deleting user:', error);
            res.status(500).json({ message: 'Internal server error.' });
        }
    });

    // --- REPORTING ENDPOINTS ---

    // Export Attendance to CSV (protected)
    app.get('/api/attendance/export', authenticateToken, async (req, res) => {
        try {
            const records = await db.all(`
                SELECT
                    a.id,
                    a.staffId,
                    s.name AS staffName,
                    a.timestamp,
                    a.type
                FROM attendance a
                LEFT JOIN staff s ON a.staffId = s.staffId
                ORDER BY a.timestamp ASC
            `);

            if (records.length === 0) {
                return res.status(404).json({ message: 'No attendance records to export.' });
            }

            const fields = ['id', 'staffId', 'staffName', 'timestamp', 'type'];
            const json2csvParser = new Parser({ fields });
            const csv = json2csvParser.parse(records);

            res.header('Content-Type', 'text/csv');
            res.attachment('attendance_report.csv');
            res.send(csv);

        } catch (error) {
            console.error('Error exporting attendance to CSV:', error);
            res.status(500).json({ message: 'Internal server error during export.' });
        }
    });

    // Get Worked Hours Report
    app.get('/api/reports/worked-hours', authenticateToken, async (req, res) => {
        const { staffId, startDate, endDate } = req.query;

        if (!staffId || !startDate || !endDate) {
            return res.status(400).json({ message: 'Staff ID, start date, and end date are required.' });
        }

        try {
            // Get staff member's name
            const staffMember = await db.get('SELECT name FROM staff WHERE staffId = ?', [staffId]);
            if (!staffMember) {
                return res.status(404).json({ message: 'Staff ID not found.' });
            }

            // Fetch attendance records for the period, sorted chronologically
            const attendanceRecords = await db.all(
                `SELECT timestamp, type FROM attendance
                 WHERE staffId = ? AND timestamp BETWEEN ? AND ?
                 ORDER BY timestamp ASC`,
                [staffId, new Date(startDate).toISOString(), new Date(endDate + 'T23:59:59.999Z').toISOString()]
            );

            let totalWorkedMilliseconds = 0;
            let checkinTime = null;

            for (const record of attendanceRecords) {
                const timestamp = new Date(record.timestamp).getTime(); // Convert to milliseconds

                if (record.type === 'checkin') {
                    // If there's an existing checkin without a checkout, it means the previous session was incomplete.
                    // We can either ignore it or mark an error. For now, we'll just start a new checkin.
                    checkinTime = timestamp;
                } else if (record.type === 'checkout') {
                    if (checkinTime !== null) {
                        // Valid pair found
                        totalWorkedMilliseconds += (timestamp - checkinTime);
                        checkinTime = null; // Reset for next pair
                    }
                    // If checkout without a preceding checkin, ignore.
                }
            }

            // Convert total milliseconds to hours and minutes
            const totalWorkedMinutes = Math.floor(totalWorkedMilliseconds / (1000 * 60));
            const hours = Math.floor(totalWorkedMinutes / 60);
            const minutes = totalWorkedMinutes % 60;

            // Fetch absences that "include in worked hours" for the same period
            const paidAbsences = await db.all(
                `SELECT startDate, endDate FROM absences
                 WHERE staffId = ? AND includeInWorkedHours = 1
                 AND ((startDate BETWEEN ? AND ?) OR (endDate BETWEEN ? AND ?) OR (? BETWEEN startDate AND endDate))`,
                [
                    staffId,
                    startDate, endDate, // Absences fully within range
                    startDate, endDate, // Absences starting within range
                    startDate // Absences ending within range, or spanning across the range
                ]
            );

            let totalPaidAbsenceMinutes = 0;
            paidAbsences.forEach(absence => {
                const absStartDate = new Date(absence.startDate);
                const absEndDate = new Date(absence.endDate);

                // Adjust absence period to only count days within the report range
                const effectiveStartDate = new Date(Math.max(absStartDate.getTime(), new Date(startDate).getTime()));
                const effectiveEndDate = new Date(Math.min(absEndDate.getTime(), new Date(endDate + 'T23:59:59.999Z').getTime()));

                // Calculate full days of absence. Simple daily calculation (e.g., 8 hours/day assumption)
                // For simplicity, we'll count whole days. A more complex system might account for partial days.
                let days = 0;
                let current = new Date(effectiveStartDate);
                // Ensure current date is correctly set to start of the day for accurate day counting
                current.setHours(0, 0, 0, 0);
                effectiveEndDate.setHours(0, 0, 0, 0); // Normalize end date too

                while (current <= effectiveEndDate) {
                    days++;
                    current.setDate(current.getDate() + 1);
                }
                // Assuming an 8-hour workday for paid leave calculation. Adjust as needed.
                totalPaidAbsenceMinutes += (days * 8 * 60); // 8 hours * 60 minutes
            });

            const finalTotalMinutes = totalWorkedMinutes + totalPaidAbsenceMinutes;
            const finalHours = Math.floor(finalTotalMinutes / 60);
            const finalMinutes = finalTotalMinutes % 60;

            res.json({
                staffId: staffId,
                staffName: staffMember.name,
                startDate: startDate,
                endDate: endDate,
                totalWorkedHours: `${hours} hours, ${minutes} minutes`,
                totalWorkedMinutes: totalWorkedMinutes, // Raw minutes for easier external use
                totalPaidAbsenceHours: `${Math.floor(totalPaidAbsenceMinutes / 60)} hours, ${totalPaidAbsenceMinutes % 60} minutes`,
                totalPaidAbsenceMinutes: totalPaidAbsenceMinutes,
                grandTotalHours: `${finalHours} hours, ${finalMinutes} minutes`,
                grandTotalMinutes: finalTotalMinutes
            });

        } catch (error) {
            console.error('Error calculating worked hours:', error);
            res.status(500).json({ message: 'Internal server error while calculating worked hours.' });
        }
    });

    // NEW: Get Absences Summary Report
    app.get('/api/reports/absences-summary', authenticateToken, async (req, res) => {
        const { staffId, startDate, endDate } = req.query; // staffId is optional now

        if (!startDate || !endDate) {
            return res.status(400).json({ message: 'Start date and end date are required.' });
        }

        try {
            let query = `
                SELECT
                    a.id,
                    a.staffId,
                    s.name AS staffName,
                    a.startDate,
                    a.endDate,
                    a.reason,
                    a.includeInWorkedHours
                FROM absences a
                LEFT JOIN staff s ON a.staffId = s.staffId
                WHERE (a.startDate BETWEEN ? AND ?) OR (a.endDate BETWEEN ? AND ?) OR (? BETWEEN a.startDate AND a.endDate)
            `;
            let params = [startDate, endDate, startDate, endDate, startDate]; // Check if absence overlaps with the period

            if (staffId) {
                query += ` AND a.staffId = ?`;
                params.push(staffId);
            }

            query += ` ORDER BY a.startDate DESC`;

            const absenceRecords = await db.all(query, params);

            // Calculate total days for each absence record within the given range
            const processedAbsences = absenceRecords.map(abs => {
                const absStartDate = new Date(abs.startDate);
                const absEndDate = new Date(abs.endDate);
                const reportStartDate = new Date(startDate);
                const reportEndDate = new Date(endDate);

                // Determine the effective start and end dates within the report period
                const effectiveStartDate = new Date(Math.max(absStartDate.getTime(), reportStartDate.getTime()));
                const effectiveEndDate = new Date(Math.min(absEndDate.getTime(), reportEndDate.getTime()));

                let days = 0;
                let current = new Date(effectiveStartDate);
                // Normalize to start of day for consistent day counting
                current.setHours(0, 0, 0, 0);
                effectiveEndDate.setHours(0, 0, 0, 0);

                while (current <= effectiveEndDate) {
                    days++;
                    current.setDate(current.getDate() + 1);
                }
                return { ...abs, durationDays: days };
            });

            // Optional: Aggregate by reason or staff for summary view
            const summaryByReason = {};
            const summaryByStaff = {};

            processedAbsences.forEach(abs => {
                // By Reason
                if (!summaryByReason[abs.reason]) {
                    summaryByReason[abs.reason] = 0;
                }
                summaryByReason[abs.reason] += abs.durationDays;

                // By Staff
                if (!summaryByStaff[abs.staffName]) {
                    summaryByStaff[abs.staffName] = { totalDays: 0, reasons: {} };
                }
                summaryByStaff[abs.staffName].totalDays += abs.durationDays;
                if (!summaryByStaff[abs.staffName].reasons[abs.reason]) {
                    summaryByStaff[abs.staffName].reasons[abs.reason] = 0;
                }
                summaryByStaff[abs.staffName].reasons[abs.reason] += abs.durationDays;
            });

            res.json({
                startDate: startDate,
                endDate: endDate,
                filterStaffId: staffId || 'All Staff',
                absences: processedAbsences, // Detailed list
                summaryByReason: summaryByReason,
                summaryByStaff: summaryByStaff
            });

        } catch (error) {
            console.error('Error fetching absence summary:', error);
            res.status(500).json({ message: 'Internal server error while fetching absence summary.' });
        }
    });

    // Start the Express server
    app.listen(port, () => {
        console.log(`Backend server running internally on port ${port}`);
    });
}

startServer();