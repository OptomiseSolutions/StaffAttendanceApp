// app/public/script.js

console.log("SCRIPT.JS LOADED");

// --- Helper Functions and Section Handlers remain unchanged ---

function showSection(sectionId) {
    console.log('showSection called with:', sectionId);
    document.getElementById('loginSection').style.display = 'none';
    document.getElementById('dashboardSection').style.display = 'none';
    document.getElementById(sectionId).style.display = '';
}

function displayMessage(elementId, message, isError) {
    const el = document.getElementById(elementId);
    el.textContent = message;
    el.style.color = isError ? 'red' : 'green';
}

// --- API Calls (via Context Bridge) ---

async function handleLogin(event) {
    event.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    displayMessage('loginMessage', 'Logging in...', false);
    try {
        const result = await window.electronAPI.login({ username, password });
        if (result.success) {
            displayMessage('loginMessage', 'Login successful!', false);
            showSection('dashboardSection');
        } else {
            displayMessage('loginMessage', result.message, true);
        }
    } catch (error) {
        console.error('Login error:', error);
        displayMessage('loginMessage', 'An error occurred during login.', true);
    }
}

async function handleLogout() {
    displayMessage('loginMessage', 'Logging out...', false);
    try {
        const result = await window.electronAPI.logout();
        if (result.success) {
            displayMessage('loginMessage', 'Logged out successfully.', false);
            showSection('loginSection');
            document.getElementById('loginForm').reset();
        } else {
            displayMessage('loginMessage', result.message, true);
        }
    } catch (error) {
        console.error('Logout error:', error);
        displayMessage('loginMessage', 'An error occurred during logout.', true);
    }
}

async function checkLoginStatus() {
    try {
        const status = await window.electronAPI.checkAuthStatus();
        if (status.isLoggedIn) {
            showSection('dashboardSection');
            const userManagementNav = document.getElementById('navUserManagement');
            const userManagementSection = document.getElementById('userManagementSection');
            if (userManagementNav) userManagementNav.style.display = status.role === 'admin' ? 'block' : 'none';
            if (userManagementSection) userManagementSection.style.display = status.role === 'admin' ? 'block' : 'none';
        } else {
            showSection('loginSection');
        }
    } catch (error) {
        console.error('Error checking login status:', error);
        showSection('loginSection');
    }
}

async function fetchAttendanceRecords() {
    const dateFilter = document.getElementById('attendanceDateFilter').value;
    const staffIdFilter = document.getElementById('attendanceStaffIdFilter').value;
    const attendanceTableBody = document.getElementById('attendanceTableBody');
    const attendanceMessage = document.getElementById('attendanceMessage');

    displayMessage('attendanceMessage', 'Fetching records...', false);
    attendanceTableBody.innerHTML = '';

    try {
        const response = await window.electronAPI.getAttendance({ date: dateFilter, staffId: staffIdFilter });
        const records = response.records || [];
        if (records.length > 0) {
            records.forEach(record => {
                const row = attendanceTableBody.insertRow();
                row.insertCell().textContent = record.staffId;
                row.insertCell().textContent = record.checkInTime ? new Date(record.checkInTime).toLocaleString() : 'N/A';
                row.insertCell().textContent = record.checkOutTime ? new Date(record.checkOutTime).toLocaleString() : 'N/A';
                row.insertCell().textContent = record.hoursWorked !== null ? record.hoursWorked.toFixed(2) : 'N/A';

                const actionsCell = row.insertCell();
                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.onclick = async () => {
                    if (confirm(`Are you sure you want to delete this attendance record?`)) {
                        const result = await window.electronAPI.deleteAttendance(record.id);
                        if (result.success) {
                            displayMessage('attendanceMessage', 'Record deleted successfully.', false);
                            fetchAttendanceRecords();
                        } else {
                            displayMessage('attendanceMessage', result.message, true);
                        }
                    }
                };
                actionsCell.appendChild(deleteBtn);
            });
            displayMessage('attendanceMessage', `Found ${records.length} record(s).`, false);
        } else {
            displayMessage('attendanceMessage', 'No attendance records found for the given filters.', true);
        }
    } catch (error) {
        console.error('Error fetching attendance records:', error);
        displayMessage('attendanceMessage', 'An error occurred while fetching attendance records.', true);
    }
}

