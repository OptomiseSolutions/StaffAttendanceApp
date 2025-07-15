// Load environment variables from .env file
require('dotenv').config();

const express = require('express');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors'); // Import cors middleware

const app = express();
const port = process.env.PORT || 3000;

// --- Middleware ---
app.use(express.json()); // For parsing application/json
app.use(cors()); // Enable CORS for all routes

// --- PostgreSQL Connection Pool ---
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_DATABASE,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false // Use SSL if DB_SSL is true
});

// Test DB connection
pool.connect()
    .then(client => {
        console.log('Successfully connected to PostgreSQL database!');
        client.release(); // Release the client back to the pool
    })
    .catch(err => {
        console.error('Error connecting to PostgreSQL database:', err.stack);
        process.exit(1); // Exit process if database connection fails
    });

// --- JWT Secret from Environment Variable ---
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
    console.error('FATAL ERROR: JWT_SECRET is not defined in .env file.');
    process.exit(1); // Exit if JWT secret is missing
}

// --- Authentication Middleware ---
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Format: "Bearer TOKEN"

    if (token == null) {
        return res.status(401).json({ message: 'Authentication token required.' });
    }

    jwt.verify(token, jwtSecret, (err, user) => {
        if (err) {
            console.error('JWT verification error:', err.message);
            return res.status(403).json({ message: 'Invalid or expired token.' });
        }
        req.user = user; // decoded payload (e.g., { username: 'admin' })
        next();
    });
}

// --- Helper for calculating hours worked ---
function calculateHoursWorked(checkIn, checkOut) {
    if (!checkIn || !checkOut) return null;
    const inTime = new Date(checkIn);
    const outTime = new Date(checkOut);
    const diffMs = outTime - inTime;
    return (diffMs / (1000 * 60 * 60)).toFixed(2); // Convert ms to hours, 2 decimal places
}

// --- Routes ---

// Admin Login
app.post('/api/admin/login', async (req, res) => {
    const { username, password } = req.body;

    // Check environment variables for admin credentials
    const adminUsername = process.env.ADMIN_USERNAME;
    const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

    if (!adminUsername || !adminPasswordHash) {
        console.error('ADMIN_USERNAME or ADMIN_PASSWORD_HASH not set in .env');
        return res.status(500).json({ message: 'Admin credentials not configured on server.' });
    }

    if (username !== adminUsername) {
        return res.status(401).json({ message: 'Invalid username or password.' });
    }

    try {
        const isPasswordValid = await bcrypt.compare(password, adminPasswordHash);

        if (!isPasswordValid) {
            return res.status(401).json({ message: 'Invalid username or password.' });
        }

        // Generate JWT token
        const token = jwt.sign({ username: username, role: 'admin' }, jwtSecret, { expiresIn: '1h' });
        res.json({ message: 'Login successful!', token });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error during login.' });
    }
});

// Staff Check-in (Public - no authentication required)
app.post('/api/checkin', async (req, res) => {
    const { staffId } = req.body;
    const checkInTime = new Date();

    if (!staffId) {
        return res.status(400).json({ message: 'Staff ID is required.' });
    }

    try {
        // Check if staff member exists
        const staffResult = await pool.query('SELECT * FROM staff_members WHERE staff_id = $1', [staffId]);
        if (staffResult.rows.length === 0) {
            return res.status(404).json({ message: 'Staff member not found.' });
        }

        // Check if there's an existing active check-in for this staff
        const activeCheckInResult = await pool.query(
            'SELECT * FROM staff_attendance WHERE staff_id = $1 AND check_out_time IS NULL',
            [staffId]
        );

        if (activeCheckInResult.rows.length > 0) {
            return res.status(409).json({ message: 'Already checked in. Please check out first.' });
        }

        const result = await pool.query(
            'INSERT INTO staff_attendance (staff_id, check_in_time) VALUES ($1, $2) RETURNING *',
            [staffId, checkInTime]
        );
        res.status(201).json({ message: 'Check-in successful!', record: result.rows[0] });
    } catch (error) {
        console.error('Error during check-in:', error);
        res.status(500).json({ message: 'Server error during check-in.', error: error.message });
    }
});

