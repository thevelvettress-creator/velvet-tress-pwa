-- THE VELVET TRESS SALON & ACADEMY ERP
-- Master Relational / IndexedDB Logical Schema (v1.0.0)
-- Currency: INR (₹) | Date Format: DD-MM-YYYY | Timezone: Asia/Kolkata | FY: 1 Apr - 31 Mar

CREATE TABLE IF NOT EXISTS meta_schema (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  device_name TEXT NOT NULL,
  device_role TEXT NOT NULL CHECK (device_role IN ('PRIMARY_TABLET', 'SECONDARY_VIEWER')),
  platform TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'REVOKED')),
  registered_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT,
  last_synced_at TEXT
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  role_granted TEXT NOT NULL CHECK (role_granted IN ('OWNER_PRIMARY', 'VIEW_ONLY_SECONDARY')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS customers (
  customer_id TEXT PRIMARY KEY,
  customer_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  address TEXT DEFAULT '',
  registration_date TEXT NOT NULL,
  membership_status TEXT NOT NULL DEFAULT 'NONE' CHECK (membership_status IN ('NONE', 'ACTIVE', 'EXPIRED', 'CLOSED')),
  active_membership_id TEXT,
  total_spend_inr REAL NOT NULL DEFAULT 0,
  total_service_spend_inr REAL NOT NULL DEFAULT 0,
  total_product_spend_inr REAL NOT NULL DEFAULT 0,
  fy_spend_inr REAL NOT NULL DEFAULT 0,
  outstanding_inr REAL NOT NULL DEFAULT 0,
  customer_credit_inr REAL NOT NULL DEFAULT 0,
  wallet_balance_inr REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS catalogue_items (
  item_id TEXT PRIMARY KEY,
  item_code TEXT UNIQUE NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('SERVICE', 'PRODUCT')),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT DEFAULT '',
  rate_inr REAL NOT NULL CHECK (rate_inr >= 0),
  default_discount_pct REAL NOT NULL DEFAULT 0 CHECK (default_discount_pct >= 0 AND default_discount_pct <= 100),
  purchase_cost_inr REAL DEFAULT 0,
  stock_qty REAL DEFAULT 0,
  min_stock_qty REAL DEFAULT 0,
  supplier_id TEXT,
  expiry_date TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quota_config (
  config_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL CHECK (tier IN ('GOLD', 'PLATINUM', 'DIAMOND')),
  service_category TEXT NOT NULL,
  quota_units INTEGER NOT NULL CHECK (quota_units >= 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  membership_id TEXT PRIMARY KEY,
  membership_number TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('GOLD', 'PLATINUM', 'DIAMOND')),
  period_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'EXPIRED', 'CLOSED', 'RENEWED')),
  start_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  initial_deposit_inr REAL NOT NULL,
  renewal_payment_inr REAL NOT NULL DEFAULT 0,
  promotional_credit_inr REAL NOT NULL DEFAULT 0,
  carry_forward_wallet_inr REAL NOT NULL DEFAULT 0,
  wallet_balance_inr REAL NOT NULL DEFAULT 0,
  threshold_target_inr REAL NOT NULL,
  threshold_progress_inr REAL NOT NULL DEFAULT 0,
  service_use_counts_json TEXT NOT NULL DEFAULT '{}',
  quotas_remaining_json TEXT NOT NULL DEFAULT '{}',
  quotas_initial_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS invoices (
  invoice_id TEXT PRIMARY KEY,
  invoice_number TEXT UNIQUE NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('POSTED', 'EDITED', 'CANCELLED')),
  issued_at TEXT NOT NULL,
  service_date TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_mobile TEXT NOT NULL,
  membership_status_display TEXT NOT NULL,
  membership_id TEXT,
  membership_number TEXT,
  membership_tier TEXT,
  lines_json TEXT NOT NULL,
  subtotal_service_inr REAL NOT NULL DEFAULT 0,
  subtotal_product_inr REAL NOT NULL DEFAULT 0,
  discount_total_inr REAL NOT NULL DEFAULT 0,
  tax_total_inr REAL NOT NULL DEFAULT 0,
  grand_total_inr REAL NOT NULL DEFAULT 0,
  old_wallet_deduction_inr REAL NOT NULL DEFAULT 0,
  wallet_deduction_inr REAL NOT NULL DEFAULT 0,
  customer_credit_deduction_inr REAL NOT NULL DEFAULT 0,
  amount_paid_inr REAL NOT NULL DEFAULT 0,
  outstanding_inr REAL NOT NULL DEFAULT 0,
  due_date TEXT,
  payment_method TEXT NOT NULL,
  threshold_added_inr REAL NOT NULL DEFAULT 0,
  device_id TEXT NOT NULL,
  operator_role TEXT NOT NULL,
  reason TEXT,
  parent_invoice_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_credit_entries (
  credit_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  source_invoice_id TEXT NOT NULL,
  source_invoice_number TEXT NOT NULL,
  original_amount_inr REAL NOT NULL,
  remaining_amount_inr REAL NOT NULL,
  issue_date TEXT NOT NULL,
  original_expiry_date TEXT NOT NULL,
  effective_expiry_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'EXHAUSTED', 'EXPIRED')),
  history_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS outstanding_allocations (
  allocation_id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  original_amount_inr REAL NOT NULL,
  paid_amount_inr REAL NOT NULL,
  outstanding_amount_inr REAL NOT NULL,
  due_date TEXT NOT NULL,
  payment_history_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'PARTIAL', 'SETTLED'))
);