function clearAttendanceFilters() {
    document.getElementById('attendanceDateFilter').value = '';
    document.getElementById('attendanceStaffIdFilter').value = '';
    fetchAttendanceRecords();
}

async function handleAddStaff(event) {
    event.preventDefault();
    const staffId = document.getElementById('staff_id').value;
    const staffName = document.getElementById('staff_name').value;
    displayMessage('addStaffMessage', 'Adding staff...', false);
    try {
        const result = await window.electronAPI.addStaffMember({ staffId: staffId, name: staffName });
        if (result.success) {
            displayMessage('addStaffMessage', result.message, false);
            document.getElementById('addStaffForm').reset();
            fetchStaffMembers();
        } else {
            displayMessage('addStaffMessage', result.message, true);
        }
    } catch (error) {
        console.error('Error adding staff:', error);
        displayMessage('addStaffMessage', 'An error occurred while adding staff.', true);
    }
}

async function fetchStaffMembers() {
    const staffTableBody = document.getElementById('staffTableBody');
    staffTableBody.innerHTML = '';
    try {
        const staffMembers = await window.electronAPI.getStaffMembers();
        if (staffMembers.length > 0) {
            staffMembers.forEach(member => {
                const row = staffTableBody.insertRow();
                row.insertCell().textContent = member.staff_id;
                row.insertCell().textContent = member.name;
                const actionsCell = row.insertCell();
                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.onclick = async () => {
                    if (confirm(`Are you sure you want to delete staff member ${member.name} (${member.staff_id})?`)) {
                        const result = await window.electronAPI.deleteStaff(member.id);
                        if (result.success) {
                            displayMessage('addStaffMessage', 'Staff member deleted.', false);
                            fetchStaffMembers();
                        } else {
                            displayMessage('addStaffMessage', result.message, true);
                        }
                    }
                };
                actionsCell.appendChild(deleteBtn);
            });
        } else {
            displayMessage('addStaffMessage', 'No staff members found.', true);
        }
    } catch (error) {
        console.error('Error fetching staff members:', error);
        displayMessage('addStaffMessage', 'An error occurred while fetching staff members.', true);
    }
}

// --- Absence Management Functions ---

async function handleAddAbsence(event) {
    event.preventDefault();
    const staffId = document.getElementById('absenceStaffId').value;
    const startDate = document.getElementById('absenceStartDate').value;
    const startTime = document.getElementById('absenceStartTime').value;
    const endDate = document.getElementById('absenceEndDate').value;
    const endTime = document.getElementById('absenceEndTime').value;
    const reason = document.getElementById('absenceReason').value;
    const includeInWorkedHours = !!document.getElementById('absenceIncludeInWorkedHours').checked;

    const startDateTime = `${startDate}T${startTime}`;
    const endDateTime = `${endDate}T${endTime}`;

    displayMessage('addAbsenceMessage', 'Adding absence...', false);
    try {
        const result = await window.electronAPI.addAbsence({
            staffId,
            startDate: startDateTime,
            endDate: endDateTime,
            reason,
            includeInWorkedHours
        });
        if (result.success) {
            displayMessage('addAbsenceMessage', 'Absence added successfully!', false);
            document.getElementById('addAbsenceForm').reset();
            fetchAbsences();
        } else {
            displayMessage('addAbsenceMessage', result.message, true);
        }
    } catch (error) {
        console.error('Error adding absence:', error);
        displayMessage('addAbsenceMessage', 'An error occurred while adding absence.', true);
    }
}

