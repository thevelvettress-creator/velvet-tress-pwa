import { SalonDatabase } from './db.js';
import { SecurityService } from './security.js';
import { AccountingEngine } from './accounting.js';
import { MembershipEngine } from './membership.js';
import { BillingEngine } from './billing.js';
import { SyncAndBackupManager } from './sync_backup.js';
import { ReportsAndRemindersEngine } from './reports.js';
import { renderAppShell } from './ui.js';

export class VelvetTressApp {
  constructor() {
    this.db = new SalonDatabase();
    this.security = new SecurityService();
    this.accounting = new AccountingEngine(this.db);
    this.membership = new MembershipEngine(this.db, this.accounting);
    this.billing = new BillingEngine(this.db, this.membership, this.accounting);
    this.backupManager = new SyncAndBackupManager(this.db, this.security);
    this.reports = new ReportsAndRemindersEngine(this.db, this.accounting);
    this.activeModule = "Dashboard";
  }

  async boot() {
    await this.db.initIndexedDB();
    const existing = await this.db.loadFromIndexedDB();
    if (!existing) {
      this.db.state.ownerAuth.pinHash = await this.security.hashPinOrPassword("2026", this.db.state.ownerAuth.salt);
      this.db.addAuditLog({
        module: "System Boot",
        action: "INITIALIZE_MASTER_DB",
        entityType: "SYSTEM",
        entityId: "VT-INIT-1.0.0",
        reason: "Fresh installation initialized"
      });
      await this.db.saveToIndexedDB();
    }
    this.reports.refreshExpiryReminders();
    this.render();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  selectModule(moduleName) {
    this.activeModule = moduleName;
    this.render();
  }

  async handleAction(actionType) {
    if (actionType === "TRIGGER_BACKUP") {
      this.backupManager.createEncryptedBackup({ triggerReason: "MANUAL_OWNER_BACKUP" });
      await this.db.saveToIndexedDB();
      this.render();
    }
  }

  render() {
    renderAppShell({
      db: this.db,
      billing: this.billing,
      reports: this.reports,
      activeModule: this.activeModule,
      onSelectModule: (m) => this.selectModule(m),
      onAction: (a) => this.handleAction(a)
    });
  }
}

if (typeof document !== 'undefined') {
  window.addEventListener("DOMContentLoaded", () => {
    const app = new VelvetTressApp();
    app.boot();
  });
}
