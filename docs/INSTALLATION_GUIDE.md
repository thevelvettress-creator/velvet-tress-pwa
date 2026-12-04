# INSTALLATION GUIDE — THE VELVET TRESS PWA

1. **Host the Project over HTTPS (or localhost):** Serve the project folder over a secure HTTPS URL (or local development server).
2. **Samsung Galaxy Tab (Primary Device):**
   - Open the app URL in **Google Chrome**.
   - Tap the Chrome menu (`⋮`) -> **Install app** / **Add to Home screen**.
   - Launch **Velvet Tress** from the home screen; data saves locally in IndexedDB and works offline even if the Windows laptop is off.
3. **Windows Laptop (Secondary View-Only Device):**
   - Open the app URL in **Google Chrome** in view-only mode (`SECONDARY_VIEWER`).
   - View-only devices display authorised records and clearly show when data may be stale if offline; creating, editing, or cancelling financial transactions is blocked.
4. **Backup & Recovery:**
   - Local encrypted backups are stored in the tablet's local backup vault, and encrypted versioned backup files are designated exclusively for **Google Drive** (no Dropbox, OneDrive, or AWS).