async function fetchAbsences() {
    const absencesTableBody = document.getElementById('absencesTableBody');
    absencesTableBody.innerHTML = '';
    try {
        const absences = await window.electronAPI.getAbsences();
        if (absences.length > 0) {
            absences.forEach(absence => {
                const row = absencesTableBody.insertRow();
                row.insertCell().textContent = absence.staffId;
                row.insertCell().textContent = absence.staffName || '';
                row.insertCell().textContent = absence.startDate ? absence.startDate.replace('T', ' ') : '';
                row.insertCell().textContent = absence.endDate ? absence.endDate.replace('T', ' ') : '';
                row.insertCell().textContent = absence.reason;
                row.insertCell().textContent = absence.includeInWorkedHours ? 'Yes' : 'No';

                const actionsCell = row.insertCell();
                const editBtn = document.createElement('button');
                editBtn.textContent = 'Edit';
                editBtn.onclick = () => openEditAbsenceModal(absence);
                actionsCell.appendChild(editBtn);

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.onclick = async () => {
                    if (confirm(`Are you sure you want to delete this absence record?`)) {
                        const result = await window.electronAPI.deleteAbsence(absence.id);
                        if (result.success) {
                            displayMessage('absencesMessage', 'Absence deleted successfully.', false);
                            fetchAbsences();
                        } else {
                            displayMessage('absencesMessage', result.message, true);
                        }
                    }
                };
                actionsCell.appendChild(deleteBtn);
            });
        } else {
            displayMessage('absencesMessage', 'No absence records found.', false);
        }
    } catch (error) {
        console.error('Error fetching absences:', error);
        displayMessage('absencesMessage', 'An error occurred while fetching absences.', true);
    }
}

async function openEditAbsenceModal(absence) {
    try {
        const modal = document.getElementById('editAbsenceModal');
        document.getElementById('editAbsenceRecordId').value = absence.id;
        document.getElementById('editAbsenceStaffId').value = absence.staffId;

        // Split date/time for editing
        const [startDate, startTime = ''] = (absence.startDate || '').split('T');
        const [endDate, endTime = ''] = (absence.endDate || '').split('T');
        document.getElementById('editAbsenceStartDate').value = startDate || '';
        document.getElementById('editAbsenceStartTime').value = startTime || '';
        document.getElementById('editAbsenceEndDate').value = endDate || '';
        document.getElementById('editAbsenceEndTime').value = endTime || '';

        document.getElementById('editAbsenceReason').value = absence.reason;
        document.getElementById('editAbsenceIncludeInWorkedHours').checked = !!absence.includeInWorkedHours;
        modal.style.display = 'block';

        const closeModalBtn = document.getElementById('closeEditAbsenceModalBtn');
        closeModalBtn.onclick = function() {
            modal.style.display = 'none';
        }
    } catch (error) {
        console.error('Error opening edit absence modal:', error);
        displayMessage('absencesMessage', 'Failed to retrieve absence record for editing.', true);
    }
}

async function handleEditAbsence(event) {
    event.preventDefault();
    const id = document.getElementById('editAbsenceRecordId').value;
    const staffId = document.getElementById('editAbsenceStaffId').value;
    const startDate = document.getElementById('editAbsenceStartDate').value;
    const startTime = document.getElementById('editAbsenceStartTime').value;
    const endDate = document.getElementById('editAbsenceEndDate').value;
    const endTime = document.getElementById('editAbsenceEndTime').value;
    const reason = document.getElementById('editAbsenceReason').value;
    const includeInWorkedHours = !!document.getElementById('editAbsenceIncludeInWorkedHours').checked;

    const startDateTime = `${startDate}T${startTime}`;
    const endDateTime = `${endDate}T${endTime}`;

    displayMessage('editAbsenceMessage', 'Saving changes...', false);
    try {
        const result = await window.electronAPI.updateAbsence({
            id,
            staffId,
            startDate: startDateTime,
            endDate: endDateTime,
            reason,
            includeInWorkedHours
        });
        if (result.success) {
            displayMessage('editAbsenceMessage', 'Absence updated successfully!', false);
            fetchAbsences();
            document.getElementById('editAbsenceModal').style.display = 'none';
        } else {
            displayMessage('editAbsenceMessage', result.message, true);
        }
    } catch (error) {
        console.error('Error updating absence:', error);
        displayMessage('editAbsenceMessage', 'An error occurred while updating the absence.', true);
    }
}

