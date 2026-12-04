import { BUSINESS_CONFIG, DEFAULT_QUOTAS } from './config.js';

export class SalonDatabase {
  constructor() {
    this.dbName = "VelvetTressDB_v1";
    this.dbVersion = 1;
    this.idb = null;
    this.state = {
      schemaVersion: "1.0.0",
      persistentStorageGranted: false,
      lastInvoiceSeq: 0,
      lastCustomerSeq: 0,
      lastPurchaseSeq: 0,
      lastBackupSeq: 0,
      lastAuditSeq: 0,
      activeDevice: {
        device_id: "DEV-TAB-PRIMARY-01",
        device_name: "Samsung Galaxy Tab (Primary POS)",
        device_role: "PRIMARY_TABLET",
        platform: "Android Chrome PWA",
        status: "ACTIVE",
        registered_at: "2026-04-01T09:00:00+05:30",
        last_seen_at: new Date().toISOString(),
        last_synced_at: null
      },
      devices: [
        {
          device_id: "DEV-TAB-PRIMARY-01",
          device_name: "Samsung Galaxy Tab (Primary POS)",
          device_role: "PRIMARY_TABLET",
          platform: "Android Chrome PWA",
          status: "ACTIVE",
          registered_at: "2026-04-01T09:00:00+05:30",
          revoked_at: null,
          last_seen_at: new Date().toISOString(),
          last_synced_at: null
        },
        {
          device_id: "DEV-WIN-VIEW-01",
          device_name: "Windows Laptop (View-Only Chrome)",
          device_role: "SECONDARY_VIEWER",
          platform: "Windows Chrome",
          status: "ACTIVE",
          registered_at: "2026-04-01T10:00:00+05:30",
          revoked_at: null,
          last_seen_at: null,
          last_synced_at: null
        }
      ],
      session: null,
      ownerAuth: {
        ownerName: BUSINESS_CONFIG.proprietor,
        salt: "VT_SALT_REWARI_2026",
        // Precomputed SHA-256 hash for default setup PIN "2026" with salt "VT_SALT_REWARI_2026" (can be changed in Security & Settings)
        pinHash: null
      },
      customers: [],
      catalogueItems: [
        {
          item_id: "ITEM-001",
          item_code: "VT-S001",
          item_type: "SERVICE",
          name: "Signature Haircut & Blowdry",
          category: "Haircut",
          description: "Precision women's haircut with wash and finish",
          rate_inr: 600,
          default_discount_pct: 0,
          purchase_cost_inr: 0,
          stock_qty: 0,
          min_stock_qty: 0,
          active: true
        },
        {
          item_id: "ITEM-002",
          item_code: "VT-S002",
          item_type: "SERVICE",
          name: "Velvet Glow Facial",
          category: "Facial",
          description: "Hydrating luxury facial treatment",
          rate_inr: 1500,
          default_discount_pct: 0,
          purchase_cost_inr: 0,
          stock_qty: 0,
          min_stock_qty: 0,
          active: true
        },
        {
          item_id: "ITEM-003",
          item_code: "VT-S003",
          item_type: "SERVICE",
          name: "Keratin & Argan Hair Spa",
          category: "Hair Spa",
          description: "Deep conditioning and hair repair spa",
          rate_inr: 2000,
          default_discount_pct: 0,
          purchase_cost_inr: 0,
          stock_qty: 0,
          min_stock_qty: 0,
          active: true
        },
        {
          item_id: "ITEM-004",
          item_code: "VT-P001",
          item_type: "PRODUCT",
          name: "Botanical Hair Serum (100ml)",
          category: "Hair Care",
          description: "Frizz-control shine serum",
          rate_inr: 850,
          default_discount_pct: 5,
          purchase_cost_inr: 450,
          stock_qty: 18,
          min_stock_qty: 5,
          expiry_date: "2027-10-31",
          active: true
        },
        {
          item_id: "ITEM-005",
          item_code: "VT-P002",
          item_type: "PRODUCT",
          name: "Rose & Gold Cleansing Gel",
          category: "Skin Care",
          description: "Gentle daily facial cleanser",
          rate_inr: 650,
          default_discount_pct: 0,
          purchase_cost_inr: 320,
          stock_qty: 3,
          min_stock_qty: 5,
          expiry_date: "2027-08-15",
          active: true
        }
      ],
      quotaConfig: JSON.parse(JSON.stringify(DEFAULT_QUOTAS)),
      memberships: [],
      invoices: [],
      customerCredits: [],
      outstandingAllocations: [],
      journalEntries: [],
      cashRegisterSessions: [
        {
          session_id: "CASH-2026-12-04",
          business_date: "2026-12-04",
          opening_cash_inr: 5000,
          expected_closing_cash_inr: 5000,
          physical_cash_count_inr: null,
          variance_inr: 0,
          bank_reconciled_inr: 0,
          upi_reconciled_inr: 0,
          status: "OPEN",
          owner_confirmed_by: null,
          closed_at: null
        }
      ],
      expenses: [],
      suppliers: [
        {
          supplier_id: "SUP-001",
          supplier_code: "VT-SUP-001",
          name: "Aura Botanicals India Pvt Ltd",
          contact_person: "Rajesh Verma",
          phone: "9811002233",
          address: "Gurugram, Haryana",
          balance_payable_inr: 0
        }
      ],
      purchases: [],
      stockMovements: [
        {
          movement_id: "SM-001",
          item_id: "ITEM-004",
          item_code: "VT-P001",
          item_name: "Botanical Hair Serum (100ml)",
          movement_type: "PURCHASE",
          qty_delta: 18,
          qty_after: 18,
          unit_cost_inr: 450,
          reference_id: "INIT-STOCK",
          reason: "Initial stock opening",
          created_at: "2026-12-01T10:00:00+05:30"
        },
        {
          movement_id: "SM-002",
          item_id: "ITEM-005",
          item_code: "VT-P002",
          item_name: "Rose & Gold Cleansing Gel",
          movement_type: "PURCHASE",
          qty_delta: 3,
          qty_after: 3,
          unit_cost_inr: 320,
          reference_id: "INIT-STOCK",
          reason: "Initial stock opening (low stock alert)",
          created_at: "2026-12-01T10:00:00+05:30"
        }
      ],
      expiryReminders: [],
      localBackups: [],
      cloudBackups: [],
      syncQueue: [],
      processedIdempotencyKeys: [],
      auditLogs: [],
      settings: {
        gstEnabled: false,
        gstRatePct: 0,
        backupRetentionDays: BUSINESS_CONFIG.backupRetentionDefaultDays,
        backupRetentionMinVersions: BUSINESS_CONFIG.backupRetentionDefaultVersions,
        lastDailyBackupDate: null,
        lastDailyBackupTime: null,
        lastBackupStatus: "NOT YET RUN"
      }
    };
  }

