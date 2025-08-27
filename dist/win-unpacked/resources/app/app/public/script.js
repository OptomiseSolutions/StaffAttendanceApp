// app/public/script.js

// --- Helper Functions ---

// Function to display messages or alerts
function displayMessage(elementId, message, isError = false) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = message;
        element.style.color = isError ? 'red' : 'green';
        element.style.display = 'block';
        // Clear message after 5 seconds, but only if it's not a persistent update status
        if (elementId !== 'updateStatus') {
            setTimeout(() => {
                element.style.display = 'none';
                element.textContent = '';
            }, 5000);
        }
    } else {
        console.warn(`Attempted to display message to non-existent element: ${elementId}`);
    }
}

// --- Section Management Functions ---

// Function to handle showing/hiding main sections (login, dashboard)
function showMainSection(sectionId) {
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('dashboardSection').style.display = 'none';

    document.getElementById(sectionId).style.display = 'block';

    // When dashboard is shown, default to attendance view
    if (sectionId === 'dashboardSection') {
        showContentSection('attendanceSection'); // Call the new function
    }
}

// Function to handle showing/hiding content sections within the dashboard
function showContentSection(contentSectionId) {
    // Hide all content sections within the dashboard
    document.querySelectorAll('.content-section').forEach(content => {
        content.style.display = 'none';
    });

    // Show the requested content section
    document.getElementById(contentSectionId).style.display = 'block';

    // Perform specific data fetches for the shown section
    if (contentSectionId === 'attendanceSection') {
        fetchCurrentAttendance();
        populateStaffSelects();
    } else if (contentSectionId === 'staffManagementSection') {
        fetchStaff();
    } else if (contentSectionId === 'absencesSection') {
        populateAbsenceStaffSelect(); // Or just populateStaffSelects() if it covers all
    } else if (contentSectionId === 'reportsSection') {
        populateReportStaffSelects();
    } else if (contentSectionId === 'userManagementSection') {
        fetchUsers();
    }
}


// --- IPC Communication (Renderer to Main) ---
// This assumes 'window.electronAPI' is exposed via preload.js
// Example: window.electronAPI.login({ username, password });

