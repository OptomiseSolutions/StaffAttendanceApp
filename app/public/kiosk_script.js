// app/public/kiosk_script.js

// --- Helper Functions for Kiosk ---

// Function to display messages or alerts in the kiosk
function displayMessage(elementId, message, isError = false) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = message;
        element.style.color = isError ? 'red' : 'green';
        element.style.display = 'block';
        setTimeout(() => {
            element.style.display = 'none';
            element.textContent = '';
        }, 5000); // Messages disappear after 5 seconds
    } else {
        console.warn(`Attempted to display kiosk message to non-existent element: ${elementId}`);
    }
}

// --- Kiosk API Calls (via Context Bridge) ---

async function handleKioskCheckIn() {
    const staffId = document.getElementById('staffIdInput').value;
    if (!staffId) {
        displayMessage('kioskMessage', 'Please enter a Staff ID.', true);
        return;
    }
    displayMessage('kioskMessage', 'Checking in...', false);
    try {
        const result = await window.electronAPI.checkInStaff(staffId);
        if (result.success) {
            displayMessage('kioskMessage', result.message, false);
            document.getElementById('staffIdInput').value = ''; // Clear input
        } else {
            displayMessage('kioskMessage', result.message, true);
        }
    } catch (error) {
        console.error('Kiosk Check-in error:', error);
        displayMessage('kioskMessage', 'An error occurred during check-in.', true);
    }
}

async function handleKioskCheckOut() {
    const staffId = document.getElementById('staffIdInput').value;
    if (!staffId) {
        displayMessage('kioskMessage', 'Please enter a Staff ID.', true);
        return;
    }
    displayMessage('kioskMessage', 'Checking out...', false);
    try {
        const result = await window.electronAPI.checkOutStaff(staffId);
        if (result.success) {
            displayMessage('kioskMessage', result.message, false);
            document.getElementById('staffIdInput').value = ''; // Clear input
        } else {
            displayMessage('kioskMessage', result.message, true);
        }
    } catch (error) {
        console.error('Kiosk Check-out error:', error);
        displayMessage('kioskMessage', 'An error occurred during check-out.', true);
    }
}


// --- Event Listeners for Kiosk ---

document.addEventListener('DOMContentLoaded', () => {
    console.log("=== KIOSK SCRIPT.JS DOM LOADED ===");

    const checkInBtn = document.getElementById('checkInBtn');
    const checkOutBtn = document.getElementById('checkOutBtn');
    const staffIdInput = document.getElementById('staffIdInput');

    if (checkInBtn) {
        checkInBtn.addEventListener('click', handleKioskCheckIn);
    }

    if (checkOutBtn) {
        checkOutBtn.addEventListener('click', handleKioskCheckOut);
    }

    // Allow pressing Enter key to trigger check-in/out
    if (staffIdInput) {
        staffIdInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                // Determine whether to check in or out based on active button or just try check-in
                // For simplicity, let's make Enter trigger check-in by default,
                // or you can add logic to check which button was last clicked or if a specific one is focused.
                handleKioskCheckIn(); 
            }
        });
    }
});