// Staff Check-out (Public - no authentication required)
app.post('/api/checkout', async (req, res) => {
    const { staffId } = req.body;
    const checkOutTime = new Date();

    if (!staffId) {
        return res.status(400).json({ message: 'Staff ID is required.' });
    }

    try {
        // Find the active check-in for this staff
        const activeCheckInResult = await pool.query(
            'SELECT * FROM staff_attendance WHERE staff_id = $1 AND check_out_time IS NULL ORDER BY check_in_time DESC LIMIT 1',
            [staffId]
        );

        if (activeCheckInResult.rows.length === 0) {
            return res.status(404).json({ message: 'No active check-in found for this staff ID.' });
        }

        const attendanceRecord = activeCheckInResult.rows[0];
        const hoursWorked = calculateHoursWorked(attendanceRecord.check_in_time, checkOutTime);

        const result = await pool.query(
            'UPDATE staff_attendance SET check_out_time = $1, hours_worked = $2 WHERE id = $3 RETURNING *',
            [checkOutTime, hoursWorked, attendanceRecord.id]
        );
        res.json({ message: 'Check-out successful!', record: result.rows[0], hoursWorked });
    } catch (error) {
        console.error('Error during check-out:', error);
        res.status(500).json({ message: 'Server error during check-out.', error: error.message });
    }
});

// --- Admin-only Routes (Requires Authentication) ---

// Add a new staff member
app.post('/api/admin/staff', authenticateToken, async (req, res) => {
    const { staffId, staffName } = req.body;

    if (!staffId || !staffName) {
        return res.status(400).json({ message: 'Staff ID and Name are required.' });
    }

    try {
        const existingStaff = await pool.query('SELECT * FROM staff_members WHERE staff_id = $1', [staffId]);
        if (existingStaff.rows.length > 0) {
            return res.status(409).json({ message: 'Staff ID already exists.' });
        }

        const result = await pool.query(
            'INSERT INTO staff_members (staff_id, staff_name) VALUES ($1, $2) RETURNING *',
            [staffId, staffName]
        );
        res.status(201).json({ message: 'Staff member added successfully!', staff: result.rows[0] });
    } catch (error) {
        console.error('Error adding staff member:', error);
        res.status(500).json({ message: 'Server error adding staff member.', error: error.message });
    }
});

// Get all staff members
app.get('/api/admin/staff', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM staff_members ORDER BY staff_id');
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching staff members:', error);
        res.status(500).json({ message: 'Server error fetching staff members.', error: error.message });
    }
});

// Delete a staff member (and their associated attendance/absence records)
app.delete('/api/admin/staff/:staffId', authenticateToken, async (req, res) => {
    const { staffId } = req.params;
    try {
        await pool.query('BEGIN'); // Start transaction

        // Delete associated attendance records
        await pool.query('DELETE FROM staff_attendance WHERE staff_id = $1', [staffId]);
        // Delete associated absence records
        await pool.query('DELETE FROM staff_absences WHERE staff_id = $1', [staffId]);
        // Delete the staff member
        const result = await pool.query('DELETE FROM staff_members WHERE staff_id = $1 RETURNING *', [staffId]);

        if (result.rows.length === 0) {
            await pool.query('ROLLBACK'); // Rollback if staff not found
            return res.status(404).json({ message: 'Staff member not found.' });
        }

        await pool.query('COMMIT'); // Commit transaction
        res.json({ message: `Staff member ${staffId} and all associated records deleted successfully.` });
    } catch (error) {
        await pool.query('ROLLBACK'); // Rollback on error
        console.error('Error deleting staff member:', error);
        res.status(500).json({ message: 'Server error deleting staff member.', error: error.message });
    }
});