// --- Authentication ---
async function checkLoginStatus() {
    try {
        const { success, role } = await window.electronAPI.checkAuthStatus();
        if (success) {
            showMainSection('dashboardSection'); // Use showMainSection here
            updateUIBasedOnRole(role);
        } else {
            showMainSection('loginSection'); // Use showMainSection here
        }
    } catch (error) {
        console.error('Failed to check auth status:', error);
        displayMessage('loginMessage', 'Application error: Could not verify login status.', true);
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    try {
        const result = await window.electronAPI.login({ username, password });
        if (result.success) {
            displayMessage('loginMessage', result.message);
            showMainSection('dashboardSection'); // Use showMainSection here
            updateUIBasedOnRole(result.role);
        } else {
            displayMessage('loginMessage', result.message, true);
        }
    } catch (error) {
        console.error('Login error:', error);
        displayMessage('loginMessage', `Login failed: ${error.message}`, true);
    }
}

async function handleLogout() {
    try {
        await window.electronAPI.logout();
        showMainSection('loginSection'); // Use showMainSection here
        displayMessage('loginMessage', 'Logged out successfully.');
        // Optionally clear fields
        document.getElementById('username').value = '';
        document.getElementById('password').value = '';
    } catch (error) {
        console.error('Logout error:', error);
        displayMessage('loginMessage', `Logout failed: ${error.message}`, true);
    }
}

function updateUIBasedOnRole(role) {
    // Hide all role-specific navigation items by default
    document.getElementById('navUserManagement').style.display = 'none';
    document.getElementById('navStaffManagement').style.display = 'none';
    document.getElementById('navAbsences').style.display = 'none';
    document.getElementById('navReports').style.display = 'none';

    // Show items based on role
    if (role === 'admin') {
        document.getElementById('navUserManagement').style.display = 'list-item';
        document.getElementById('navStaffManagement').style.display = 'list-item';
        document.getElementById('navAbsences').style.display = 'list-item';
        document.getElementById('navReports').style.display = 'list-item';
    } else if (role === 'staff') {
        // Staff might only see attendance or specific reports
        // Example: Staff can only see 'View Attendance' and 'Reports'
        document.getElementById('navReports').style.display = 'list-item';
        // Hide staff/user/absence management for staff role
    }
    // Set default view upon login - showMainSection('dashboardSection') already does this
}


// --- Staff Management ---
async function fetchStaff() {
    const staffListDiv = document.getElementById('staffList');
    staffListDiv.innerHTML = 'Loading staff...';
    try {
        const staff = await window.electronAPI.getStaff();
        staffListDiv.innerHTML = ''; // Clear loading message
        if (staff.length === 0) {
            staffListDiv.innerHTML = '<p>No staff members found.</p>';
            return;
        }
        const table = document.createElement('table');
        table.innerHTML = `
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Contact</th>
                    <th>Role</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
            </tbody>
        `;
        const tbody = table.querySelector('tbody');
        staff.forEach(member => {
            const row = tbody.insertRow();
            row.insertCell().textContent = member.id;
            row.insertCell().textContent = member.name;
            row.insertCell().textContent = member.contact || 'N/A';
            row.insertCell().textContent = member.role;
            const actionsCell = row.insertCell();
            const editBtn = document.createElement('button');
            editBtn.textContent = 'Edit';
            editBtn.onclick = () => openEditStaffModal(member);
            actionsCell.appendChild(editBtn);

            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.onclick = () => deleteStaff(member.id);
            actionsCell.appendChild(deleteBtn);
        });
        staffListDiv.appendChild(table);
    } catch (error) {
        console.error('Error fetching staff:', error);
        displayMessage('staffMessage', `Failed to fetch staff: ${error.message}`, true);
        staffListDiv.innerHTML = '<p>Error loading staff data.</p>';
    }
}

async function handleAddStaff(event) {
    event.preventDefault();
    const name = document.getElementById('staffName').value;
    const contact = document.getElementById('staffContact').value;
    const role = document.getElementById('staffRole').value;

    try {
        await window.electronAPI.addStaff({ name, contact, role });
        displayMessage('staffMessage', 'Staff member added successfully!');
        document.getElementById('addStaffForm').reset();
        fetchStaff();
        populateStaffSelects(); // Update staff selects across app
    } catch (error) {
        console.error('Error adding staff:', error);
        displayMessage('staffMessage', `Failed to add staff: ${error.message}`, true);
    }
}

async function openEditStaffModal(staff) {
    const modal = document.getElementById('editStaffModal');
    document.getElementById('editStaffId').value = staff.id;
    document.getElementById('editStaffName').value = staff.name;
    document.getElementById('editStaffContact').value = staff.contact || '';
    document.getElementById('editStaffRole').value = staff.role;
    modal.style.display = 'block';
    displayMessage('editStaffMessage', ''); // Clear previous messages
}

async function handleEditStaff(event) {
    event.preventDefault();
    const id = document.getElementById('editStaffId').value;
    const name = document.getElementById('editStaffName').value;
    const contact = document.getElementById('editStaffContact').value;
    const role = document.getElementById('editStaffRole').value;

    try {
        await window.electronAPI.updateStaff({ id: parseInt(id), name, contact, role });
        displayMessage('editStaffMessage', 'Staff member updated successfully!');
        document.getElementById('editStaffModal').style.display = 'none';
        fetchStaff();
        populateStaffSelects(); // Update staff selects across app
    } catch (error) {
        console.error('Error updating staff:', error);
        displayMessage('editStaffMessage', `Failed to update staff: ${error.message}`, true);
    }
}

async function deleteStaff(id) {
    if (confirm('Are you sure you want to delete this staff member? This will also delete their attendance and absence records!')) {
        try {
            await window.electronAPI.deleteStaff(id);
            displayMessage('staffMessage', 'Staff member deleted successfully!');
            fetchStaff();
            populateStaffSelects(); // Update staff selects across app
        } catch (error) {
            console.error('Error deleting staff:', error);
            displayMessage('staffMessage', `Failed to delete staff: ${error.message}`, true);
        }
    }
}

// --- Attendance Management ---
async function populateStaffSelects() {
    try {
        const staff = await window.electronAPI.getStaff();
        const attendanceSelect = document.getElementById('attendanceStaffSelect');
        const manualSelect = document.getElementById('manualStaffSelect');
        const absenceSelect = document.getElementById('absencesStaffSelect');
        const reportStaffSelect = document.getElementById('reportStaffSelect');
        const absenceReportStaffSelect = document.getElementById('absenceReportStaffSelect');

        [attendanceSelect, manualSelect, absenceSelect, reportStaffSelect, absenceReportStaffSelect].forEach(select => {
            select.innerHTML = '<option value="">-- Select Staff --</option>'; // Clear existing options
            if (select.id.includes('report')) { // Add 'All Staff' option for reports
                select.innerHTML = '<option value="">All Staff</option>';
            }
            staff.forEach(member => {
                const option = document.createElement('option');
                option.value = member.id;
                option.textContent = member.name;
                select.appendChild(option);
            });
        });
    } catch (error) {
        console.error('Error populating staff selects:', error);
        displayMessage('attendanceMessage', `Failed to load staff for selection: ${error.message}`, true);
    }
}

async function fetchCurrentAttendance() {
    const list = document.getElementById('currentAttendanceList');
    list.innerHTML = 'Loading current attendance...';
    try {
        const records = await window.electronAPI.getCurrentAttendance();
        list.innerHTML = ''; // Clear loading message
        if (records.length === 0) {
            list.innerHTML = '<p>No staff currently checked in.</p>';
            return;
        }
        records.forEach(record => {
            const li = document.createElement('li');
            const timeIn = new Date(record.time_in).toLocaleString();
            li.textContent = `${record.staff_name} checked in at ${timeIn}`;
            list.appendChild(li);
        });
    } catch (error) {
        console.error('Error fetching current attendance:', error);
        displayMessage('attendanceMessage', `Failed to load current attendance: ${error.message}`, true);
        list.innerHTML = '<p>Error loading current attendance data.</p>';
    }
}

async function handleCheckIn() {
    const staffId = document.getElementById('attendanceStaffSelect').value;
    if (!staffId) {
        displayMessage('attendanceMessage', 'Please select a staff member.', true);
        return;
    }
    try {
        await window.electronAPI.checkIn(parseInt(staffId));
        displayMessage('attendanceMessage', 'Check-in successful!');
        fetchCurrentAttendance();
    } catch (error) {
        console.error('Check-in error:', error);
        displayMessage('attendanceMessage', `Check-in failed: ${error.message}`, true);
    }
}

async function handleCheckOut() {
    const staffId = document.getElementById('attendanceStaffSelect').value;
    if (!staffId) {
        displayMessage('attendanceMessage', 'Please select a staff member.', true);
        return;
    }
    try {
        await window.electronAPI.checkOut(parseInt(staffId));
        displayMessage('attendanceMessage', 'Check-out successful!');
        fetchCurrentAttendance();
    } catch (error) {
        console.error('Check-out error:', error);
        displayMessage('attendanceMessage', `Check-out failed: ${error.message}`, true);
    }
}

async function handleAddManualAttendance(event) {
    event.preventDefault();
    const staffId = document.getElementById('manualStaffSelect').value;
    const timeIn = document.getElementById('manualTimeIn').value;
    const timeOut = document.getElementById('manualTimeOut').value;

    if (!staffId || !timeIn || !timeOut) {
        displayMessage('manualAttendanceMessage', 'Please fill all required fields.', true);
        return;
    }

    try {
        await window.electronAPI.addManualAttendance({
            staffId: parseInt(staffId),
            timeIn,
            timeOut
        });
        displayMessage('manualAttendanceMessage', 'Manual attendance added successfully!');
        document.getElementById('manualAttendanceForm').reset();
        document.getElementById('manualAttendanceModal').style.display = 'none';
        fetchCurrentAttendance();
    } catch (error) {
        console.error('Error adding manual attendance:', error);
        displayMessage('manualAttendanceMessage', `Failed to add manual attendance: ${error.message}`, true);
    }
}

// --- Absences Management ---
async function populateAbsenceStaffSelect() {
    // This is handled by populateStaffSelects which is called when dashboard is shown
    // but ensure it's called explicitly if navigating directly to absences
    populateStaffSelects();
}

async function handleAddAbsence(event) {
    event.preventDefault();
    const staffId = document.getElementById('absencesStaffSelect').value;
    const date = document.getElementById('absenceDate').value;
    const reason = document.getElementById('absenceReason').value;
    const details = document.getElementById('absenceDetails').value;
    const hoursImpact = parseFloat(document.getElementById('absenceHoursImpact').value);

    if (!staffId || !date || !reason || isNaN(hoursImpact)) {
        displayMessage('absenceMessage', 'Please fill all required fields.', true);
        return;
    }

    try {
        await window.electronAPI.addAbsence({
            staffId: parseInt(staffId),
            date,
            reason,
            details,
            hoursImpact
        });
        displayMessage('absenceMessage', 'Absence recorded successfully!');
        document.getElementById('addAbsenceForm').reset();
        // No need to close modal if it's not a modal, just clear form
    } catch (error) {
        console.error('Error adding absence:', error);
        displayMessage('absenceMessage', `Failed to record absence: ${error.message}`, true);
    }
}


// --- Reports ---
async function populateReportStaffSelects() {
    // This is handled by populateStaffSelects which is called when dashboard is shown
    // but ensure it's called explicitly if navigating directly to reports
    populateStaffSelects();
}

async function handleGenerateWorkedHoursReport(event) {
    event.preventDefault();
    const staffId = document.getElementById('reportStaffSelect').value;
    const startDate = document.getElementById('reportStartDate').value;
    const endDate = document.getElementById('reportEndDate').value;

    if (!startDate || !endDate) {
        displayMessage('workedHoursReportMessage', 'Please select start and end dates.', true);
        return;
    }

    try {
        const { records, summary, csv } = await window.electronAPI.getWorkedHoursReport({
            startDate,
            endDate,
            staffId: staffId ? parseInt(staffId) : null
        });

        const resultsDiv = document.getElementById('workedHoursReportResults');
        const summaryDiv = document.getElementById('workedHoursSummary');
        const downloadCsvBtn = document.getElementById('downloadWorkedHoursCsvBtn');

        resultsDiv.innerHTML = '';
        summaryDiv.innerHTML = '';
        downloadCsvBtn.style.display = 'none';

        if (records.length === 0) {
            resultsDiv.innerHTML = '<p>No attendance records found for the selected period.</p>';
            return;
        }

        // Display Summary
        summaryDiv.innerHTML = `
            <p><strong>Total Worked Hours:</strong> ${summary.totalWorkedHours.toFixed(2)}</p>
            <p><strong>Total Absent Hours:</strong> ${summary.totalAbsentHours.toFixed(2)}</p>
            <p><strong>Net Hours:</strong> ${summary.netHours.toFixed(2)}</p>
        `;

        // Display Records in a table
        const table = document.createElement('table');
        table.innerHTML = `
            <thead>
                <tr>
                    <th>Staff Name</th>
                    <th>Date</th>
                    <th>Time In</th>
                    <th>Time Out</th>
                    <th>Total Hours</th>
                </tr>
            </thead>
            <tbody>
            </tbody>
        `;
        const tbody = table.querySelector('tbody');
        records.forEach(record => {
            const row = tbody.insertRow();
            row.insertCell().textContent = record.staff_name;
            row.insertCell().textContent = record.date;
            row.insertCell().textContent = new Date(record.time_in).toLocaleString();
            row.insertCell().textContent = record.time_out ? new Date(record.time_out).toLocaleString() : 'N/A';
            row.insertCell().textContent = record.total_hours ? record.total_hours.toFixed(2) : '0.00';
        });
        resultsDiv.appendChild(table);

        // Enable CSV download
        downloadCsvBtn.style.display = 'block';
        downloadCsvBtn.onclick = () => {
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'worked_hours_report.csv';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        };

    } catch (error) {
        console.error('Error generating worked hours report:', error);
        displayMessage('workedHoursReportMessage', `Failed to generate report: ${error.message}`, true);
    }
}

async function handleGenerateAbsenceReport(event) {
    event.preventDefault();
    const staffId = document.getElementById('absenceReportStaffSelect').value;
    const startDate = document.getElementById('absenceReportStartDate').value;
    const endDate = document.getElementById('absenceReportEndDate').value;

    if (!startDate || !endDate) {
        displayMessage('absenceReportMessage', 'Please select start and end dates.', true);
        return;
    }

    try {
        const { detail, reasonSummary, staffSummary, csv } = await window.electronAPI.getAbsenceReport({
            startDate,
            endDate,
            staffId: staffId ? parseInt(staffId) : null
        });

        const resultsDiv = document.getElementById('absenceReportResults');
        const reasonSummaryDiv = document.getElementById('absenceReasonSummary');
        const staffSummaryDiv = document.getElementById('absenceStaffSummary');
        const downloadCsvBtn = document.getElementById('downloadAbsenceCsvBtn');

        resultsDiv.innerHTML = '';
        reasonSummaryDiv.innerHTML = '';
        staffSummaryDiv.innerHTML = '';
        downloadCsvBtn.style.display = 'none';

        if (detail.length === 0) {
            resultsDiv.innerHTML = '<p>No absence records found for the selected period.</p>';
            return;
        }

        // Display Reason Summary
        reasonSummaryDiv.innerHTML = '<ul>' + Object.entries(reasonSummary).map(([reason, hours]) => `<li>${reason}: ${hours.toFixed(2)} hours</li>`).join('') + '</ul>';

        // Display Staff Summary
        staffSummaryDiv.innerHTML = '<ul>' + Object.entries(staffSummary).map(([staffName, hours]) => `<li>${staffName}: ${hours.toFixed(2)} hours</li>`).join('') + '</ul>';

        // Display Detailed Records in a table
        const table = document.createElement('table');
        table.innerHTML = `
            <thead>
                <tr>
                    <th>Staff Name</th>
                    <th>Date</th>
                    <th>Reason</th>
                    <th>Details</th>
                    <th>Hours Impact</th>
                </tr>
            </thead>
            <tbody>
            </tbody>
        `;
        const tbody = table.querySelector('tbody');
        detail.forEach(record => {
            const row = tbody.insertRow();
            row.insertCell().textContent = record.staff_name;
            row.insertCell().textContent = record.date;
            row.insertCell().textContent = record.reason;
            row.insertCell().textContent = record.details || 'N/A';
            row.insertCell().textContent = record.hours_impact.toFixed(2);
        });
        resultsDiv.appendChild(table);

        // Enable CSV download
        downloadCsvBtn.style.display = 'block';
        downloadCsvBtn.onclick = () => {
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'absence_report.csv';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        };

    } catch (error) {
        console.error('Error generating absence report:', error);
        displayMessage('absenceReportMessage', `Failed to generate report: ${error.message}`, true);
    }
}


// --- User Management ---
async function fetchUsers() {
    const userListDiv = document.getElementById('userList');
    userListDiv.innerHTML = 'Loading users...';
    try {
        const users = await window.electronAPI.getUsers();
        userListDiv.innerHTML = ''; // Clear loading message
        if (users.length === 0) {
            userListDiv.innerHTML = '<p>No users found.</p>';
            return;
        }

        const table = document.createElement('table');
        table.innerHTML = `
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Username</th>
                    <th>Role</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
            </tbody>
        `;
        const tbody = table.querySelector('tbody');
        users.forEach(user => {
            const row = tbody.insertRow();
            row.insertCell().textContent = user.id;
            row.insertCell().textContent = user.username;
            row.insertCell().textContent = user.role;
            const actionsCell = row.insertCell();
            const editBtn = document.createElement('button');
            editBtn.textContent = 'Edit';
            editBtn.onclick = () => openEditUserModal(user);
            actionsCell.appendChild(editBtn);

            // Prevent deleting the currently logged in user from the UI
            // Assuming `loggedInUserId` or a similar check is available from main
            // For now, allow deletion and let backend handle the block
            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.onclick = () => deleteUser(user.id);
            actionsCell.appendChild(deleteBtn);
        });
        userListDiv.appendChild(table);

    } catch (error) {
        console.error('Error fetching users:', error);
        displayMessage('userMessage', `Failed to fetch users: ${error.message}`, true);
        userListDiv.innerHTML = '<p>Error loading user data.</p>';
    }
}

async function handleAddUser(event) {
    event.preventDefault();
    const username = document.getElementById('addUsername').value;
    const password = document.getElementById('addPassword').value;
    const role = document.getElementById('addUserRole').value;

    try {
        await window.electronAPI.addUser({ username, password, role });
        displayMessage('addUserMessage', 'User added successfully!');
        document.getElementById('addUserForm').reset();
        document.getElementById('addUserModal').style.display = 'none';
        fetchUsers();
    } catch (error) {
        console.error('Error adding user:', error);
        displayMessage('addUserMessage', `Failed to add user: ${error.message}`, true);
    }
}

async function openEditUserModal(user) {
    const modal = document.getElementById('editUserModal');
    document.getElementById('editUserId').value = user.id;
    document.getElementById('editUsername').value = user.username;
    document.getElementById('editUserRole').value = user.role;
    document.getElementById('editPassword').value = ''; // Clear password field
    modal.style.display = 'block';
    displayMessage('editUserMessage', ''); // Clear previous messages
}

async function handleEditUser(event) {
    event.preventDefault();
    const id = document.getElementById('editUserId').value;
    const username = document.getElementById('editUsername').value;
    const password = document.getElementById('editPassword').value; // Can be empty
    const role = document.getElementById('editUserRole').value;

    const updateData = { id: parseInt(id), username, role };
    if (password) {
        updateData.password = password;
    }

    try {
        await window.electronAPI.updateUser(updateData);
        displayMessage('editUserMessage', 'User updated successfully!');
        document.getElementById('editUserModal').style.display = 'none';
        fetchUsers();
    } catch (error) {
        console.error('Error updating user:', error);
        displayMessage('editUserMessage', `Failed to update user: ${error.message}`, true);
    }
}

async function deleteUser(id) {
    if (confirm('Are you sure you want to delete this user? This cannot be undone!')) {
        try {
            await window.electronAPI.deleteUser(id);
            displayMessage('userMessage', 'User deleted successfully!');
            fetchUsers();
        } catch (error) {
            console.error('Delete user error:', error);
            displayMessage('userMessage', `Error: ${error.message}`, true);
        }
    }
}

// --- Auto-Update Message Listener ---
window.electronAPI.onUpdateMessage((event, text) => {
    const updateStatusElement = document.getElementById('updateStatus');
    if (updateStatusElement) {
        updateStatusElement.textContent = text;
        updateStatusElement.style.display = 'block';
    }
});


// --- DOM Content Loaded and Event Listeners ---
document.addEventListener('DOMContentLoaded', () => {
    // --- Login Form ---
    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    document.getElementById('logoutBtn').addEventListener('click', handleLogout);

    // --- Navigation ---
    document.getElementById('navAttendance').addEventListener('click', () => showContentSection('attendanceSection'));
    document.getElementById('navStaffManagement').addEventListener('click', () => showContentSection('staffManagementSection'));
    document.getElementById('navAbsences').addEventListener('click', () => showContentSection('absencesSection'));
    document.getElementById('navReports').addEventListener('click', () => showContentSection('reportsSection'));
    document.getElementById('navUserManagement').addEventListener('click', () => showContentSection('userManagementSection'));

    // --- Staff Management Events ---
    document.getElementById('addStaffForm').addEventListener('submit', handleAddStaff);
    document.getElementById('editStaffForm').addEventListener('submit', handleEditStaff);

    // --- Attendance Management Events ---
    document.getElementById('checkInBtn').addEventListener('click', handleCheckIn);
    document.getElementById('checkOutBtn').addEventListener('click', handleCheckOut);
    document.getElementById('addManualAttendanceBtn').addEventListener('click', () => {
        document.getElementById('manualAttendanceModal').style.display = 'block';
        populateStaffSelects(); // Ensure select is updated when modal opens
        document.getElementById('manualAttendanceForm').reset();
        displayMessage('manualAttendanceMessage', ''); // Clear message
    });
    document.getElementById('manualAttendanceForm').addEventListener('submit', handleAddManualAttendance);
    document.getElementById('addAbsenceBtn').addEventListener('click', () => {
        // Since Absence isn't a modal here, it just switches to that section
        showContentSection('absencesSection'); // Use showContentSection
        populateAbsenceStaffSelect(); // Ensure select is updated
        document.getElementById('addAbsenceForm').reset();
        displayMessage('absenceMessage', '');
    });
    document.getElementById('addAbsenceForm').addEventListener('submit', handleAddAbsence);


    // --- Reports Events ---
    document.getElementById('workedHoursReportForm').addEventListener('submit', handleGenerateWorkedHoursReport);
    document.getElementById('absenceReportForm').addEventListener('submit', handleGenerateAbsenceReport);

    // --- User Management Events ---
    document.getElementById('addUserBtn').addEventListener('click', () => {
        document.getElementById('addUserModal').style.display = 'block';
        document.getElementById('addUserForm').reset();
        displayMessage('addUserMessage', ''); // Clear message
    });
    document.getElementById('addUserForm').addEventListener('submit', handleAddUser);
    document.getElementById('editUserForm').addEventListener('submit', handleEditUser);


    // --- Modal Closing Logic (Reusable) ---
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => {
        const closeBtn = modal.querySelector('.close-modal-button');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                modal.style.display = 'none';
                // Clear messages in modal when closed
                const messageElement = modal.querySelector('.message');
                if (messageElement) {
                    messageElement.textContent = '';
                    messageElement.style.display = 'none';
                }
            });
        }
        window.addEventListener('click', (event) => {
            if (event.target === modal) {
                modal.style.display = 'none';
                const messageElement = modal.querySelector('.message');
                if (messageElement) {
                    messageElement.textContent = '';
                    messageElement.style.display = 'none';
                }
            }
        });
    });

    // --- Initial setup on page load ---
    checkLoginStatus(); // Initial check for login status
});