import { SalonDatabase } from '../src/js/db.js';
import { SecurityService } from '../src/js/security.js';
import { AccountingEngine } from '../src/js/accounting.js';
import { MembershipEngine } from '../src/js/membership.js';
import { BillingEngine } from '../src/js/billing.js';
import { SyncAndBackupManager } from '../src/js/sync_backup.js';
import { ReportsAndRemindersEngine } from '../src/js/reports.js';

function assertEq(actual, expected, msg) {
  if (Math.abs(Number(actual) - Number(expected)) > 0.001 && actual !== expected) {
    throw new Error(`FAIL [${msg}]: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertTrue(cond, msg) {
  if (!cond) throw new Error(`FAIL [${msg}]`);
}

function createFreshStack() {
  const db = new SalonDatabase();
  const security = new SecurityService();
  const accounting = new AccountingEngine(db);
  const membership = new MembershipEngine(db, accounting);
  const billing = new BillingEngine(db, membership, accounting);
  const backupManager = new SyncAndBackupManager(db, security);
  const reports = new ReportsAndRemindersEngine(db, accounting);
  return { db, security, accounting, membership, billing, backupManager, reports };
}

const results = [];
function runTest(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
  } catch (err) {
    results.push({ name, status: "FAIL", error: err.message });
  }
}

// 1. Sequential invoice numbering & duplicate prevention
runTest("Sequential invoice numbering VT-0001.. and duplicate prevention", () => {
  const { db, billing } = createFreshStack();
  const c1 = { customer_id: "C1", customer_code: "VT-C0001", full_name: "Ananya Sharma", mobile_number: "9811100001", registration_date: "2026-04-01" };
  db.state.customers.push(c1);
  const r1 = billing.postInvoice({
    idempotencyKey: "KEY-INV-1",
    customerId: "C1",
    linesInput: [{ item_code: "VT-S001", quantity: 1 }],
    paymentMethod: "CASH"
  });
  assertEq(r1.invoice.invoice_number, "VT-0001", "First invoice number");
  assertEq(r1.deduplicated, false, "First post not duplicate");

  const r1Dup = billing.postInvoice({
    idempotencyKey: "KEY-INV-1",
    customerId: "C1",
    linesInput: [{ item_code: "VT-S001", quantity: 1 }],
    paymentMethod: "CASH"
  });
  assertEq(r1Dup.deduplicated, true, "Duplicate key prevented");
  assertEq(db.state.invoices.length, 1, "Only 1 invoice created");
});

// 2. GOLD threshold example: Threshold 5000, prior spend 4000, new service bill 2000 -> customer pays 1000, wallet deducted 1000
runTest("GOLD threshold crossing & progressive per-service discounts (10%, 15%, 20%... max 50%)", () => {
  const { db, membership, billing } = createFreshStack();
  const c2 = { customer_id: "C2", customer_code: "VT-C0002", full_name: "Pooja Yadav", mobile_number: "9811100002", registration_date: "2026-04-01" };
  db.state.customers.push(c2);
  const goldMem = membership.createMembership({ customerId: "C2", tier: "GOLD", depositAmountInr: 3000, paymentMethod: "CASH" });
  assertEq(goldMem.wallet_balance_inr, 3000, "GOLD initial wallet");
  assertEq(goldMem.threshold_target_inr, 5000, "GOLD threshold");

  // Simulate prior eligible spend of 4000
  goldMem.threshold_progress_inr = 4000;

  // Add a ₹2,000 service item for threshold test (0 prior uses => 10% discount => ₹1,800 net)
  db.state.catalogueItems.push({
    item_id: "ITEM-T2000", item_code: "VT-S900", item_type: "SERVICE", name: "Threshold Test Service",
    category: "Facial", rate_inr: 2000, default_discount_pct: 0, active: true
  });
  const res = billing.postInvoice({
    idempotencyKey: "KEY-GOLD-THRESH-1",
    customerId: "C2",
    linesInput: [{ item_code: "VT-S900", quantity: 1 }],
    paymentMethod: "CASH"
  });
  // Net after 10% GOLD first-use discount = 1800; remaining threshold = 1000 -> customer pays 1000, wallet deducted 800
  assertEq(res.invoice.threshold_added_inr, 1000, "Threshold completed by ₹1,000");
  assertEq(res.invoice.amount_paid_inr, 1000, "Customer pays ₹1,000 to complete threshold");
  assertEq(res.invoice.wallet_deduction_inr, 800, "Remaining ₹800 deducted from GOLD wallet");
  assertEq(goldMem.wallet_balance_inr, 2200, "GOLD wallet balance after deduction");

  // Check progressive discount counter on VT-S900: 1st use was 10%, 2nd use must be 15%
  const nextPct = membership.getGoldProgressiveDiscountPct(goldMem, "VT-S900");
  assertEq(nextPct, 15, "Second use of VT-S900 has 15% discount");
  // Separate service VT-S001 still has 10% on its 1st use
  assertEq(membership.getGoldProgressiveDiscountPct(goldMem, "VT-S001"), 10, "Separate service starts at 10%");
});

// 3. PLATINUM & DIAMOND initial wallet and renewal opening threshold progress + carry-forward + automatic split
runTest("PLATINUM & DIAMOND initial wallets, renewal opening threshold progress & automatic split", () => {
  const { db, membership, billing } = createFreshStack();
  const c3 = { customer_id: "C3", customer_code: "VT-C0003", full_name: "Neha Rao", mobile_number: "9811100003", registration_date: "2026-04-01" };
  db.state.customers.push(c3);

  const plat = membership.createMembership({ customerId: "C3", tier: "PLATINUM", depositAmountInr: 5000, paymentMethod: "UPI" });
  assertEq(plat.wallet_balance_inr, 14000, "PLATINUM initial wallet is ₹14,000 (not 14000+5000)");
  assertEq(plat.promotional_credit_inr, 9000, "PLATINUM promotional credit is ₹9,000");

  // Renew PLATINUM with ₹7,000 payment -> new wallet ₹14,000, opening threshold progress ₹7,000, remaining threshold ₹3,000
  const renewedPlat = membership.renewMembership({ membershipId: plat.membership_id, renewalPaymentInr: 7000, paymentMethod: "UPI" });
  assertEq(renewedPlat.wallet_balance_inr, 14000, "Renewed PLATINUM wallet is ₹14,000");
  assertEq(renewedPlat.threshold_progress_inr, 7000, "Opening threshold progress ₹7,000");
  assertEq(renewedPlat.threshold_target_inr - renewedPlat.threshold_progress_inr, 3000, "Remaining threshold ₹3,000");

  // Test automatic split: old carried-forward wallet ₹1,000 on an eligible service bill of ₹3,000
  renewedPlat.carry_forward_wallet_inr = 1000;
  renewedPlat.threshold_progress_inr = 10000; // Already past threshold
  db.state.catalogueItems.push({
    item_id: "ITEM-S3000", item_code: "VT-S901", item_type: "SERVICE", name: "Bridal Package",
    category: "Facial", rate_inr: 3000, default_discount_pct: 0, active: true
  });
  const splitInv = billing.postInvoice({
    idempotencyKey: "KEY-SPLIT-1",
    customerId: "C3",
    linesInput: [{ item_code: "VT-S901", quantity: 1 }],
    paymentMethod: "CASH"
  });
  assertEq(splitInv.invoice.old_wallet_deduction_inr, 1000, "₹1,000 from old carried-forward wallet");
  assertEq(splitInv.invoice.wallet_deduction_inr, 2000, "₹2,000 from new wallet");
  assertEq(splitInv.invoice.amount_paid_inr, 0, "₹0 out-of-pocket when wallet covers post-threshold service");
});

// 4. Product payment restriction, stock reduction, and mixed service/product invoice
runTest("Mixed service/product invoice, product out-of-pocket rule & stock reduction", () => {
  const { db, billing } = createFreshStack();
  const c4 = { customer_id: "C4", customer_code: "VT-C0004", full_name: "Kavita Singh", mobile_number: "9811100004", registration_date: "2026-04-01" };
  db.state.customers.push(c4);
  const serumBefore = db.state.catalogueItems.find(i => i.item_code === "VT-P001").stock_qty;

  const inv = billing.postInvoice({
    idempotencyKey: "KEY-MIXED-1",
    customerId: "C4",
    linesInput: [
      { item_code: "VT-S001", quantity: 1 },
      { item_code: "VT-P001", quantity: 2 }
    ],
    paymentMethod: "UPI"
  });
  const serumAfter = db.state.catalogueItems.find(i => i.item_code === "VT-P001").stock_qty;
  assertEq(serumBefore - serumAfter, 2, "Product stock reduced by 2 units");
  assertEq(inv.invoice.subtotal_service_inr, 600, "Service subtotal tracked separately");
  assertTrue(inv.invoice.subtotal_product_inr > 0, "Product subtotal tracked separately");
});

// 5. Balanced double-entry accounting & invoice cancellation reversal without quota restoration
runTest("Balanced double-entry journal & invoice cancellation reversal without quota restoration", () => {
  const { db, accounting, membership, billing } = createFreshStack();
  const c5 = { customer_id: "C5", customer_code: "VT-C0005", full_name: "Ritu Verma", mobile_number: "9811100005", registration_date: "2026-04-01" };
  db.state.customers.push(c5);
  const mem = membership.createMembership({ customerId: "C5", tier: "GOLD", depositAmountInr: 3000, paymentMethod: "CASH" });
  const initialHaircutQuota = mem.quotas_remaining_json["Haircut"];

  const posted = billing.postInvoice({
    idempotencyKey: "KEY-QUOTA-1",
    customerId: "C5",
    linesInput: [{ item_code: "VT-S001", quantity: 1 }],
    useFreeQuotaItems: [{ item_code: "VT-S001", qty: 1 }],
    paymentMethod: "CASH"
  });
  assertEq(mem.quotas_remaining_json["Haircut"], initialHaircutQuota - 1, "Quota consumed on posting");

  billing.cancelInvoice({
    invoiceNumber: posted.invoice.invoice_number,
    reason: "Client requested cancellation",
    confirmed: true
  });
  assertEq(mem.quotas_remaining_json["Haircut"], initialHaircutQuota - 1, "Consumed quota NOT restored after cancellation");

  // Verify every journal entry balances (total debits == total credits)
  for (const j of db.state.journalEntries) {
    const dr = j.lines.reduce((s, l) => s + l.debit_inr, 0);
    const cr = j.lines.reduce((s, l) => s + l.credit_inr, 0);
    assertEq(dr, cr, `Journal ${j.journal_id} balanced`);
  }
});

// 6. Encrypted backup, integrity verification, sandbox restore & secondary view-only enforcement
runTest("Encrypted backup integrity, sandbox restore & primary vs secondary device permissions", () => {
  const { db, security, backupManager } = createFreshStack();
  const bkp = backupManager.createEncryptedBackup({ triggerReason: "TEST_RUN", passphrase: "SECRET-TEST-KEY" });
  assertTrue(bkp.localBackup.verified === 1, "Local backup verified");
  assertTrue(bkp.cloudBackup.verified === 1, "Cloud backup verified");

  const sandbox = backupManager.restoreIntoSandboxDataset(bkp.localBackup.backup_id, "SECRET-TEST-KEY");
  assertEq(sandbox.liveDatabaseUntouched, true, "Live DB untouched during sandbox restore test");

  const secondaryDevice = db.state.devices.find(d => d.device_role === "SECONDARY_VIEWER");
  const authCheck = security.authorizeMutation({
    device: secondaryDevice,
    session: { session_id: "S1", revoked: 0, expires_at: new Date(Date.now() + 3600000).toISOString() },
    action: "POST_INVOICE"
  });
  assertEq(authCheck.authorized, false, "Secondary device blocked from financial mutations");
  assertEq(authCheck.code, "SECONDARY_VIEW_ONLY", "Secondary view-only rejection code");
});

const failed = results.filter(r => r.status === "FAIL");
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
if (failed.length > 0) process.exit(1);