// --- User Management Functions ---
async function handleAddUser(event) {
    event.preventDefault();
    const username = document.getElementById('newUsername').value;
    const password = document.getElementById('newPassword').value;
    const role = document.getElementById('newUserRole').value;
    displayMessage('addUserMessage', 'Adding user...', false);
    try {
        const result = await window.electronAPI.addUser({ username, password, role });
        if (result.success) {
            displayMessage('addUserMessage', 'User added successfully!', false);
            document.getElementById('addUserForm').reset();
            fetchUsers();
        } else {
            displayMessage('addUserMessage', result.message, true);
        }
    } catch (error) {
        console.error('Error adding user:', error);
        displayMessage('addUserMessage', 'An error occurred while adding the user.', true);
    }
}

async function fetchUsers() {
    const usersTableBody = document.getElementById('usersTableBody');
    usersTableBody.innerHTML = '';
    try {
        const users = await window.electronAPI.getUsers();
        if (users.length > 0) {
            users.forEach(user => {
                const row = usersTableBody.insertRow();
                row.insertCell().textContent = user.id;
                row.insertCell().textContent = user.username;
                row.insertCell().textContent = user.role;
                const actionsCell = row.insertCell();

                const editBtn = document.createElement('button');
                editBtn.textContent = 'Edit';
                editBtn.onclick = () => openEditUserModal(user);
                actionsCell.appendChild(editBtn);

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.onclick = async () => {
                    if (confirm(`Are you sure you want to delete user ${user.username}?`)) {
                        const result = await window.electronAPI.deleteUser(user.id);
                        if (result.success) {
                            displayMessage('userManagementMessage', 'User deleted successfully.', false);
                            fetchUsers();
                        } else {
                            displayMessage('userManagementMessage', result.message, true);
                        }
                    }
                };
                actionsCell.appendChild(deleteBtn);
            });
        } else {
            displayMessage('userManagementMessage', 'No users found.', false);
        }
    } catch (error) {
        console.error('Error fetching users:', error);
        displayMessage('userManagementMessage', 'An error occurred while fetching users.', true);
    }
}

function openEditUserModal(user) {
    const modal = document.getElementById('editUserModal');
    document.getElementById('editUserHiddenId').value = user.id;
    document.getElementById('editUsernameInput').value = user.username;
    document.getElementById('editUserRoleSelect').value = user.role;
    modal.style.display = 'block';

    const closeModalBtn = document.getElementById('closeEditUserModalBtn');
    closeModalBtn.onclick = function() {
        modal.style.display = 'none';
    };
}

async function handleEditUser(event) {
    event.preventDefault();
    const id = document.getElementById('editUserHiddenId').value;
    const username = document.getElementById('editUsernameInput').value;
    const role = document.getElementById('editUserRoleSelect').value;
    displayMessage('editUserMessage', 'Saving changes...', false);
    try {
        const result = await window.electronAPI.updateUser({ id, username, role });
        if (result.success) {
            displayMessage('editUserMessage', 'User updated successfully!', false);
            fetchUsers();
            document.getElementById('editUserModal').style.display = 'none';
        } else {
            displayMessage('editUserMessage', result.message, true);
        }
    } catch (error) {
        console.error('Error updating user:', error);
        displayMessage('editUserMessage', 'An error occurred while updating the user.', true);
    }
}

