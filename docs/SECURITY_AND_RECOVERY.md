# SECURITY AND RECOVERY GUIDE

- **Authentication & Rate Limiting:** Owner PIN/password hashing uses per-salt SHA-256 (`SecurityService`), with failed-login rate limiting and session expiry enforcement.
- **Primary vs. Secondary Permissions:** Enforced authoritatively in `authorizeMutation()` (`src/js/security.js`), blocking non-primary or revoked devices from creating, editing, or cancelling financial transactions.
- **Backup Encryption & Restore:** Backups are encrypted prior to storage/upload with integrity checksum verification. Restoration previews contents first, supports testing into an isolated sandbox dataset (`restoreIntoSandboxDataset`) without touching live data, blocks silent overwrite of newer local data unless explicitly confirmed, and requires owner confirmation.
- **Storage Limitations:** Even when `navigator.storage.persist()` is granted, browser storage can still be lost due to physical device failure, OS/browser data clearing, or user actions—so regular encrypted local and Google Drive backups are essential.