// Get attendance records (Admin only, with filters)
app.get('/api/attendance', authenticateToken, async (req, res) => {
    const { staffId, startDate, endDate } = req.query;

    let query = `
        SELECT
            sa.id,
            sa.staff_id,
            sm.staff_name,  -- Explicitly selecting staff_name from staff_members
            sa.check_in_time,
            sa.check_out_time,
            sa.hours_worked
        FROM
            staff_attendance sa
        JOIN
            staff_members sm ON sa.staff_id = sm.staff_id -- Joining the tables here!
        WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    if (staffId) {
        query += ` AND sa.staff_id = $${paramIndex++}`; // Use sa.staff_id for clarity
        params.push(staffId);
    }
    if (startDate) {
        query += ` AND sa.check_in_time >= $${paramIndex++}`; // Use sa.check_in_time
        params.push(startDate);
    }
    if (endDate) {
        query += ` AND sa.check_in_time <= $${paramIndex++}`; // Use sa.check_in_time
        params.push(endDate);
    }
    query += ' ORDER BY sa.check_in_time DESC'; // Order by sa.check_in_time

    try {
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching attendance records:', error);
        res.status(500).json({ message: 'Server error fetching attendance records.', error: error.message });
    }
});

// Get a single attendance record by ID (for editing)
app.get('/api/attendance/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query('SELECT * FROM staff_attendance WHERE id = $1', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Attendance record not found.' });
        }
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error fetching attendance record by ID:', error);
        res.status(500).json({ message: 'Server error fetching attendance record.', error: error.message });
    }
});


// Update an attendance record (Admin only)
app.put('/api/attendance/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const { checkInTime, checkOutTime } = req.body;

    if (!checkInTime) {
        return res.status(400).json({ message: 'Check-in time is required.' });
    }

    try {
        const checkIn = new Date(checkInTime);
        const checkOut = checkOutTime ? new Date(checkOutTime) : null;
        const hoursWorked = calculateHoursWorked(checkIn, checkOut);

        const result = await pool.query(
            'UPDATE staff_attendance SET check_in_time = $1, check_out_time = $2, hours_worked = $3 WHERE id = $4 RETURNING *',
            [checkIn, checkOut, hoursWorked, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Attendance record not found.' });
        }
        res.json({ message: 'Attendance record updated successfully!', record: result.rows[0] });
    } catch (error) {
        console.error('Error updating attendance record:', error);
        res.status(500).json({ message: 'Server error updating attendance record.', error: error.message });
    }
});

// Delete an attendance record (Admin only)
app.delete('/api/attendance/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query('DELETE FROM staff_attendance WHERE id = $1 RETURNING *', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Attendance record not found.' });
        }
        res.json({ message: 'Attendance record deleted successfully!' });
    } catch (error) {
        console.error('Error deleting attendance record:', error);
        res.status(500).json({ message: 'Server error deleting attendance record.', error: error.message });
    }
});

// Export attendance records to CSV (Admin only)
app.get('/api/attendance/export-csv', authenticateToken, async (req, res) => {
    const { staffId, startDate, endDate } = req.query;

    let query = `
        SELECT
            sa.id,
            sa.staff_id,
            sm.staff_name,
            sa.check_in_time,
            sa.check_out_time,
            sa.hours_worked
        FROM
            staff_attendance sa
        JOIN
            staff_members sm ON sa.staff_id = sm.staff_id
        WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    if (staffId) {
        query += ` AND sa.staff_id = $${paramIndex++}`;
        params.push(staffId);
    }
    if (startDate) {
        query += ` AND sa.check_in_time >= $${paramIndex++}`;
        params.push(startDate);
    }
    if (endDate) {
        query += ` AND sa.check_in_time <= $${paramIndex++}`;
        params.push(endDate);
    }
    query += ' ORDER BY sa.check_in_time DESC';

    try {
        const result = await pool.query(query, params);
        const records = result.rows;

        if (records.length === 0) {
            return res.status(404).send('No attendance records found for the selected criteria.');
        }

        // CSV Header
        const header = ['ID', 'Staff ID', 'Staff Name', 'Check-in Time', 'Check-out Time', 'Hours Worked'];
        const csvRows = [
            header.join(',')
        ];

        // CSV Data
        records.forEach(record => {
            const row = [
                record.id,
                record.staff_id,
                `"${record.staff_name.replace(/"/g, '""')}"`, // Handle commas in names
                new Date(record.check_in_time).toLocaleString(),
                record.check_out_time ? new Date(record.check_out_time).toLocaleString() : '',
                record.hours_worked || '0.00'
            ];
            csvRows.push(row.join(','));
        });

        res.header('Content-Type', 'text/csv');
        res.attachment(`attendance_report_${new Date().toISOString().split('T')[0]}.csv`);
        res.send(csvRows.join('\n'));

    } catch (error) {
        console.error('Error exporting attendance records to CSV:', error);
        res.status(500).json({ message: 'Server error exporting attendance records.', error: error.message });
    }
});