  async initIndexedDB() {
    if (typeof indexedDB === 'undefined') {
      return { supported: false, persistent: false };
    }
    let persistent = false;
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      try {
        persistent = await navigator.storage.persist();
      } catch (_) {
        persistent = false;
      }
    }
    this.state.persistentStorageGranted = persistent;

    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, this.dbVersion);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("master_state")) {
          db.createObjectStore("master_state", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("local_backup_vault")) {
          db.createObjectStore("local_backup_vault", { keyPath: "backup_id" });
        }
      };
      req.onsuccess = (event) => {
        this.idb = event.target.result;
        resolve({ supported: true, persistent });
      };
      req.onerror = () => reject(req.error);
    });
  }

  async saveToIndexedDB() {
    if (!this.idb) return false;
    return new Promise((resolve, reject) => {
      const tx = this.idb.transaction(["master_state"], "readwrite");
      const store = tx.objectStore("master_state");
      store.put({ id: "SINGLETON_STATE", saved_at: new Date().toISOString(), data: this.state });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadFromIndexedDB() {
    if (!this.idb) return null;
    return new Promise((resolve, reject) => {
      const tx = this.idb.transaction(["master_state"], "readonly");
      const store = tx.objectStore("master_state");
      const req = store.get("SINGLETON_STATE");
      req.onsuccess = () => {
        if (req.result && req.result.data) {
          this.state = req.result.data;
          resolve(this.state);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  nextInvoiceNumber() {
    this.state.lastInvoiceSeq += 1;
    return `VT-${String(this.state.lastInvoiceSeq).padStart(4, "0")}`;
  }

  nextCustomerCode() {
    this.state.lastCustomerSeq += 1;
    return `VT-C${String(this.state.lastCustomerSeq).padStart(4, "0")}`;
  }

  nextPurchaseNumber() {
    this.state.lastPurchaseSeq += 1;
    return `VT-PO-${String(this.state.lastPurchaseSeq).padStart(4, "0")}`;
  }

  addAuditLog({ deviceId, role, module, action, entityType, entityId, reason = "", details = {} }) {
    this.state.lastAuditSeq += 1;
    const entry = {
      audit_id: `AUD-${String(this.state.lastAuditSeq).padStart(6, "0")}`,
      timestamp: new Date().toISOString(),
      device_id: deviceId || this.state.activeDevice.device_id,
      role: role || (this.state.session ? this.state.session.role_granted : "SYSTEM"),
      module,
      action,
      entity_type: entityType,
      entity_id: entityId,
      reason,
      details
    };
    this.state.auditLogs.push(entry);
    return entry;
  }

  formatDateDDMMYYYY(isoOrDate) {
    if (!isoOrDate) return "-";
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return String(isoOrDate);
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: BUSINESS_CONFIG.timeZone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).formatToParts(d);
    const day = parts.find(p => p.type === "day")?.value || "01";
    const month = parts.find(p => p.type === "month")?.value || "01";
    const year = parts.find(p => p.type === "year")?.value || "2026";
    return `${day}-${month}-${year}`;
  }

  formatINR(amount) {
    const num = Number(amount || 0);
    return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  getIndianFinancialYearLabel(dateInput = new Date()) {
    const d = new Date(dateInput);
    const month = d.getMonth() + 1; // 1..12
    const year = d.getFullYear();
    const startYear = month >= 4 ? year : year - 1;
    const endYear = startYear + 1;
    return `FY ${startYear}-${String(endYear).slice(-2)} (01-04-${startYear} to 31-03-${endYear})`;
  }
}