async function handleGenerateDailyReport() {
    const reportDate = document.getElementById('reportDate').value;
    const reportOutputElement = document.getElementById('dailyReportOutput');
    document.getElementById('reportsMessage').textContent = '';
    reportOutputElement.innerHTML = '';

    if (!reportDate) {
        displayMessage('reportsMessage', 'Please select a date.', true);
        return;
    }

    try {
        const dailyRecords = await window.electronAPI.getDailyAttendanceReport(reportDate);

        if (dailyRecords && dailyRecords.length > 0) {
            const header = reportOutputElement.createTHead();
            const headerRow = header.insertRow();
            headerRow.innerHTML = '<th>Staff ID</th><th>Check In</th><th>Check Out</th><th>Hours Worked</th>';
            const body = document.createElement('tbody');
            reportOutputElement.appendChild(body);

            dailyRecords.forEach(record => {
                const row = body.insertRow();
                row.innerHTML = `<td>${record.staffId}</td><td>${record.checkInTime}</td><td>${record.checkOutTime}</td><td>${record.hoursWorked !== null ? record.hoursWorked.toFixed(2) : 'N/A'}</td>`;
            });

            displayMessage('reportsMessage', `Daily report for ${reportDate} generated successfully.`, false);
        } else {
            displayMessage('reportsMessage', `No attendance records found for ${reportDate}.`, true);
        }
    } catch (error) {
        console.error('Error generating daily report:', error);
        displayMessage('reportsMessage', 'An error occurred while generating the daily report.', true);
    }
}

async function handleGenerateHoursReport() {
    const startDate = document.getElementById('startDate').value;
    const endDate = document.getElementById('endDate').value;
    const reportOutputElement = document.getElementById('totalHoursReportOutput');
    document.getElementById('reportsMessage').textContent = '';
    reportOutputElement.innerHTML = '';

    if (!startDate || !endDate) {
        displayMessage('reportsMessage', 'Please select both a start and end date.', true);
        return;
    }

    try {
        const hoursRecords = await window.electronAPI.getStaffTotalHoursReport({ startDate, endDate });

        if (hoursRecords && hoursRecords.length > 0) {
            const header = reportOutputElement.createTHead();
            const headerRow = header.insertRow();
            headerRow.innerHTML = '<th>Staff ID</th><th>Name</th><th>Total Hours</th>';

            const body = document.createElement('tbody');
            reportOutputElement.appendChild(body);

            hoursRecords.forEach(record => {
                const row = body.insertRow();
                row.innerHTML = `<td>${record.staffId}</td><td>${record.name}</td><td>${Number(record.totalHours).toFixed(2)}</td>`;
            });
            displayMessage('reportsMessage', `Staff hours report from ${startDate} to ${endDate} generated successfully.`, false);
        } else {
            displayMessage('reportsMessage', `No staff hours records found for the selected date range.`, true);
        }
    } catch (error) {
        console.error('Error generating hours report:', error);
        displayMessage('reportsMessage', 'An error occurred while generating the staff hours report.', true);
    }
}

// --- Kiosk Mode Functions ---

async function handleKioskLogin(event) {
    event.preventDefault();
    const staffId = document.getElementById('kioskStaffId')?.value;
    const action = document.querySelector('input[name="kioskAction"]:checked')?.value;
    if (!staffId || !action) {
        displayMessage('kioskMessage', 'Please enter Staff ID and select an action.', true);
        return;
    }
    displayMessage('kioskMessage', `Checking ${action === 'checkin' ? 'in' : 'out'}...`, false);

    try {
        const result = await window.electronAPI.kioskAction({ staffId, action });
        if (result.success) {
            displayMessage('kioskMessage', result.message, false);
            document.getElementById('kioskForm').reset();
        } else {
            displayMessage('kioskMessage', result.message, true);
        }
    } catch (error) {
        console.error('Kiosk action error:', error);
        displayMessage('kioskMessage', 'An error occurred during the kiosk action.', true);
    }
}