// Add a new absence record
app.post('/api/admin/absences', authenticateToken, async (req, res) => {
    const { staffId, absenceType, startDate, endDate, reason, approvedBy } = req.body;

    if (!staffId || !absenceType || !startDate || !endDate) {
        return res.status(400).json({ message: 'Staff ID, Type, Start Date, and End Date are required.' });
    }

    try {
        // Check if staff member exists
        const staffResult = await pool.query('SELECT * FROM staff_members WHERE staff_id = $1', [staffId]);
        if (staffResult.rows.length === 0) {
            return res.status(404).json({ message: 'Staff member not found.' });
        }

        const result = await pool.query(
            `INSERT INTO staff_absences (staff_id, absence_type, start_date, end_date, reason, approved_by)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [staffId, absenceType, new Date(startDate), new Date(endDate), reason, approvedBy]
        );
        res.status(201).json({ message: 'Absence record added successfully!', absence: result.rows[0] });
    } catch (error) {
        console.error('Error adding absence record:', error);
        res.status(500).json({ message: 'Server error adding absence record.', error: error.message });
    }
});

// Get all absence records (with filters)
app.get('/api/admin/absences', authenticateToken, async (req, res) => {
    const { staffId, absenceType, startDate, endDate } = req.query;

    let query = `
        SELECT
            sa.id,
            sa.staff_id,
            sm.staff_name,
            sa.absence_type,
            sa.start_date,
            sa.end_date,
            sa.reason,
            sa.approved_by
        FROM
            staff_absences sa
        JOIN
            staff_members sm ON sa.staff_id = sm.staff_id
        WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (staffId) {
        query += ` AND sa.staff_id = $${paramIndex++}`;
        params.push(staffId);
    }
    if (absenceType) {
        query += ` AND sa.absence_type = $${paramIndex++}`;
        params.push(absenceType);
    }
    if (startDate) {
        query += ` AND sa.start_date >= $${paramIndex++}`;
        params.push(startDate);
    }
    if (endDate) {
        query += ` AND sa.end_date <= $${paramIndex++}`;
        params.push(endDate);
    }
    query += ' ORDER BY sa.start_date DESC';

    try {
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching absence records:', error);
        res.status(500).json({ message: 'Server error fetching absence records.', error: error.message });
    }
});

// Get a single absence record by ID (for editing)
app.get('/api/admin/absences/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query('SELECT * FROM staff_absences WHERE id = $1', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Absence record not found.' });
        }
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error fetching absence record by ID:', error);
        res.status(500).json({ message: 'Server error fetching absence record.', error: error.message });
    }
});

// Update an absence record
app.put('/api/admin/absences/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const { staffId, absenceType, startDate, endDate, reason, approvedBy } = req.body;

    if (!staffId || !absenceType || !startDate || !endDate) {
        return res.status(400).json({ message: 'All required fields must be provided.' });
    }

    try {
        const result = await pool.query(
            `UPDATE staff_absences SET staff_id = $1, absence_type = $2, start_date = $3,
             end_date = $4, reason = $5, approved_by = $6 WHERE id = $7 RETURNING *`,
            [staffId, absenceType, new Date(startDate), new Date(endDate), reason, approvedBy, id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Absence record not found.' });
        }
        res.json({ message: 'Absence record updated successfully!', absence: result.rows[0] });
    } catch (error) {
        console.error('Error updating absence record:', error);
        res.status(500).json({ message: 'Server error updating absence record.', error: error.message });
    }
});

// Delete an absence record
app.delete('/api/admin/absences/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query('DELETE FROM staff_absences WHERE id = $1 RETURNING *', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Absence record not found.' });
        }
        res.json({ message: 'Absence record deleted successfully!' });
    } catch (error) {
        console.error('Error deleting absence record:', error);
        res.status(500).json({ message: 'Server error deleting absence record.', error: error.message });
    }
});

// Get total hours worked report
app.get('/api/admin/reports/total-hours', authenticateToken, async (req, res) => {
    const { startDate, endDate, staffId } = req.query;

    if (!startDate || !endDate) {
        return res.status(400).json({ message: 'Start date and End date are required for the report.' });
    }

    let query = `
        SELECT
            sa.staff_id,
            sm.staff_name,
            SUM(sa.hours_worked) AS total_hours
        FROM
            staff_attendance sa
        JOIN
            staff_members sm ON sa.staff_id = sm.staff_id
        WHERE
            sa.check_in_time >= $1 AND sa.check_in_time <= $2
    `;
    const params = [startDate, endDate];
    let paramIndex = 3;

    if (staffId) {
        query += ` AND sa.staff_id = $${paramIndex++}`;
        params.push(staffId);
    }

    query += `
        GROUP BY
            sa.staff_id, sm.staff_name
        ORDER BY
            sm.staff_name
    `;

    try {
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (error) {
        console.error('Error generating total hours report:', error);
        res.status(500).json({ message: 'Server error generating report.', error: error.message });
    }
});


// --- Server Start ---
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});