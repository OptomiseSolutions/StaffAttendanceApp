// app/public/kiosk_script.js

document.addEventListener('DOMContentLoaded', () => {
    // === API Base URL Adjustment ===
    // This is the CRITICAL line. It must point to your Express backend
    // running internally within the Electron app on port 3000.
    const API_BASE_URL = 'http://localhost:3000/api';
    // ===============================

    const staffIdInput = document.getElementById('staffIdInput');
    const checkInBtn = document.getElementById('checkInBtn');
    const checkOutBtn = document.getElementById('checkOutBtn');
    const kioskMessage = document.getElementById('kioskMessage');

    async function handleCheckAction(endpoint) {
        const staffId = staffIdInput.value.trim();
        if (!staffId) {
            kioskMessage.textContent = 'Please enter Staff ID.';
            kioskMessage.style.color = 'red';
            return;
        }

        try {
            const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ staffId })
            });
            const data = await response.json();
            if (response.ok) {
                kioskMessage.style.color = 'green';
                kioskMessage.textContent = data.message;
                staffIdInput.value = ''; // Clear input on success
            } else {
                kioskMessage.style.color = 'red';
                kioskMessage.textContent = data.message || `Error during ${endpoint.replace('check', 'Check-')}.`;
            }
        } catch (error) {
            console.error(`Error during ${endpoint}:`, error);
            kioskMessage.style.color = 'red';
            kioskMessage.textContent = `Network error or server unreachable.`;
        }
    }

    if (checkInBtn) {
        checkInBtn.addEventListener('click', () => handleCheckAction('checkin'));
    }
    if (checkOutBtn) {
        checkOutBtn.addEventListener('click', () => handleCheckAction('checkout'));
    }

    // Optional: Allow pressing Enter in the input field
    if (staffIdInput) {
        staffIdInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault(); // Prevent default form submission
                // You can decide whether Enter does check-in or check-out by default
                // Or check if the staff is already in to decide
                handleCheckAction('checkin'); // Default to check-in on Enter
            }
        });
    }
});