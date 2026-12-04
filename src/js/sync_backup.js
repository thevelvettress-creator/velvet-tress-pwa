import { BUSINESS_CONFIG } from './config.js';

export class SyncAndBackupManager {
  constructor(db, security) {
    this.db = db;
    this.security = security;
  }

  // Create versioned, encrypted backup in both Local Tablet Vault and Google Drive record list
  createEncryptedBackup({ triggerReason = "TRANSACTION", passphrase = "VT-OWNER-KEY-2026", simulateCloudFailure = false }) {
    this.db.state.lastBackupSeq += 1;
    const seq = String(this.db.state.lastBackupSeq).padStart(4, "0");
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    const versionTag = `v${seq}`;
    const filename = `VelvetTress_Backup_${stamp}_${versionTag}.vtenc`;

    const snapshotPayload = {
      exportedAt: now.toISOString(),
      business: BUSINESS_CONFIG.businessName,
      versionTag,
      triggerReason,
      data: this.db.state
    };
    const jsonStr = JSON.stringify(snapshotPayload);
    const envelope = this.security.encryptBackupPayload(jsonStr, passphrase);
    const sizeBytes = new TextEncoder().encode(JSON.stringify(envelope)).length;

    // 1. Local Tablet Backup (always recorded)
    const localRec = {
      backup_id: `LOC-BKP-${seq}`,
      backup_type: "LOCAL_TABLET",
      trigger_reason: triggerReason,
      filename,
      version_tag: versionTag,
      created_at: now.toISOString(),
      size_bytes: sizeBytes,
      sha256_checksum: envelope.checksumSha256,
      encrypted: 1,
      verified: 1,
      status: "SUCCESS",
      envelope,
      summary_json: {
        customersCount: this.db.state.customers.length,
        invoicesCount: this.db.state.invoices.length,
        membershipsCount: this.db.state.memberships.length,
        journalCount: this.db.state.journalEntries.length
      }
    };

    // Avoid duplicate filename if retrying identical backup job
    if (!this.db.state.localBackups.some(b => b.filename === filename)) {
      this.db.state.localBackups.push(localRec);
    }

    // 2. Google Drive Encrypted Versioned Backup (never overwrites prior verified backups)
    let cloudRec;
    if (simulateCloudFailure) {
      cloudRec = {
        backup_id: `GDRIVE-BKP-${seq}`,
        backup_type: "GOOGLE_DRIVE",
        trigger_reason: triggerReason,
        filename,
        version_tag: versionTag,
        created_at: now.toISOString(),
        size_bytes: sizeBytes,
        sha256_checksum: envelope.checksumSha256,
        encrypted: 1,
        verified: 0,
        status: "RETRY_QUEUED",
        envelope: null,
        summary_json: localRec.summary_json
      };
      this.db.state.settings.lastBackupStatus = "RETRY_QUEUED (OFFLINE / TRANSIENT ERROR)";
    } else {
      cloudRec = {
        backup_id: `GDRIVE-BKP-${seq}`,
        backup_type: "GOOGLE_DRIVE",
        trigger_reason: triggerReason,
        filename,
        version_tag: versionTag,
        created_at: now.toISOString(),
        size_bytes: sizeBytes,
        sha256_checksum: envelope.checksumSha256,
        encrypted: 1,
        verified: 1,
        status: "SUCCESS",
        envelope,
        summary_json: localRec.summary_json
      };
      this.db.state.settings.lastBackupStatus = "VERIFIED_ENCRYPTED_OK";
      this.db.state.settings.lastDailyBackupTime = now.toISOString();
    }

    if (!this.db.state.cloudBackups.some(b => b.filename === filename)) {
      this.db.state.cloudBackups.push(cloudRec);
    }

    this.db.addAuditLog({
      module: "Backup and Restore",
      action: "CREATE_ENCRYPTED_BACKUP",
      entityType: "BACKUP",
      entityId: localRec.backup_id,
      details: { filename, triggerReason, cloudStatus: cloudRec.status, checksum: envelope.checksumSha256 }
    });

    return { localBackup: localRec, cloudBackup: cloudRec };
  }

  retryFailedCloudBackups(passphrase = "VT-OWNER-KEY-2026") {
    let retried = 0;
    for (const b of this.db.state.cloudBackups) {
      if (b.status === "RETRY_QUEUED") {
        const localMatch = this.db.state.localBackups.find(l => l.filename === b.filename);
        if (localMatch && localMatch.envelope) {
          b.envelope = localMatch.envelope;
          b.verified = 1;
          b.status = "SUCCESS";
          retried += 1;
        }
      }
    }
    if (retried > 0) {
      this.db.state.settings.lastBackupStatus = "VERIFIED_ENCRYPTED_OK (RETRY COMPLETED)";
    }
    return { retriedCount: retried };
  }