// --- Staff Kiosk Window ---
async function handleShowKiosk() {
    try {
        await window.electronAPI.showKiosk();
    } catch (err) {
        console.error('Failed to open kiosk window:', err);
    }
}

// --- Event Listeners (unchanged) ---

document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM fully loaded and parsed");
    checkLoginStatus();

    document.getElementById('loginForm').addEventListener('submit', handleLogin);
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

    // Attendance filters
    const applyAttendanceFilterBtn = document.getElementById('applyAttendanceFilterBtn');
    if (applyAttendanceFilterBtn) applyAttendanceFilterBtn.addEventListener('click', fetchAttendanceRecords);

    const clearAttendanceFilterBtn = document.getElementById('clearAttendanceFilterBtn');
    if (clearAttendanceFilterBtn) clearAttendanceFilterBtn.addEventListener('click', clearAttendanceFilters);

    // Staff management
    const addStaffForm = document.getElementById('addStaffForm');
    if (addStaffForm) addStaffForm.addEventListener('submit', handleAddStaff);

    // Absence management
    const addAbsenceForm = document.getElementById('addAbsenceForm');
    if (addAbsenceForm) addAbsenceForm.addEventListener('submit', handleAddAbsence);

    const editAbsenceForm = document.getElementById('editAbsenceForm');
    if (editAbsenceForm) editAbsenceForm.addEventListener('submit', handleEditAbsence);

    // User management
    const addUserForm = document.getElementById('addUserForm');
    if (addUserForm) addUserForm.addEventListener('submit', handleAddUser);

    const editUserForm = document.getElementById('editUserForm');
    if (editUserForm) editUserForm.addEventListener('submit', handleEditUser);

    // Reports
    const generateDailyReportBtn = document.getElementById('generateDailyReportBtn');
    if (generateDailyReportBtn) generateDailyReportBtn.addEventListener('click', handleGenerateDailyReport);

    const generateHoursReportBtn = document.getElementById('generateHoursReportBtn');
    if (generateHoursReportBtn) generateHoursReportBtn.addEventListener('click', handleGenerateHoursReport);

    // Kiosk
    const kioskForm = document.getElementById('kioskForm');
    if (kioskForm) kioskForm.addEventListener('submit', handleKioskLogin);

    // Staff Kiosk Window
    const showKioskBtn = document.getElementById('showKioskBtn');
    if (showKioskBtn) showKioskBtn.addEventListener('click', handleShowKiosk);

    // Navigation (sidebar nav)
    const navAttendance = document.getElementById('navAttendance');
    if (navAttendance) navAttendance.addEventListener('click', () => {
        document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
        document.getElementById('attendanceView').style.display = '';
        fetchAttendanceRecords();
    });

    const navStaffManagement = document.getElementById('navStaffManagement');
    if (navStaffManagement) navStaffManagement.addEventListener('click', () => {
        document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
        document.getElementById('staffManagementSection').style.display = '';
        fetchStaffMembers();
    });

    const navAbsences = document.getElementById('navAbsences');
    if (navAbsences) navAbsences.addEventListener('click', () => {
        document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
        document.getElementById('manageAbsencesSection').style.display = '';
        document.getElementById('addAbsence').style.display = 'block';
        fetchAbsences();
    });

    const navReports = document.getElementById('navReports');
    if (navReports) navReports.addEventListener('click', () => {
        document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
        document.getElementById('reportsSection').style.display = '';
    });

    const navUserManagement = document.getElementById('navUserManagement');
    if (navUserManagement) navUserManagement.addEventListener('click', () => {
        document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
        document.getElementById('userManagementSection').style.display = '';
        fetchUsers();
    });

    // Optionally, default dashboard content
    if (document.getElementById('attendanceView')) {
        document.getElementById('attendanceView').style.display = '';
    }
});