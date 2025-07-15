// StaffAttendanceDesktop/app/public/script.js

document.addEventListener('DOMContentLoaded', () => {
    const staffIdInput = document.getElementById('staffId');
    const checkInBtn = document.getElementById('checkInBtn');
    const checkOutBtn = document.getElementById('checkOutBtn');

    // Barcode Scanner Mode Elements
    const scannerModeToggle = document.getElementById('scannerModeToggle');
    const currentScannerMode = document.getElementById('currentScannerMode');
    let isCheckInMode = true; // Default mode for barcode scan

    // Admin View Elements
    const loginSection = document.getElementById('loginSection');
    const adminUsernameInput = document.getElementById('adminUsername');
    const adminPasswordInput = document.getElementById('adminPassword');
    const loginBtn = document.getElementById('loginBtn');
    const loginMessage = document.getElementById('loginMessage');
    const adminSection = document.getElementById('adminSection');
    const refreshBtn = document.getElementById('refreshBtn'); // Attendance refresh
    const logoutBtn = document.getElementById('logoutBtn');
    const attendanceTableBody = document.querySelector('#attendanceTable tbody');

    // Filter Elements (Attendance)
    const filterStaffIdInput = document.getElementById('filterStaffId');
    const filterStartDateInput = document.getElementById('filterStartDate');
    const filterEndDateInput = document.getElementById('filterEndDate');
    const applyFilterBtn = document.getElementById('applyFilterBtn');
    const clearFilterBtn = document.getElementById('clearFilterBtn');
    const exportCsvBtn = document.getElementById('exportCsvBtn');

    // Staff Management Elements
    const newStaffIdInput = document.getElementById('newStaffId');
    const newStaffNameInput = document.getElementById('newStaffName');
    const addStaffBtn = document.getElementById('addStaffBtn');
    const staffTableBody = document.querySelector('#staffTable tbody');
    const refreshStaffBtn = document.getElementById('refreshStaffBtn');

    // Absence Management Elements
    const absenceManagementSection = document.getElementById('absenceManagementSection'); // Main section div
    const absenceStaffIdInput = document.getElementById('absenceStaffId');
    const absenceTypeSelect = document.getElementById('absenceType');
    const absenceStartDateInput = document.getElementById('absenceStartDate');
    const absenceEndDateInput = document.getElementById('absenceEndDate');
    const absenceReasonInput = document.getElementById('absenceReason');
    const absenceApprovedByInput = document.getElementById('absenceApprovedBy');
    const addAbsenceBtn = document.getElementById('addAbsenceBtn');
    const absencesTableBody = document.querySelector('#absencesTable tbody');
    const refreshAbsenceBtn = document.getElementById('refreshAbsenceBtn');

    // Absence Filter Elements
    const filterAbsenceStaffIdInput = document.getElementById('filterAbsenceStaffId');
    const filterAbsenceTypeSelect = document.getElementById('filterAbsenceType');
    const filterAbsenceStartDateInput = document.getElementById('filterAbsenceStartDate');
    const filterAbsenceEndDateInput = document.getElementById('filterAbsenceEndDate');
    const applyAbsenceFilterBtn = document.getElementById('applyAbsenceFilterBtn');
    const clearAbsenceFilterBtn = document.getElementById('clearAbsenceFilterBtn');

    // NEW: Report Elements
    const reportStartDateInput = document.getElementById('reportStartDate');
    const reportEndDateInput = document.getElementById('reportEndDate');
    const reportStaffIdInput = document.getElementById('reportStaffId');
    const generateTotalHoursReportBtn = document.getElementById('generateTotalHoursReportBtn');
    const totalHoursReportTableBody = document.querySelector('#totalHoursReportTable tbody');


    // --- Backend API Base URL ---
    // IMPORTANT: This should point to your Express server's base URL, not including '/api'
    const API_BASE_URL = 'http://localhost:3000';

    // --- Helper function for making authenticated API requests ---
    async function apiRequest(endpoint, method = 'GET', body = null, requiresAuth = true) {
        const url = `${API_BASE_URL}${endpoint}`; // Construct full URL
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json',
            },
        };

        if (requiresAuth) {
            const token = getAuthToken();
            if (!token) {
                // If token is required but missing, alert and re-login
                alert('Authentication required. Please log in.');
                removeAuthToken();
                updateAdminUI();
                throw new Error('No authentication token found.');
            }
            options.headers['Authorization'] = `Bearer ${token}`;
        }

        if (body) {
            options.body = JSON.stringify(body);
        }

        try {
            const response = await fetch(url, options);

            if (response.status === 401 || response.status === 403) {
                alert('Session expired or unauthorized. Please log in again.');
                removeAuthToken();
                updateAdminUI();
                // Optionally, clear sensitive UI parts here
                throw new Error('Unauthorized or Forbidden access.');
            }

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ message: response.statusText }));
                throw new Error(`HTTP error! Status: ${response.status} - ${errorData.message || 'Unknown error'}`);
            }

            // Attempt to parse JSON, but handle cases where response might be empty (e.g., DELETE success)
            const contentType = response.headers.get("content-type");
            if (contentType && contentType.includes("application/json")) {
                return await response.json();
            } else {
                return response.text(); // Return text for non-JSON responses (e.g., plain success message)
            }
        } catch (error) {
            console.error(`API Request Error [${method} ${url}]:`, error);
            throw error; // Re-throw to allow calling functions to handle it
        }
    }


    // Function to get the authentication token from sessionStorage
    const getAuthToken = () => {
        return sessionStorage.getItem('adminToken');
    };

    // Function to set the authentication token in sessionStorage
    const setAuthToken = (token) => {
        sessionStorage.setItem('adminToken', token);
    };

    // Function to remove the authentication token from sessionStorage
    const removeAuthToken = () => {
        sessionStorage.removeItem('adminToken');
    };

    // Function to update UI based on login status
    const updateAdminUI = () => {
        if (getAuthToken()) {
            loginSection.style.display = 'none'; // Hide login form
            adminSection.style.display = 'block'; // Show admin section
            displayAttendance(); // Load attendance data if logged in
            displayStaffMembers(); // Load staff members if logged in
            displayAbsences(); // Load absence data if logged in
        } else {
            loginSection.style.display = 'flex'; // Show login form (flex for centering)
            adminSection.style.display = 'none'; // Hide admin section
            attendanceTableBody.innerHTML = ''; // Clear table if logged out
            staffTableBody.innerHTML = ''; // Clear staff table
            absencesTableBody.innerHTML = ''; // Clear absences table
            totalHoursReportTableBody.innerHTML = ''; // Clear report table
            loginMessage.textContent = ''; // Clear any previous login messages
            // Clear filter inputs when logging out
            filterStaffIdInput.value = '';
            filterStartDateInput.value = '';
            filterEndDateInput.value = '';
            // Clear absence filter inputs when logging out
            filterAbsenceStaffIdInput.value = '';
            filterAbsenceTypeSelect.value = '';
            filterAbsenceStartDateInput.value = '';
            filterAbsenceEndDateInput.value = '';
            // Clear report inputs when logging out
            reportStartDateInput.value = '';
            reportEndDateInput.value = '';
            reportStaffIdInput.value = '';
        }
    };

    // Helper function to format Date objects to YYYY-MM-DDTHH:mm for datetime-local input
    const formatDateTimeForInput = (dateString) => {
        if (!dateString || dateString === 'N/A') return '';
        const date = new Date(dateString);
        // datetime-local input expects 'YYYY-MM-DDTHH:mm'
        const year = date.getFullYear();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}`;
    };


    // --- Function to fetch and display attendance records from the backend ---
    const displayAttendance = async () => {
        attendanceTableBody.innerHTML = ''; // Clear existing rows

        // Construct query parameters for filtering
        const params = new URLSearchParams();
        const staffIdFilter = filterStaffIdInput.value.trim();
        const startDateFilter = filterStartDateInput.value; // YYYY-MM-DD format
        const endDateFilter = filterEndDateInput.value;     // YYYY-MM-DD format

        if (staffIdFilter) {
            params.append('staffId', staffIdFilter);
        }
        if (startDateFilter) {
            params.append('startDate', startDateFilter);
        }
        if (endDateFilter) {
            params.append('endDate', endDateFilter);
        }

        // Build the full URL with query parameters
        const endpoint = `/api/attendance?${params.toString()}`;

        try {
            const records = await apiRequest(endpoint, 'GET'); // Use apiRequest helper

            if (records.length === 0) {
                const row = attendanceTableBody.insertRow();
                const cell = row.insertCell(0);
                cell.colSpan = 5;
                cell.textContent = 'No attendance records found with current filters.';
                cell.style.textAlign = 'center';
                cell.style.fontStyle = 'italic';
                return;
            }

            records.forEach(record => {
                const row = attendanceTableBody.insertRow();
                row.dataset.recordId = record.id; // Store record ID on the row for easy access

                // Display original data
                row.insertCell(0).textContent = record.staffId;
                row.insertCell(1).textContent = record.checkInTime;
                row.insertCell(2).textContent = record.checkOutTime;
                row.insertCell(3).textContent = record.hoursWorked;

                // Create Actions cell
                const actionsCell = row.insertCell(4);
                const editBtn = document.createElement('button');
                editBtn.textContent = 'Edit';
                editBtn.classList.add('edit-btn');
                editBtn.style.marginRight = '5px';

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.classList.add('delete-btn');
                deleteBtn.style.backgroundColor = '#dc3545';
                deleteBtn.style.color = 'white';
                deleteBtn.style.border = 'none';

                actionsCell.appendChild(editBtn);
                actionsCell.appendChild(deleteBtn);

                // Add event listeners for edit and delete
                editBtn.addEventListener('click', () => editRecord(row, record));
                deleteBtn.addEventListener('click', () => deleteRecord(record.id));
            });
        } catch (error) {
            console.error('Error fetching attendance records:', error);
            // The apiRequest helper already handles auth errors, so this is for other network/server issues
            // No need for alert here as apiRequest already shows it for auth errors.
        }
    };

    // --- Function to handle editing an attendance record ---
    const editRecord = (row, record) => {
        // Toggle edit mode if already in edit mode for this row
        if (row.classList.contains('editing')) {
            // Revert to display mode and fetch fresh data
            displayAttendance();
            return;
        }

        // Remove editing class from any other row currently being edited
        document.querySelectorAll('.editing').forEach(r => {
            if (r !== row) { // Don't revert the current row
                displayAttendance(); // Re-render table to revert other rows
            }
        });


        row.classList.add('editing'); // Mark this row as being edited

        const cells = row.children; // Get all cells in the row

        // Store original values for potential revert if needed (optional, for more complex UIs)
        const originalStaffId = cells[0].textContent;
        const originalCheckInTime = record.checkInTime; // Use raw date string from record for accuracy
        const originalCheckOutTime = record.checkOutTime;

        // Make Staff ID editable (text input)
        cells[0].innerHTML = `<input type="text" value="${originalStaffId}" class="edit-staffid" style="width: 80px;">`;

        // Make Check In Time editable (datetime-local input)
        cells[1].innerHTML = `<input type="datetime-local" value="${formatDateTimeForInput(originalCheckInTime)}" class="edit-checkin" style="width: 140px;">`;

        // Make Check Out Time editable (datetime-local input, can be empty)
        cells[2].innerHTML = `<input type="datetime-local" value="${formatDateTimeForInput(originalCheckOutTime)}" class="edit-checkout" style="width: 140px;">`;

        // Hours Worked cell becomes placeholder or calculated display (not editable directly)
        cells[3].textContent = 'Updating...'; // Or keep original for now

        // Change buttons in Actions cell
        const actionsCell = cells[4];
        actionsCell.innerHTML = ''; // Clear existing buttons

        const saveBtn = document.createElement('button');
        saveBtn.textContent = 'Save';
        saveBtn.classList.add('save-btn');
        saveBtn.style.marginRight = '5px';
        saveBtn.style.backgroundColor = '#28a745';

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.classList.add('cancel-btn');
        cancelBtn.style.backgroundColor = '#6c757d';

        actionsCell.appendChild(saveBtn);
        actionsCell.appendChild(cancelBtn);

        saveBtn.addEventListener('click', () => saveRecord(row, record.id));
        cancelBtn.addEventListener('click', () => {
            row.classList.remove('editing');
            displayAttendance(); // Revert row by re-fetching data
        });
    };

    // --- Function to save an edited attendance record ---
    const saveRecord = async (row, recordId) => {
        const staffId = row.querySelector('.edit-staffid').value.trim();
        const checkInTime = row.querySelector('.edit-checkin').value;
        const checkOutTime = row.querySelector('.edit-checkout').value;

        if (!staffId || !checkInTime) {
            alert('Staff ID and Check In Time cannot be empty.');
            return;
        }

        // Construct the data payload for the PUT request
        const updatedData = {
            staffId: staffId,
            checkInTime: checkInTime || null, // Send null if empty
            checkOutTime: checkOutTime || null // Send null if empty
        };

        try {
            const data = await apiRequest(`/api/attendance/${recordId}`, 'PUT', updatedData); // Use apiRequest helper
            alert('Record updated successfully!');
            row.classList.remove('editing'); // Remove editing class
            displayAttendance(); // Refresh table to show updated data
        } catch (error) {
            console.error('Error updating record:', error);
            // The apiRequest helper already handles auth errors, so this is for other network/server issues
            alert('Failed to update record. See console for details.');
        }
    };

    // --- Function to handle deleting an attendance record ---
    const deleteRecord = async (recordId) => {
        if (!confirm('Are you sure you want to delete this attendance record? This action cannot be undone.')) {
            return; // User cancelled
        }

        try {
            await apiRequest(`/api/attendance/${recordId}`, 'DELETE'); // Use apiRequest helper
            alert(`Attendance record ${recordId} deleted successfully!`);
            displayAttendance(); // Refresh table after deletion
        } catch (error) {
            console.error('Error deleting record:', error);
            alert('Failed to delete record. See console for details.');
        }
    };

    // --- Functions for Staff Member Management ---

    // Function to fetch and display staff members
    const displayStaffMembers = async () => {
        staffTableBody.innerHTML = ''; // Clear existing rows

        try {
            const staffMembers = await apiRequest('/api/admin/staff', 'GET'); // Use apiRequest helper

            if (staffMembers.length === 0) {
                const row = staffTableBody.insertRow();
                const cell = row.insertCell(0);
                cell.colSpan = 3;
                cell.textContent = 'No staff members found. Add some above!';
                cell.style.textAlign = 'center';
                cell.style.fontStyle = 'italic';
                return;
            }

            staffMembers.forEach(staff => {
                const row = staffTableBody.insertRow();
                row.dataset.staffId = staff.staff_id; // Store staff ID on the row

                // Display staff data
                row.insertCell(0).textContent = staff.staff_id;
                row.insertCell(1).textContent = staff.staff_name;

                // Create Actions cell
                const actionsCell = row.insertCell(2);
                const editStaffBtn = document.createElement('button');
                editStaffBtn.textContent = 'Edit Name';
                editStaffBtn.classList.add('edit-btn'); // Reuse edit-btn class
                editStaffBtn.style.marginRight = '5px';

                const deleteStaffBtn = document.createElement('button');
                deleteStaffBtn.textContent = 'Delete';
                deleteStaffBtn.classList.add('delete-btn'); // Reuse delete-btn class

                actionsCell.appendChild(editStaffBtn);
                actionsCell.appendChild(deleteStaffBtn);

                editStaffBtn.addEventListener('click', () => editStaffMember(row, staff));
                deleteStaffBtn.addEventListener('click', () => deleteStaffMember(staff.staff_id));
            });
        } catch (error) {
            console.error('Error fetching staff members:', error);
            // The apiRequest helper already handles auth errors, so this is for other network/server issues
        }
    };

    // Function to add a new staff member
    addStaffBtn.addEventListener('click', async () => {
        const staffId = newStaffIdInput.value.trim();
        const staffName = newStaffNameInput.value.trim();

        if (!staffId || !staffName) {
            alert('Please enter both Staff ID and Staff Name.');
            return;
        }

        try {
            const data = await apiRequest('/api/admin/staff', 'POST', { staffId, staffName }); // Use apiRequest helper
            alert(`Staff member "${data.staff.staff_name}" (${data.staff.staff_id}) added successfully!`);
            newStaffIdInput.value = '';
            newStaffNameInput.value = '';
            displayStaffMembers(); // Refresh the staff list
        } catch (error) {
            console.error('Error adding staff member:', error);
            alert('Failed to add staff member. See console for details.');
        }
    });

    // Function to edit a staff member's name
    const editStaffMember = (row, staff) => {
        if (row.classList.contains('editing-staff')) {
            displayStaffMembers(); // Revert if already editing this row
            return;
        }

        document.querySelectorAll('.editing-staff').forEach(r => {
            if (r !== row) {
                displayStaffMembers(); // Revert other editing rows
            }
        });

        row.classList.add('editing-staff');

        const cells = row.children;
        const originalStaffName = cells[1].textContent;

        // Staff ID (first cell) remains non-editable
        cells[1].innerHTML = `<input type="text" value="${originalStaffName}" class="edit-staffname" style="width: 150px;">`;

        const actionsCell = cells[2];
        actionsCell.innerHTML = '';

        const saveStaffBtn = document.createElement('button');
        saveStaffBtn.textContent = 'Save';
        saveStaffBtn.classList.add('save-btn');
        saveStaffBtn.style.marginRight = '5px';

        const cancelStaffBtn = document.createElement('button');
        cancelStaffBtn.textContent = 'Cancel';
        cancelStaffBtn.classList.add('cancel-btn');

        actionsCell.appendChild(saveStaffBtn);
        actionsCell.appendChild(cancelStaffBtn);

        saveStaffBtn.addEventListener('click', () => saveStaffMember(row, staff.staff_id));
        cancelStaffBtn.addEventListener('click', () => {
            row.classList.remove('editing-staff');
            displayStaffMembers();
        });
    };

    // Function to save an edited staff member's name
    const saveStaffMember = async (row, staffId) => {
        const newStaffName = row.querySelector('.edit-staffname').value.trim();

        if (!newStaffName) {
            alert('Staff Name cannot be empty.');
            return;
        }

        try {
            const data = await apiRequest(`/api/admin/staff/${staffId}`, 'PUT', { staffName: newStaffName }); // Use apiRequest helper
            alert(`Staff member "${staffId}" updated successfully!`);
            row.classList.remove('editing-staff');
            displayStaffMembers();
        } catch (error) {
            console.error('Error updating staff member:', error);
            alert('Failed to update staff member. See console for details.');
        }
    };


    // Function to delete a staff member
    const deleteStaffMember = async (staffId) => {
        if (!confirm(`Are you sure you want to delete staff member "${staffId}"? This will not delete their attendance records, but will prevent future check-ins.`)) {
            return; // User cancelled
        }

        try {
            await apiRequest(`/api/admin/staff/${staffId}`, 'DELETE'); // Use apiRequest helper
            alert(`Staff member "${staffId}" deleted successfully!`);
            displayStaffMembers(); // Refresh the staff list
        } catch (error) {
            console.error('Error deleting staff member:', error);
            alert('Failed to delete staff member. See console for details.');
        }
    };

    // --- Functions for Staff Absence Management ---

    // Function to fetch and display absence records from the backend
    const displayAbsences = async () => {
        absencesTableBody.innerHTML = ''; // Clear existing rows

        // Construct query parameters for filtering absences
        const params = new URLSearchParams();
        const staffIdFilter = filterAbsenceStaffIdInput.value.trim();
        const absenceTypeFilter = filterAbsenceTypeSelect.value;
        const startDateFilter = filterAbsenceStartDateInput.value;
        const endDateFilter = filterAbsenceEndDateInput.value;

        if (staffIdFilter) {
            params.append('staffId', staffIdFilter);
        }
        if (absenceTypeFilter) {
            params.append('absenceType', absenceTypeFilter);
        }
        if (startDateFilter) {
            params.append('startDate', startDateFilter);
        }
        if (endDateFilter) {
            params.append('endDate', endDateFilter);
        }

        const endpoint = `/api/admin/absences?${params.toString()}`;

        try {
            const records = await apiRequest(endpoint, 'GET'); // Use apiRequest helper

            if (records.length === 0) {
                const row = absencesTableBody.insertRow();
                const cell = row.insertCell(0);
                cell.colSpan = 8;
                cell.textContent = 'No absence records found with current filters.';
                cell.style.textAlign = 'center';
                cell.style.fontStyle = 'italic';
                return;
            }

            records.forEach(record => {
                const row = absencesTableBody.insertRow();
                row.dataset.recordId = record.id; // Store record ID on the row

                row.insertCell(0).textContent = record.staffId;
                row.insertCell(1).textContent = record.absenceType;
                row.insertCell(2).textContent = record.startDate; // Already YYYY-MM-DD from backend
                row.insertCell(3).textContent = record.endDate;    // Already YYYY-MM-DD from backend
                row.insertCell(4).textContent = record.reason || 'N/A';
                row.insertCell(5).textContent = record.approvedBy || 'N/A';
                row.insertCell(6).textContent = record.createdAt;

                // Create Actions cell
                const actionsCell = row.insertCell(7);
                const editBtn = document.createElement('button');
                editBtn.textContent = 'Edit';
                editBtn.classList.add('edit-btn');
                editBtn.style.marginRight = '5px';

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = 'Delete';
                deleteBtn.classList.add('delete-btn');
                deleteBtn.style.backgroundColor = '#dc3545';
                deleteBtn.style.color = 'white';
                deleteBtn.style.border = 'none';

                actionsCell.appendChild(editBtn);
                actionsCell.appendChild(deleteBtn);

                // Add event listeners for edit and delete
                editBtn.addEventListener('click', () => editAbsenceRecord(row, record));
                deleteBtn.addEventListener('click', () => deleteAbsenceRecord(record.id));
            });
        } catch (error) {
            console.error('Error fetching absence records:', error);
            // The apiRequest helper already handles auth errors, so this is for other network/server issues
        }
    };

    // Function to handle adding a new absence record
    addAbsenceBtn.addEventListener('click', async () => {
        const staffId = absenceStaffIdInput.value.trim();
        const absenceType = absenceTypeSelect.value;
        const startDate = absenceStartDateInput.value;
        const endDate = absenceEndDateInput.value;
        const reason = absenceReasonInput.value.trim();
        const approvedBy = absenceApprovedByInput.value.trim();

        if (!staffId || !absenceType || !startDate || !endDate) {
            alert('Staff ID, Absence Type, Start Date, and End Date are required for absence record.');
            return;
        }

        if (new Date(startDate) > new Date(endDate)) {
            alert('Absence Start Date cannot be after End Date.');
            return;
        }

        try {
            const data = await apiRequest('/api/admin/absences', 'POST', { staffId, absenceType, startDate, endDate, reason, approvedBy }); // Use apiRequest helper
            alert(`Absence record added successfully for ${data.absence.staff_id}!`);
            // Clear form fields
            absenceStaffIdInput.value = '';
            absenceTypeSelect.value = '';
            absenceStartDateInput.value = '';
            absenceEndDateInput.value = '';
            absenceReasonInput.value = '';
            absenceApprovedByInput.value = '';
            displayAbsences(); // Refresh the absence list
        } catch (error) {
            console.error('Error adding absence record:', error);
            alert('Failed to add absence record. See console for details.');
        }
    });

    // Function to edit an absence record
    const editAbsenceRecord = (row, record) => {
        if (row.classList.contains('editing-absence')) {
            displayAbsences(); // Revert if already editing this row
            return;
        }

        document.querySelectorAll('.editing-absence').forEach(r => {
            if (r !== row) {
                displayAbsences(); // Revert other editing rows
            }
        });

        row.classList.add('editing-absence');

        const cells = row.children;
        const originalStaffId = cells[0].textContent;
        const originalAbsenceType = cells[1].textContent;
        const originalStartDate = cells[2].textContent;
        const originalEndDate = cells[3].textContent;
        const originalReason = cells[4].textContent;
        const originalApprovedBy = cells[5].textContent;

        cells[0].innerHTML = `<input type="text" value="${originalStaffId}" class="edit-absence-staffid" style="width: 80px;">`;
        cells[1].innerHTML = `
            <select class="edit-absence-type">
                <option value="Sick Leave" ${originalAbsenceType === 'Sick Leave' ? 'selected' : ''}>Sick Leave</option>
                <option value="Annual Leave" ${originalAbsenceType === 'Annual Leave' ? 'selected' : ''}>Annual Leave</option>
                <option value="Unpaid Leave" ${originalAbsenceType === 'Unpaid Leave' ? 'selected' : ''}>Unpaid Leave</option>
                <option value="Maternity/Paternity" ${originalAbsenceType === 'Maternity/Paternity' ? 'selected' : ''}>Maternity/Paternity</option>
                <option value="Other" ${originalAbsenceType === 'Other' ? 'selected' : ''}>Other</option>
            </select>`;
        cells[2].innerHTML = `<input type="date" value="${originalStartDate}" class="edit-absence-startdate" style="width: 120px;">`;
        cells[3].innerHTML = `<input type="date" value="${originalEndDate}" class="edit-absence-enddate" style="width: 120px;">`;
        cells[4].innerHTML = `<input type="text" value="${originalReason !== 'N/A' ? originalReason : ''}" class="edit-absence-reason" style="width: 150px;">`;
        cells[5].innerHTML = `<input type="text" value="${originalApprovedBy !== 'N/A' ? originalApprovedBy : ''}" class="edit-absence-approvedby" style="width: 100px;">`;
        cells[6].textContent = record.createdAt; // creation date is not editable

        const actionsCell = cells[7];
        actionsCell.innerHTML = '';

        const saveBtn = document.createElement('button');
        saveBtn.textContent = 'Save';
        saveBtn.classList.add('save-btn');
        saveBtn.style.marginRight = '5px';
        saveBtn.style.backgroundColor = '#28a745';

        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Cancel';
        cancelBtn.classList.add('cancel-btn');
        cancelBtn.style.backgroundColor = '#6c757d';

        actionsCell.appendChild(saveBtn);
        actionsCell.appendChild(cancelBtn);

        saveBtn.addEventListener('click', () => saveAbsenceRecord(row, record.id));
        cancelBtn.addEventListener('click', () => {
            row.classList.remove('editing-absence');
            displayAbsences();
        });
    };

    // Function to save an edited absence record
    const saveAbsenceRecord = async (row, recordId) => {
        const staffId = row.querySelector('.edit-absence-staffid').value.trim();
        const absenceType = row.querySelector('.edit-absence-type').value;
        const startDate = row.querySelector('.edit-absence-startdate').value;
        const endDate = row.querySelector('.edit-absence-enddate').value;
        const reason = row.querySelector('.edit-absence-reason').value.trim();
        const approvedBy = row.querySelector('.edit-absence-approvedby').value.trim();

        if (!staffId || !absenceType || !startDate || !endDate) {
            alert('Staff ID, Absence Type, Start Date, and End Date cannot be empty.');
            return;
        }

        if (new Date(startDate) > new Date(endDate)) {
            alert('Absence Start Date cannot be after End Date.');
            return;
        }

        const updatedData = {
            staffId,
            absenceType,
            startDate,
            endDate,
            reason: reason || null,
            approvedBy: approvedBy || null
        };

        try {
            const data = await apiRequest(`/api/admin/absences/${recordId}`, 'PUT', updatedData); // Use apiRequest helper
            alert('Absence record updated successfully!');
            row.classList.remove('editing-absence');
            displayAbsences();
        } catch (error) {
            console.error('Error updating absence record:', error);
            alert('Failed to update absence record. See console for details.');
        }
    };

    // Function to delete an absence record
    const deleteAbsenceRecord = async (recordId) => {
        if (!confirm('Are you sure you want to delete this absence record? This action cannot be undone.')) {
            return;
        }

        try {
            await apiRequest(`/api/admin/absences/${recordId}`, 'DELETE'); // Use apiRequest helper
            alert(`Absence record ${recordId} deleted successfully!`);
            displayAbsences();
        } catch (error) {
            console.error('Error deleting absence record:', error);
            alert('Failed to delete absence record. See console for details.');
        }
    };

    // --- NEW: Report Generation Functions ---
    const generateTotalHoursReport = async () => {
        totalHoursReportTableBody.innerHTML = ''; // Clear existing rows

        const startDate = reportStartDateInput.value;
        const endDate = reportEndDateInput.value;
        const staffId = reportStaffIdInput.value.trim();

        if (!startDate || !endDate) {
            alert('Please select both a Start Date and an End Date for the report.');
            return;
        }

        if (new Date(startDate) > new Date(endDate)) {
            alert('Report Start Date cannot be after End Date.');
            return;
        }

        const params = new URLSearchParams();
        params.append('startDate', startDate);
        params.append('endDate', endDate);
        if (staffId) {
            params.append('staffId', staffId);
        }

        const endpoint = `/api/admin/reports/total-hours?${params.toString()}`;

        try {
            const reportData = await apiRequest(endpoint, 'GET'); // Use apiRequest helper

            if (reportData.length === 0) {
                const row = totalHoursReportTableBody.insertRow();
                const cell = row.insertCell(0);
                cell.colSpan = 3;
                cell.textContent = 'No total hours data found for the selected period/staff.';
                cell.style.textAlign = 'center';
                cell.style.fontStyle = 'italic';
                return;
            }

            reportData.forEach(item => {
                const row = totalHoursReportTableBody.insertRow();
                row.insertCell(0).textContent = item.staffId;
                row.insertCell(1).textContent = item.staffName || 'Unknown Staff';
                row.insertCell(2).textContent = `${item.totalHours.toFixed(2)} hours`;
            });

        } catch (error) {
            console.error('Error generating total hours report:', error);
            alert('Failed to generate report. See console for details.');
        }
    };


    // --- Event Listeners ---

    // Login Form Submission
    loginBtn.addEventListener('click', async (e) => {
        e.preventDefault(); // Prevent default form submission
        const username = adminUsernameInput.value.trim();
        const password = adminPasswordInput.value.trim();

        if (!username || !password) {
            loginMessage.textContent = 'Please enter both username and password.';
            return;
        }

        try {
            // Using the raw fetch here because login doesn't use a token yet
            const response = await fetch(`${API_BASE_URL}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (response.ok) {
                setAuthToken(data.token);
                updateAdminUI(); // Update UI on successful login
                loginMessage.textContent = ''; // Clear message
                adminUsernameInput.value = ''; // Clear username
                adminPasswordInput.value = ''; // Clear password
            } else {
                loginMessage.textContent = data.message || 'Login failed. Invalid credentials.';
            }
        } catch (error) {
            console.error('Login error:', error);
            loginMessage.textContent = 'Failed to connect to the login server.';
        }
    });

    // Logout Button
    logoutBtn.addEventListener('click', () => {
        removeAuthToken();
        updateAdminUI();
        alert('You have been logged out.');
    });

    // Refresh Buttons
    refreshBtn.addEventListener('click', displayAttendance); // For attendance
    refreshStaffBtn.addEventListener('click', displayStaffMembers); // For staff
    refreshAbsenceBtn.addEventListener('click', displayAbsences); // For absences

    // Filter Buttons (Attendance)
    applyFilterBtn.addEventListener('click', displayAttendance);
    clearFilterBtn.addEventListener('click', () => {
        filterStaffIdInput.value = '';
        filterStartDateInput.value = '';
        filterEndDateInput.value = '';
        displayAttendance(); // Refresh with no filters
    });

    // Filter Buttons (Absence)
    applyAbsenceFilterBtn.addEventListener('click', displayAbsences);
    clearAbsenceFilterBtn.addEventListener('click', () => {
        filterAbsenceStaffIdInput.value = '';
        filterAbsenceTypeSelect.value = '';
        filterAbsenceStartDateInput.value = '';
        filterAbsenceEndDateInput.value = '';
        displayAbsences();
    });

    // Export CSV Button
    exportCsvBtn.addEventListener('click', async () => {
        const token = getAuthToken();
        if (!token) {
            alert('Not authorized to export. Please log in.');
            return;
        }

        const params = new URLSearchParams();
        const staffIdFilter = filterStaffIdInput.value.trim();
        const startDateFilter = filterStartDateInput.value;
        const endDateFilter = filterEndDateInput.value;

        if (staffIdFilter) {
            params.append('staffId', staffIdFilter);
        }
        if (startDateFilter) {
            params.append('startDate', startDateFilter);
        }
        if (endDateFilter) {
            params.append('endDate', endDateFilter);
        }

        const url = `${API_BASE_URL}/admin/attendance/export-csv?${params.toString()}`;

        try {
            // Note: We use raw fetch here because we expect a blob/file, not JSON
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.status === 401 || response.status === 403) {
                alert('Session expired or unauthorized to export. Please log in again.');
                removeAuthToken();
                updateAdminUI();
                return;
            }
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
            }

            // Get the blob response
            const blob = await response.blob();
            // Get filename from Content-Disposition header if available, otherwise default
            const contentDisposition = response.headers.get('Content-Disposition');
            let filename = 'attendance_export.csv';
            if (contentDisposition && contentDisposition.includes('filename=')) {
                filename = contentDisposition.split('filename=')[1].split(';')[0].replace(/"/g, '');
            }

            // Create a temporary URL for the blob and trigger download
            const downloadUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = filename; // Suggested filename
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(downloadUrl); // Clean up the URL

            alert('Attendance data exported successfully!');

        } catch (error) {
            console.error('Error exporting CSV:', error);
            alert('Failed to export attendance data. See console for details.');
        }
    });


    // Generate Total Hours Report Button
    generateTotalHoursReportBtn.addEventListener('click', generateTotalHoursReport);


    // --- Kiosk Mode (Check-in/Check-out) Logic ---
    // Note: This part is typically in staff_kiosk.html's script.js, but
    // if this script is shared, ensure elements exist in the DOM.

    // Barcode scanner mode toggle
    if (scannerModeToggle && currentScannerMode) {
        scannerModeToggle.addEventListener('click', () => {
            isCheckInMode = !isCheckInMode;
            currentScannerMode.textContent = isCheckInMode ? 'Check-in Mode' : 'Check-out Mode';
            scannerModeToggle.textContent = isCheckInMode ? 'Switch to Check-out Mode' : 'Switch to Check-in Mode';
            // Provide visual feedback if possible, e.g., change input border color
            staffIdInput.placeholder = isCheckInMode ? 'Scan Staff ID (Check-in)' : 'Scan Staff ID (Check-out)';
            alert(`Switched to ${isCheckInMode ? 'Check-in' : 'Check-out'} Mode.`);
        });
    }

    // Manual Check-in/Check-out buttons (if present in this dashboard's HTML)
    if (checkInBtn) {
        checkInBtn.addEventListener('click', async () => {
            const staffId = staffIdInput.value.trim();
            if (!staffId) {
                alert('Please enter Staff ID.');
                return;
            }
            // Using a direct fetch here as kiosk doesn't rely on admin token
            try {
                const response = await fetch(`${API_BASE_URL}/checkin`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ staffId })
                });
                const data = await response.json();
                if (response.ok) {
                    alert(`Check-in successful for Staff ID: ${staffId}. Message: ${data.message}`);
                } else {
                    alert(`Check-in failed for Staff ID: ${staffId}. Error: ${data.message || 'Unknown error'}`);
                }
                staffIdInput.value = ''; // Clear input
            } catch (error) {
                console.error('Check-in error:', error);
                alert('Network error or server unreachable for check-in.');
            }
        });
    }

    if (checkOutBtn) {
        checkOutBtn.addEventListener('click', async () => {
            const staffId = staffIdInput.value.trim();
            if (!staffId) {
                alert('Please enter Staff ID.');
                return;
            }
            // Using a direct fetch here as kiosk doesn't rely on admin token
            try {
                const response = await fetch(`${API_BASE_URL}/checkout`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ staffId })
                });
                const data = await response.json();
                if (response.ok) {
                    alert(`Check-out successful for Staff ID: ${staffId}. Message: ${data.message}`);
                } else {
                    alert(`Check-out failed for Staff ID: ${staffId}. Error: ${data.message || 'Unknown error'}`);
                }
                staffIdInput.value = ''; // Clear input
            } catch (error) {
                console.error('Check-out error:', error);
                alert('Network error or server unreachable for check-out.');
            }
        });
    }

    // Barcode scanning input listener (if staffIdInput is used for scanning)
    if (staffIdInput) {
        staffIdInput.addEventListener('keypress', async (event) => {
            if (event.key === 'Enter') {
                event.preventDefault(); // Prevent form submission
                const staffId = staffIdInput.value.trim();
                if (!staffId) {
                    alert('Please scan Staff ID.');
                    return;
                }

                const endpoint = isCheckInMode ? '/checkin' : '/checkout';
                const action = isCheckInMode ? 'Check-in' : 'Check-out';

                try {
                    // Using a direct fetch here as kiosk doesn't rely on admin token
                    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ staffId })
                    });
                    const data = await response.json();
                    if (response.ok) {
                        alert(`${action} successful for Staff ID: ${staffId}. Message: ${data.message}`);
                    } else {
                        alert(`${action} failed for Staff ID: ${staffId}. Error: ${data.message || 'Unknown error'}`);
                    }
                    staffIdInput.value = ''; // Clear input after scan
                } catch (error) {
                    console.error(`${action} error:`, error);
                    alert(`Network error or server unreachable for ${action.toLowerCase()}.`);
                }
            }
        });
    }


    // Initial UI update when the page loads
    updateAdminUI();
});