CREATE TABLE IF NOT EXISTS journal_entries (
  journal_id TEXT PRIMARY KEY,
  entry_date TEXT NOT NULL,
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  description TEXT NOT NULL,
  payment_method TEXT,
  is_reversal INTEGER NOT NULL DEFAULT 0,
  created_by_device TEXT NOT NULL,
  created_at TEXT NOT NULL,
  lines_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cash_register_sessions (
  session_id TEXT PRIMARY KEY,
  business_date TEXT UNIQUE NOT NULL,
  opening_cash_inr REAL NOT NULL,
  expected_closing_cash_inr REAL NOT NULL,
  physical_cash_count_inr REAL,
  variance_inr REAL DEFAULT 0,
  bank_reconciled_inr REAL DEFAULT 0,
  upi_reconciled_inr REAL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'CLOSED')),
  owner_confirmed_by TEXT,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS expenses (
  expense_id TEXT PRIMARY KEY,
  expense_date TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_inr REAL NOT NULL,
  payment_method TEXT NOT NULL,
  created_by_device TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  supplier_id TEXT PRIMARY KEY,
  supplier_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  contact_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  balance_payable_inr REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchases (
  purchase_id TEXT PRIMARY KEY,
  purchase_number TEXT UNIQUE NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  supplier_id TEXT NOT NULL,
  purchase_date TEXT NOT NULL,
  items_json TEXT NOT NULL,
  subtotal_inr REAL NOT NULL,
  discount_inr REAL NOT NULL DEFAULT 0,
  tax_inr REAL NOT NULL DEFAULT 0,
  total_inr REAL NOT NULL,
  amount_paid_inr REAL NOT NULL,
  outstanding_inr REAL NOT NULL,
  payment_method TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  movement_id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  item_code TEXT NOT NULL,
  item_name TEXT NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('PURCHASE', 'SALE', 'RETURN', 'DAMAGE', 'EXPIRY', 'ADJUSTMENT')),
  qty_delta REAL NOT NULL,
  qty_after REAL NOT NULL,
  unit_cost_inr REAL NOT NULL DEFAULT 0,
  reference_id TEXT,
  reason TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expiry_reminders (
  reminder_id TEXT PRIMARY KEY,
  membership_id TEXT NOT NULL,
  membership_number TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  tier TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  days_remaining INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'HANDLED', 'EXPIRED')),
  handled_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_records (
  backup_id TEXT PRIMARY KEY,
  backup_type TEXT NOT NULL CHECK (backup_type IN ('LOCAL_TABLET', 'GOOGLE_DRIVE')),
  trigger_reason TEXT NOT NULL,
  filename TEXT UNIQUE NOT NULL,
  version_tag TEXT NOT NULL,
  created_at TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256_checksum TEXT NOT NULL,
  encrypted INTEGER NOT NULL DEFAULT 1,
  verified INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED', 'RETRY_QUEUED', 'RESTORED_SANDBOX')),
  summary_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  device_id TEXT NOT NULL,
  role TEXT NOT NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  reason TEXT DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}'
);
