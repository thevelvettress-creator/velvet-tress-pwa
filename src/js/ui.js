import { BUSINESS_CONFIG, SYNC_OPTIONS_COMPARISON } from './config.js';

export const ALL_MODULES = [
  "Dashboard",
  "Invoice and Billing",
  "Customer Database",
  "Service Catalogue",
  "Product Catalogue",
  "Membership Management",
  "Customer Wallet",
  "Customer Credit",
  "Outstanding Payments",
  "Income and Expenditure",
  "Accounting and Ledger",
  "Stock Management",
  "Purchase Management",
  "Supplier Management",
  "Reports and Analytics",
  "Membership Expiry Reminders",
  "Backup and Restore",
  "Device Management",
  "Security and Settings",
  "Audit History"
];

export function renderAppShell({ db, billing, reports, activeModule, onSelectModule, onAction }) {
  const navEl = document.getElementById("nav-list");
  const topEl = document.getElementById("top-bar");
  const viewEl = document.getElementById("module-view");
  if (!navEl || !topEl || !viewEl) return;

  navEl.innerHTML = ALL_MODULES.map((mod, idx) => `
    <button class="nav-btn ${mod === activeModule ? 'active' : ''}" data-nav="${mod}">
      ${idx + 1}. ${mod}
    </button>
  `).join("");

  navEl.querySelectorAll("[data-nav]").forEach(btn => {
    btn.addEventListener("click", () => onSelectModule(btn.getAttribute("data-nav")));
  });

  const dev = db.state.activeDevice;
  const isViewOnly = dev.device_role !== "PRIMARY_TABLET";
  topEl.innerHTML = `
    <div>
      <strong>${BUSINESS_CONFIG.businessName}</strong> — Proprietor: ${BUSINESS_CONFIG.proprietor} | Ph: ${BUSINESS_CONFIG.contact}<br/>
      <small>Date Format: ${BUSINESS_CONFIG.dateFormat} (${BUSINESS_CONFIG.timeZone}) | ${db.getIndianFinancialYearLabel()}</small>
    </div>
    <div>
      <span class="badge badge-gold">${dev.device_name} (${dev.device_role})</span>
      ${isViewOnly ? '<span class="badge badge-warn">VIEW-ONLY MODE — DATA MAY BE STALE IF OFFLINE</span>' : '<span class="badge badge-gold">OFFLINE-READY LOCAL DB</span>'}
    </div>
  `;

  const summary = reports.generateFinancialSummary("DAILY");
  const lowStockItems = db.state.catalogueItems.filter(i => i.item_type === "PRODUCT" && i.stock_qty <= i.min_stock_qty);
  const pendingReminders = db.state.expiryReminders.filter(r => r.status === "PENDING");

  if (activeModule === "Dashboard") {
    viewEl.innerHTML = `
      <div class="grid-cards">
        <div class="card"><div class="card-title">Today's Sales</div><div class="card-value">${db.formatINR(summary.totalIncomeInr)}</div></div>
        <div class="card"><div class="card-title">Today's Expenses</div><div class="card-value">${db.formatINR(summary.totalExpensesInr)}</div></div>
        <div class="card"><div class="card-title">Cash / Bank / UPI</div><div class="card-value">${db.formatINR(summary.cashReceiptsInr)} / ${db.formatINR(summary.bankReceiptsInr)} / ${db.formatINR(summary.upiReceiptsInr)}</div></div>
        <div class="card"><div class="card-title">Customers</div><div class="card-value">${db.state.customers.length}</div></div>
        <div class="card"><div class="card-title">Active Memberships</div><div class="card-value">${db.state.memberships.filter(m => m.status === 'ACTIVE').length}</div></div>
        <div class="card"><div class="card-title">Expiry Reminders (30d)</div><div class="card-value">${pendingReminders.length}</div></div>
        <div class="card"><div class="card-title">Outstanding Balances</div><div class="card-value">${db.formatINR(summary.outstandingInvoicesTotalInr)}</div></div>
        <div class="card"><div class="card-title">Low Stock Alerts</div><div class="card-value">${lowStockItems.length}</div></div>
      </div>
      <div class="card">
        <h3>Backup &amp; Synchronisation Status</h3>
        <p>Backup Status: <strong>${db.state.settings.lastBackupStatus}</strong> | Local Backups: ${db.state.localBackups.length} | Google Drive Encrypted Backups: ${db.state.cloudBackups.length}</p>
        <p>Persistent Browser Storage: <strong>${db.state.persistentStorageGranted ? 'GRANTED' : 'STANDARD BROWSER STORAGE (Risk of loss on device failure or clearing browser data)'}</strong></p>
        <div style="margin-top:12px;">
          <button class="btn-primary" id="btn-quick-backup">Create Encrypted Backup Now</button>
        </div>
      </div>
    `;
    document.getElementById("btn-quick-backup")?.addEventListener("click", () => onAction("TRIGGER_BACKUP"));
    return;
  }

  if (activeModule === "Service Catalogue" || activeModule === "Product Catalogue") {
    const typeFilter = activeModule === "Service Catalogue" ? "SERVICE" : "PRODUCT";
    const items = db.state.catalogueItems.filter(i => i.item_type === typeFilter);
    viewEl.innerHTML = `
      <div class="card">
        <h2>${activeModule} (All Item Codes Start with VT-)</h2>
        <table>
          <thead>
            <tr><th>Code</th><th>Name</th><th>Category</th><th>Rate (₹)</th><th>Default Disc %</th>${typeFilter === 'PRODUCT' ? '<th>Stock Qty</th><th>Min Stock</th>' : ''}<th>Status</th></tr>
          </thead>
          <tbody>
            ${items.map(it => `
              <tr>
                <td>${it.item_code}</td>
                <td>${it.name}</td>
                <td>${it.category}</td>
                <td>${db.formatINR(it.rate_inr)}</td>
                <td>${it.default_discount_pct}%</td>
                ${typeFilter === 'PRODUCT' ? `<td>${it.stock_qty}</td><td>${it.min_stock_qty}</td>` : ''}
                <td>${it.active ? 'ACTIVE' : 'INACTIVE'}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  if (activeModule === "Reports and Analytics") {
    viewEl.innerHTML = `
      <div class="card">
        <h2>Reports &amp; Analytics — ${summary.financialYear}</h2>
        <p>Total Income: <strong>${db.formatINR(summary.totalIncomeInr)}</strong> (Service: ${db.formatINR(summary.serviceSalesInr)}, Product: ${db.formatINR(summary.productSalesInr)})</p>
        <p>Total Expenses: <strong>${db.formatINR(summary.totalExpensesInr)}</strong> | Net P&amp;L: <strong>${db.formatINR(summary.netProfitLossInr)}</strong></p>
        <p>High-Value Customers (&gt; ₹10,000 in FY): <strong>${summary.highValueCustomerCount}</strong></p>
        <h3 style="margin-top:16px;">Synchronisation Architecture Comparison</h3>
        <table>
          <thead><tr><th>Option</th><th>Cost</th><th>Data Ownership</th><th>Setup Requirements</th></tr></thead>
          <tbody>
            ${SYNC_OPTIONS_COMPARISON.map(s => `
              <tr><td>${s.option}</td><td>${s.cost}</td><td>${s.dataOwnership}</td><td>${s.setupRequirements}</td></tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  viewEl.innerHTML = `
    <div class="card">
      <h2>${activeModule}</h2>
      <p>Integrated module active in THE VELVET TRESS v1.0.0 master dataset (${db.state.customers.length} customers, ${db.state.invoices.length} invoices, ${db.state.journalEntries.length} balanced journal entries).</p>
    </div>
  `;
}