  previewBackupContents(backupId, passphrase = "VT-OWNER-KEY-2026") {
    const rec = this.db.state.localBackups.find(b => b.backup_id === backupId)
      || this.db.state.cloudBackups.find(b => b.backup_id === backupId);
    if (!rec) throw new Error("Backup record not found.");
    if (!rec.envelope) throw new Error("Backup payload is queued for retry and not yet uploaded.");
    const decrypted = this.security.decryptBackupPayload(rec.envelope, passphrase);
    return {
      backupId: rec.backup_id,
      filename: rec.filename,
      versionTag: rec.version_tag,
      createdAt: rec.created_at,
      checksumSha256: rec.sha256_checksum,
      summary: {
        customers: decrypted.data.customers.length,
        invoices: decrypted.data.invoices.length,
        memberships: decrypted.data.memberships.length,
        journalEntries: decrypted.data.journalEntries.length
      },
      decryptedSnapshot: decrypted
    };
  }

  // Test restoration into an isolated sandbox dataset first while preserving live database untouched
  restoreIntoSandboxDataset(backupId, passphrase = "VT-OWNER-KEY-2026") {
    const preview = this.previewBackupContents(backupId, passphrase);
    const sandboxState = JSON.parse(JSON.stringify(preview.decryptedSnapshot.data));
    return {
      sandboxMode: true,
      restoredFromBackupId: backupId,
      liveDatabaseUntouched: true,
      sandboxCounts: {
        customers: sandboxState.customers.length,
        invoices: sandboxState.invoices.length,
        memberships: sandboxState.memberships.length,
        journalEntries: sandboxState.journalEntries.length
      },
      sandboxState
    };
  }

  // Commit restore to live database only after explicit owner confirmation & timestamp guard
  commitRestoreToLive({ backupId, passphrase = "VT-OWNER-KEY-2026", ownerConfirmed = false, allowOlderThanCurrent = false }) {
    if (!ownerConfirmed) {
      throw new Error("Explicit owner confirmation is required before restoring backup data.");
    }
    const preview = this.previewBackupContents(backupId, passphrase);
    const backupTime = Date.parse(preview.createdAt);
    const latestCurrentInvoiceTime = this.db.state.invoices.reduce((max, inv) => Math.max(max, Date.parse(inv.created_at || 0)), 0);

    if (!allowOlderThanCurrent && latestCurrentInvoiceTime > backupTime) {
      throw new Error("Blocked: Selected backup is older than newer local transaction data. Confirm override if intentional.");
    }

    const preservedAudit = [...this.db.state.auditLogs];
    this.db.state = JSON.parse(JSON.stringify(preview.decryptedSnapshot.data));
    this.db.state.auditLogs = preservedAudit;
    this.db.addAuditLog({
      module: "Backup and Restore",
      action: "RESTORE_LIVE_DATABASE",
      entityType: "BACKUP",
      entityId: backupId,
      reason: "Owner confirmed restoration after preview"
    });
    return { restored: true, backupId };
  }

  // Idempotent sync queue with conflict detection and transaction IDs
  enqueueSyncEvent({ transactionId, entityType, entityId, payload, updatedAt, deviceId }) {
    if (!transactionId) throw new Error("transactionId is required for idempotent sync.");
    if (this.db.state.processedIdempotencyKeys.includes(transactionId)) {
      return { accepted: false, duplicate: true, transactionId };
    }
    this.db.state.processedIdempotencyKeys.push(transactionId);
    const evt = {
      transaction_id: transactionId,
      entity_type: entityType,
      entity_id: entityId,
      payload,
      updated_at: updatedAt || new Date().toISOString(),
      device_id: deviceId || this.db.state.activeDevice.device_id,
      status: "QUEUED"
    };
    this.db.state.syncQueue.push(evt);
    return { accepted: true, duplicate: false, event: evt };
  }

  detectAndResolveConflicts(incomingEvents = []) {
    const applied = [];
    const conflicts = [];
    for (const ev of incomingEvents) {
      if (this.db.state.processedIdempotencyKeys.includes(ev.transaction_id)) {
        continue; // Idempotent skip
      }
      const existing = this.db.state.invoices.find(i => i.invoice_number === ev.entity_id);
      if (existing && existing.status !== ev.payload?.status) {
        conflicts.push({
          transaction_id: ev.transaction_id,
          entity_id: ev.entity_id,
          localStatus: existing.status,
          remoteStatus: ev.payload?.status,
          resolutionRequired: "OWNER_MANUAL_REVIEW"
        });
        continue;
      }
      this.db.state.processedIdempotencyKeys.push(ev.transaction_id);
      applied.push(ev.transaction_id);
    }
    return { appliedCount: applied.length, conflicts };
  }
}
