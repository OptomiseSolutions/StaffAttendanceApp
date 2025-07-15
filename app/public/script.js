// app/public/script.js

// API Base URL for backend communication
const API_BASE_URL = 'http://localhost:3000/api';

// --- Helper Functions ---

// Function to safely send requests to the backend API
async function sendApiRequest(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    const headers = {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` }),
        ...(options.headers || {})
    };

    try {
        const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
            ...options,
            headers
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Something went wrong with the API request.');
        }
        return await response.json();
    } catch (error) {
        console.error('API Request Error:', error);
        alert(`Error: ${error.message}`);
        throw error; // Re-throw to allow calling functions to handle it
    }
}

// Function to handle showing/hiding sections
function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(section => {
        section.style.display = 'none';
    });
    document.getElementById(sectionId).style.display = 'block';
}

// Function to display messages or alerts
function displayMessage(elementId, message, isError = false) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = message;
        element.style.color = isError ? 'red' : 'green';
        element.style.display = 'block';
        setTimeout(() => {
            element.style.display = 'none';
            element.textContent = '';
        }, 5000);
    }
}

// --- DOM Content Loaded ---
document.addEventListener('DOMContentLoaded', () => {
    // --- Element References ---
    const loginSection = document.getElementById('loginSection');
    const dashboardSection = document.getElementById('dashboardSection');
    const staffManagementSection = document.getElementById('staffManagementSection');
    const attendanceSection = document.getElementById('attendanceSection');
    const reportsSection = document.getElementById('reportsSection');
    const userManagementSection = document.getElementById('userManagementSection');

    // Login Elements
    const loginForm = document.getElementById('loginForm');
    const loginMessage = document.getElementById('loginMessage');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');

    // Navigation Elements
    const logoutBtn = document.getElementById('logoutBtn');
    const navDashboard = document.getElementById('navDashboard');
    const navStaffManagement = document.getElementById('navStaffManagement');
    const navAttendance = document.getElementById('navAttendance');
    const navReports = document.getElementById('navReports');
    const navUserManagement = document.getElementById('navUserManagement'); // New navigation for user management

    // Staff Management Elements
    const addStaffForm = document.getElementById('addStaffForm');
    const staffList = document.getElementById('staffList');
    const staffMessage = document.getElementById('staffMessage');
    const editStaffForm = document.getElementById('editStaffForm');
    const editStaffId = document.getElementById('editStaffId');
    const editStaffName = document.getElementById('editStaffName');
    const editStaffContact = document.getElementById('editStaffContact');
    const editStaffRole = document.getElementById('editStaffRole');

    // Attendance Elements
    const attendanceStaffSelect = document.getElementById('attendanceStaffSelect');
    const checkInBtn = document.getElementById('checkInBtn');
    const checkOutBtn = document.getElementById('checkOutBtn');
    const attendanceMessage = document.getElementById('attendanceMessage');
    const currentAttendanceList = document.getElementById('currentAttendanceList');
    const manualAttendanceForm = document.getElementById('manualAttendanceForm');
    const manualStaffSelect = document.getElementById('manualStaffSelect');
    const manualDate = document.getElementById('manualDate');
    const manualTimeIn = document.getElementById('manualTimeIn');
    const manualTimeOut = document.getElementById('manualTimeOut');
    const manualAttendanceMessage = document.getElementById('manualAttendanceMessage');
    const manualAbsenceForm = document.getElementById('manualAbsenceForm');
    const absenceStaffSelect = document.getElementById('absenceStaffSelect');
    const absenceDate = document.getElementById('absenceDate');
    const absenceReason = document.getElementById('absenceReason');
    const absenceDetails = document.getElementById('absenceDetails');
    const absenceHoursImpact = document.getElementById('absenceHoursImpact');
    const absenceMessage = document.getElementById('absenceMessage');

    // Reports Elements
    const reportTypeSelect = document.getElementById('reportType');
    const reportStaffSelect = document.getElementById('reportStaffSelect');
    const startDateInput = document.getElementById('startDate');
    const endDateInput = document.getElementById('endDate');
    const generateReportBtn = document.getElementById('generateReportBtn');
    const reportOutput = document.getElementById('reportOutput');
    const downloadReportBtn = document.getElementById('downloadReportBtn');
    const reportMessage = document.getElementById('reportMessage');
    const absenceReportContainer = document.getElementById('absenceReportContainer');
    const workedHoursReportContainer = document.getElementById('workedHoursReportContainer');

    // User Management Elements
    const addUserForm = document.getElementById('addUserForm');
    const userList = document.getElementById('userList');
    const userMessage = document.getElementById('userMessage');
    const editUserForm = document.getElementById('editUserForm');
    const editUserId = document.getElementById('editUserId');
    const editUsername = document.getElementById('editUsername');
    const editUserRole = document.getElementById('editUserRole');
    const editUserPassword = document.getElementById('editUserPassword');

    // NEW: Auto-Update Status Element
    const updateStatusDiv = document.getElementById('updateStatus');


    // --- Auto-Update Message Handling ---
    // Check if electronAPI is exposed by the preload script
    if (window.electronAPI) {
        window.electronAPI.onUpdateMessage((message) => {
            updateStatusDiv.textContent = `Update Status: ${message}`;
            updateStatusDiv.style.display = 'block';
            console.log('Update Status:', message);

            // Optionally hide the message after a delay if it's not a persistent status
            if (!message.includes('Downloading') && !message.includes('Update available') && !message.includes('Error')) {
                setTimeout(() => {
                    updateStatusDiv.style.display = 'none';
                }, 5000); // Hide after 5 seconds
            }
        });

        // You could add a button to manually check for updates (e.g., in an "About" section)
        // const checkForUpdatesBtn = document.getElementById('checkForUpdatesBtn'); // Assuming you add this button in HTML
        // if (checkForUpdatesBtn) {
        //     checkForUpdatesBtn.addEventListener('click', () => {
        //         window.electronAPI.checkForUpdates();
        //     });
        // }
    }


    // --- Authentication Logic ---

    // Check if user is logged in on page load
    function checkLoginStatus() {
        const token = localStorage.getItem('token');
        if (token) {
            showSection('dashboardSection');
            fetchCurrentAttendance();
            checkUserRole(); // Check user role to adjust UI
        } else {
            showSection('loginSection');
        }
    }

    // Function to check user role and adjust UI elements
    async function checkUserRole() {
        try {
            const user = await sendApiRequest('auth/me'); // Endpoint to get current user info
            if (user && user.role === 'admin') {
                navUserManagement.style.display = 'block'; // Show user management for admins
                navStaffManagement.style.display = 'block';
                navAttendance.style.display = 'block';
                navReports.style.display = 'block';
            } else {
                // Hide for non-admins if you have other roles
                navUserManagement.style.display = 'none';
                // Adjust visibility of other nav items based on role if needed
                // For now, assuming other roles can still access staff/attendance/reports
            }
        } catch (error) {
            console.error('Failed to fetch user role:', error);
            // Fallback: if cannot verify role, assume limited access or force logout
            localStorage.removeItem('token');
            showSection('loginSection');
        }
    }

    // Login Form Submission
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = usernameInput.value;
        const password = passwordInput.value;

        try {
            const data = await sendApiRequest('auth/login', {
                method: 'POST',
                body: JSON.stringify({ username, password })
            });
            localStorage.setItem('token', data.token);
            displayMessage('loginMessage', 'Login successful!');
            usernameInput.value = '';
            passwordInput.value = '';
            showSection('dashboardSection');
            fetchCurrentAttendance();
            checkUserRole(); // Check role after successful login
        } catch (error) {
            displayMessage('loginMessage', error.message, true);
        }
    });

    // Logout Button
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('token');
        showSection('loginSection');
        displayMessage('loginMessage', 'Logged out successfully.');
    });

    // --- Navigation ---
    navDashboard.addEventListener('click', () => {
        showSection('dashboardSection');
        fetchCurrentAttendance();
    });
    navStaffManagement.addEventListener('click', () => {
        showSection('staffManagementSection');
        fetchStaff();
    });
    navAttendance.addEventListener('click', () => {
        showSection('attendanceSection');
        populateStaffSelects();
        fetchCurrentAttendance();
    });
    navReports.addEventListener('click', () => {
        showSection('reportsSection');
        populateReportStaffSelect();
        // Set default dates for reports to last 30 days
        const today = new Date();
        const thirtyDaysAgo = new Date(today);
        thirtyDaysAgo.setDate(today.getDate() - 30);
        endDateInput.value = today.toISOString().split('T')[0];
        startDateInput.value = thirtyDaysAgo.toISOString().split('T')[0];
        // Reset report output
        reportOutput.innerHTML = '';
        downloadReportBtn.style.display = 'none';
        absenceReportContainer.style.display = 'none';
        workedHoursReportContainer.style.display = 'none';
        reportMessage.style.display = 'none';
    });
    navUserManagement.addEventListener('click', () => {
        showSection('userManagementSection');
        fetchUsers();
    });

    // --- Staff Management ---

    // Add Staff Form
    addStaffForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('staffName').value;
        const contact = document.getElementById('staffContact').value;
        const role = document.getElementById('staffRole').value;

        try {
            await sendApiRequest('staff', {
                method: 'POST',
                body: JSON.stringify({ name, contact, role })
            });
            displayMessage('staffMessage', 'Staff added successfully!');
            addStaffForm.reset();
            fetchStaff(); // Refresh staff list
        } catch (error) {
            displayMessage('staffMessage', error.message, true);
        }
    });

    // Fetch Staff List
    async function fetchStaff() {
        try {
            const staff = await sendApiRequest('staff');
            staffList.innerHTML = ''; // Clear current list
            staff.forEach(s => {
                const row = staffList.insertRow();
                row.dataset.id = s.id;
                row.insertCell().textContent = s.id;
                row.insertCell().textContent = s.name;
                row.insertCell().textContent = s.contact;
                row.insertCell().textContent = s.role;
                const actionsCell = row.insertCell();

                const editBtn = document.createElement('button');
                editBtn.textContent = 'Edit';
                editBtn.classList.add('edit-btn');
                editBtn.addEventListener('click', () => openEditStaffModal(s));
                actionsCell.appendChild(editBtn);

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.classList.add('delete-btn');
                deleteBtn.addEventListener('click', () => deleteStaff(s.id));
                actionsCell.appendChild(deleteBtn);
            });
        } catch (error) {
            displayMessage('staffMessage', error.message, true);
        }
    }

    // Open Edit Staff Modal
    function openEditStaffModal(staff) {
        editStaffId.value = staff.id;
        editStaffName.value = staff.name;
        editStaffContact.value = staff.contact;
        editStaffRole.value = staff.role;
        document.getElementById('editStaffModal').style.display = 'block';
    }

    // Close Edit Staff Modal
    document.querySelector('.close-button').addEventListener('click', () => {
        document.getElementById('editStaffModal').style.display = 'none';
    });

    // Edit Staff Form Submission
    editStaffForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = editStaffId.value;
        const name = editStaffName.value;
        const contact = editStaffContact.value;
        const role = editStaffRole.value;

        try {
            await sendApiRequest(`staff/${id}`, {
                method: 'PUT',
                body: JSON.stringify({ name, contact, role })
            });
            displayMessage('staffMessage', 'Staff updated successfully!');
            document.getElementById('editStaffModal').style.display = 'none';
            fetchStaff(); // Refresh staff list
        } catch (error) {
            displayMessage('staffMessage', error.message, true);
        }
    });

    // Delete Staff
    async function deleteStaff(id) {
        if (confirm('Are you sure you want to delete this staff member?')) {
            try {
                await sendApiRequest(`staff/${id}`, { method: 'DELETE' });
                displayMessage('staffMessage', 'Staff deleted successfully!');
                fetchStaff(); // Refresh staff list
            } catch (error) {
                displayMessage('staffMessage', error.message, true);
            }
        }
    }

    // --- Attendance Management ---

    // Populate Staff Select dropdowns for attendance
    async function populateStaffSelects() {
        try {
            const staff = await sendApiRequest('staff');
            attendanceStaffSelect.innerHTML = '<option value="">Select Staff</option>';
            manualStaffSelect.innerHTML = '<option value="">Select Staff</option>';
            absenceStaffSelect.innerHTML = '<option value="">Select Staff</option>';

            staff.forEach(s => {
                const option1 = document.createElement('option');
                option1.value = s.id;
                option1.textContent = s.name;
                attendanceStaffSelect.appendChild(option1);

                const option2 = document.createElement('option');
                option2.value = s.id;
                option2.textContent = s.name;
                manualStaffSelect.appendChild(option2);

                const option3 = document.createElement('option');
                option3.value = s.id;
                option3.textContent = s.name;
                absenceStaffSelect.appendChild(option3);
            });
        } catch (error) {
            displayMessage('attendanceMessage', 'Failed to load staff list.', true);
            displayMessage('manualAttendanceMessage', 'Failed to load staff list.', true);
            displayMessage('absenceMessage', 'Failed to load staff list.', true);
        }
    }

    // Check-in
    checkInBtn.addEventListener('click', async () => {
        const staffId = attendanceStaffSelect.value;
        if (!staffId) {
            displayMessage('attendanceMessage', 'Please select a staff member.', true);
            return;
        }
        try {
            await sendApiRequest(`attendance/check-in`, {
                method: 'POST',
                body: JSON.stringify({ staffId })
            });
            displayMessage('attendanceMessage', 'Checked in successfully!');
            fetchCurrentAttendance();
        } catch (error) {
            displayMessage('attendanceMessage', error.message, true);
        }
    });

    // Check-out
    checkOutBtn.addEventListener('click', async () => {
        const staffId = attendanceStaffSelect.value;
        if (!staffId) {
            displayMessage('attendanceMessage', 'Please select a staff member.', true);
            return;
        }
        try {
            await sendApiRequest(`attendance/check-out`, {
                method: 'POST',
                body: JSON.stringify({ staffId })
            });
            displayMessage('attendanceMessage', 'Checked out successfully!');
            fetchCurrentAttendance();
        } catch (error) {
            displayMessage('attendanceMessage', error.message, true);
        }
    });

    // Fetch and display current attendance (checked-in staff)
    async function fetchCurrentAttendance() {
        try {
            const current = await sendApiRequest('attendance/current');
            currentAttendanceList.innerHTML = '';
            if (current.length === 0) {
                currentAttendanceList.innerHTML = '<tr><td colspan="3">No staff currently checked in.</td></tr>';
                return;
            }
            current.forEach(record => {
                const row = currentAttendanceList.insertRow();
                row.insertCell().textContent = record.staff_name;
                row.insertCell().textContent = new Date(record.time_in).toLocaleString();
                const actionsCell = row.insertCell();
                const checkOutNowBtn = document.createElement('button');
                checkOutNowBtn.textContent = 'Check Out Now';
                checkOutNowBtn.classList.add('check-out-now-btn');
                checkOutNowBtn.addEventListener('click', async () => {
                    if (confirm(`Are you sure you want to check out ${record.staff_name}?`)) {
                        try {
                            await sendApiRequest(`attendance/check-out`, {
                                method: 'POST',
                                body: JSON.stringify({ staffId: record.staff_id })
                            });
                            displayMessage('attendanceMessage', `${record.staff_name} checked out successfully!`);
                            fetchCurrentAttendance();
                        } catch (error) {
                            displayMessage('attendanceMessage', error.message, true);
                        }
                    }
                });
                actionsCell.appendChild(checkOutNowBtn);
            });
        } catch (error) {
            displayMessage('attendanceMessage', error.message, true);
        }
    }

    // Manual Attendance Form
    manualAttendanceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const staffId = manualStaffSelect.value;
        const date = manualDate.value;
        const timeIn = manualTimeIn.value;
        const timeOut = manualTimeOut.value;

        if (!staffId || !date || !timeIn || !timeOut) {
            displayMessage('manualAttendanceMessage', 'Please fill all fields.', true);
            return;
        }

        const datetimeIn = `${date}T${timeIn}:00`;
        const datetimeOut = `${date}T${timeOut}:00`;

        try {
            await sendApiRequest('attendance/manual', {
                method: 'POST',
                body: JSON.stringify({
                    staffId: parseInt(staffId),
                    timeIn: datetimeIn,
                    timeOut: datetimeOut
                })
            });
            displayMessage('manualAttendanceMessage', 'Manual attendance added successfully!');
            manualAttendanceForm.reset();
        } catch (error) {
            displayMessage('manualAttendanceMessage', error.message, true);
        }
    });

    // Manual Absence Form
    manualAbsenceForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const staffId = absenceStaffSelect.value;
        const date = absenceDate.value;
        const reason = absenceReason.value;
        const details = absenceDetails.value;
        const hoursImpact = parseFloat(absenceHoursImpact.value);

        if (!staffId || !date || !reason || isNaN(hoursImpact)) {
            displayMessage('absenceMessage', 'Please fill all required fields.', true);
            return;
        }

        try {
            await sendApiRequest('absence', {
                method: 'POST',
                body: JSON.stringify({
                    staffId: parseInt(staffId),
                    date: date,
                    reason: reason,
                    details: details,
                    hoursImpact: hoursImpact
                })
            });
            displayMessage('absenceMessage', 'Absence record added successfully!');
            manualAbsenceForm.reset();
        } catch (error) {
            displayMessage('absenceMessage', error.message, true);
        }
    });

    // --- Reports ---

    // Populate Staff Select for Reports
    async function populateReportStaffSelect() {
        try {
            const staff = await sendApiRequest('staff');
            reportStaffSelect.innerHTML = '<option value="all">All Staff</option>';
            staff.forEach(s => {
                const option = document.createElement('option');
                option.value = s.id;
                option.textContent = s.name;
                reportStaffSelect.appendChild(option);
            });
        } catch (error) {
            displayMessage('reportMessage', 'Failed to load staff for reports.', true);
        }
    }

    // Handle Report Type Change to show/hide relevant containers
    reportTypeSelect.addEventListener('change', () => {
        if (reportTypeSelect.value === 'worked_hours') {
            workedHoursReportContainer.style.display = 'block';
            absenceReportContainer.style.display = 'none';
        } else if (reportTypeSelect.value === 'absence_summary') {
            workedHoursReportContainer.style.display = 'none';
            absenceReportContainer.style.display = 'block';
        } else {
            workedHoursReportContainer.style.display = 'none';
            absenceReportContainer.style.display = 'none';
        }
        reportOutput.innerHTML = '';
        downloadReportBtn.style.display = 'none';
        reportMessage.style.display = 'none';
    });


    // Generate Report Button
    generateReportBtn.addEventListener('click', async () => {
        const reportType = reportTypeSelect.value;
        const staffId = reportStaffSelect.value === 'all' ? null : reportStaffSelect.value;
        const startDate = startDateInput.value;
        const endDate = endDateInput.value;

        if (!startDate || !endDate) {
            displayMessage('reportMessage', 'Please select both start and end dates.', true);
            return;
        }

        // Basic date validation
        if (new Date(startDate) > new Date(endDate)) {
            displayMessage('reportMessage', 'Start date cannot be after end date.', true);
            return;
        }

        reportOutput.innerHTML = '<p>Generating report...</p>';
        downloadReportBtn.style.display = 'none';
        reportMessage.style.display = 'none';

        try {
            let reportData;
            let downloadFilename = 'report.csv';

            if (reportType === 'worked_hours') {
                reportData = await sendApiRequest(`reports/worked-hours?startDate=${startDate}&endDate=${endDate}${staffId ? `&staffId=${staffId}` : ''}`);
                displayWorkedHoursReport(reportData);
                downloadFilename = `worked_hours_report_${startDate}_to_${endDate}${staffId ? `_staff_${staffId}` : ''}.csv`;
            } else if (reportType === 'absence_summary') {
                reportData = await sendApiRequest(`reports/absence-summary?startDate=${startDate}&endDate=${endDate}${staffId ? `&staffId=${staffId}` : ''}`);
                displayAbsenceSummaryReport(reportData);
                downloadFilename = `absence_summary_report_${startDate}_to_${endDate}${staffId ? `_staff_${staffId}` : ''}.csv`;
            } else {
                reportOutput.innerHTML = '<p>Please select a report type.</p>';
                return;
            }

            // Prepare for download
            if (reportData && reportData.csv) {
                downloadReportBtn.onclick = () => downloadCSV(reportData.csv, downloadFilename);
                downloadReportBtn.style.display = 'block';
            } else {
                downloadReportBtn.style.display = 'none';
            }

            displayMessage('reportMessage', 'Report generated successfully!');

        } catch (error) {
            reportOutput.innerHTML = '';
            displayMessage('reportMessage', error.message, true);
        }
    });

    function displayWorkedHoursReport(data) {
        workedHoursReportContainer.style.display = 'block';
        absenceReportContainer.style.display = 'none'; // Ensure absence is hidden

        const tableBody = document.getElementById('workedHoursReportTableBody');
        tableBody.innerHTML = ''; // Clear previous data

        if (data.records.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="5">No worked hours records found for the selected period.</td></tr>';
            return;
        }

        data.records.forEach(record => {
            const row = tableBody.insertRow();
            row.insertCell().textContent = record.staff_name;
            row.insertCell().textContent = new Date(record.time_in).toLocaleString();
            row.insertCell().textContent = record.time_out ? new Date(record.time_out).toLocaleString() : 'N/A';
            row.insertCell().textContent = record.total_hours.toFixed(2);
            row.insertCell().textContent = record.date; // Display date of the record
        });

        // Display Totals Summary
        document.getElementById('totalWorkedHoursSummary').textContent = data.summary.totalWorkedHours.toFixed(2);
        document.getElementById('totalAbsentHoursSummary').textContent = data.summary.totalAbsentHours.toFixed(2);
        document.getElementById('netHoursSummary').textContent = data.summary.netHours.toFixed(2);
    }


    function displayAbsenceSummaryReport(data) {
        workedHoursReportContainer.style.display = 'none'; // Ensure worked hours is hidden
        absenceReportContainer.style.display = 'block';

        const absenceDetailTableBody = document.getElementById('absenceDetailTableBody');
        const absenceReasonSummaryTableBody = document.getElementById('absenceReasonSummaryTableBody');
        const absenceStaffSummaryTableBody = document.getElementById('absenceStaffSummaryTableBody');

        absenceDetailTableBody.innerHTML = '';
        absenceReasonSummaryTableBody.innerHTML = '';
        absenceStaffSummaryTableBody.innerHTML = '';

        // Detailed Absences
        if (data.detailedAbsences.length === 0) {
            absenceDetailTableBody.innerHTML = '<tr><td colspan="6">No detailed absence records found.</td></tr>';
        } else {
            data.detailedAbsences.forEach(abs => {
                const row = absenceDetailTableBody.insertRow();
                row.insertCell().textContent = abs.staff_name;
                row.insertCell().textContent = abs.date;
                row.insertCell().textContent = abs.reason;
                row.insertCell().textContent = abs.details;
                row.insertCell().textContent = abs.hours_impact.toFixed(2);
                row.insertCell().textContent = new Date(abs.created_at).toLocaleString();
            });
        }

        // Summary by Reason
        if (Object.keys(data.summaryByReason).length === 0) {
            absenceReasonSummaryTableBody.innerHTML = '<tr><td colspan="2">No absence summaries by reason.</td></tr>';
        } else {
            for (const reason in data.summaryByReason) {
                const row = absenceReasonSummaryTableBody.insertRow();
                row.insertCell().textContent = reason;
                row.insertCell().textContent = data.summaryByReason[reason].toFixed(2);
            }
        }

        // Summary by Staff
        if (Object.keys(data.summaryByStaff).length === 0) {
            absenceStaffSummaryTableBody.innerHTML = '<tr><td colspan="2">No absence summaries by staff.</td></tr>';
        } else {
            for (const staffName in data.summaryByStaff) {
                const row = absenceStaffSummaryTableBody.insertRow();
                row.insertCell().textContent = staffName;
                row.insertCell().textContent = data.summaryByStaff[staffName].toFixed(2);
            }
        }
    }


    // Download CSV
    function downloadCSV(csv, filename) {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute('href', url);
            link.setAttribute('download', filename);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    }


    // --- User Management (New Section) ---

    // Add User Form Submission
    addUserForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('newUsername').value;
        const password = document.getElementById('newPassword').value;
        const role = document.getElementById('newUserRole').value;

        try {
            await sendApiRequest('users/register', {
                method: 'POST',
                body: JSON.stringify({ username, password, role })
            });
            displayMessage('userMessage', 'User added successfully!');
            addUserForm.reset();
            fetchUsers(); // Refresh user list
        } catch (error) {
            displayMessage('userMessage', error.message, true);
        }
    });

    // Fetch User List
    async function fetchUsers() {
        try {
            const users = await sendApiRequest('users');
            userList.innerHTML = ''; // Clear current list
            users.forEach(u => {
                const row = userList.insertRow();
                row.dataset.id = u.id;
                row.insertCell().textContent = u.id;
                row.insertCell().textContent = u.username;
                row.insertCell().textContent = u.role;
                const actionsCell = row.insertCell();

                const editBtn = document.createElement('button');
                editBtn.textContent = 'Edit';
                editBtn.classList.add('edit-btn');
                editBtn.addEventListener('click', () => openEditUserModal(u));
                actionsCell.appendChild(editBtn);

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.classList.add('delete-btn');
                deleteBtn.addEventListener('click', () => deleteUser(u.id));
                actionsCell.appendChild(deleteBtn);
            });
        } catch (error) {
            displayMessage('userMessage', error.message, true);
        }
    }

    // Open Edit User Modal
    function openEditUserModal(user) {
        editUserId.value = user.id;
        editUsername.value = user.username;
        editUserRole.value = user.role;
        editUserPassword.value = ''; // Clear password field for security
        document.getElementById('editUserModal').style.display = 'block';
    }

    // Close Edit User Modal
    document.querySelector('.close-user-modal-button').addEventListener('click', () => {
        document.getElementById('editUserModal').style.display = 'none';
    });

    // Edit User Form Submission
    editUserForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = editUserId.value;
        const username = editUsername.value;
        const role = editUserRole.value;
        const password = editUserPassword.value; // Optional password change

        const updateData = { username, role };
        if (password) {
            updateData.password = password;
        }

        try {
            await sendApiRequest(`users/${id}`, {
                method: 'PUT',
                body: JSON.stringify(updateData)
            });
            displayMessage('userMessage', 'User updated successfully!');
            document.getElementById('editUserModal').style.display = 'none';
            fetchUsers(); // Refresh user list
        } catch (error) {
            displayMessage('userMessage', error.message, true);
        }
    });

    // Delete User
    async function deleteUser(id) {
        if (confirm('Are you sure you want to delete this user? This action is irreversible.')) {
            try {
                await sendApiRequest(`users/${id}`, { method: 'DELETE' });
                displayMessage('userMessage', 'User deleted successfully!');
                fetchUsers(); // Refresh user list
            } catch (error) {
                displayMessage('userMessage', error.message, true);
            }
        }
    }


    // --- Initial Load ---
    checkLoginStatus();
});