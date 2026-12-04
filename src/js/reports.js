import { BUSINESS_CONFIG } from './config.js';

export class ReportsAndRemindersEngine {
  constructor(db, accounting) {
    this.db = db;
    this.accounting = accounting;
  }

  refreshExpiryReminders(asOfDateIso = null) {
    const refTime = asOfDateIso ? Date.parse(asOfDateIso) : Date.now();
    const msPerDay = 24 * 60 * 60 * 1000;
    const newlyCreated = [];

    for (const mem of this.db.state.memberships) {
      if (mem.status !== "ACTIVE") continue;
      const daysLeft = Math.ceil((Date.parse(mem.expiry_date) - refTime) / msPerDay);
      if (daysLeft <= BUSINESS_CONFIG.reminderWindowDays && daysLeft >= 0) {
        const exists = this.db.state.expiryReminders.find(
          r => r.membership_id === mem.membership_id && r.status !== "EXPIRED"
        );
        if (!exists) {
          const cust = this.db.state.customers.find(c => c.customer_id === mem.customer_id);
          const rem = {
            reminder_id: `REM-${this.db.state.expiryReminders.length + 1}`,
            membership_id: mem.membership_id,
            membership_number: mem.membership_number,
            customer_id: mem.customer_id,
            customer_name: cust ? cust.full_name : mem.customer_id,
            tier: mem.tier,
            expiry_date: mem.expiry_date,
            days_remaining: daysLeft,
            status: "PENDING",
            handled_at: null,
            created_at: new Date().toISOString()
          };
          this.db.state.expiryReminders.push(rem);
          newlyCreated.push(rem);
        } else {
          exists.days_remaining = daysLeft;
        }
      }
    }
    return newlyCreated;
  }

  markReminderHandled(reminderId, deviceId) {
    const rem = this.db.state.expiryReminders.find(r => r.reminder_id === reminderId);
    if (!rem) throw new Error("Reminder not found.");
    rem.status = "HANDLED";
    rem.handled_at = new Date().toISOString();
    this.db.addAuditLog({
      deviceId,
      module: "Membership Expiry Reminders",
      action: "MARK_REMINDER_HANDLED",
      entityType: "REMINDER",
      entityId: reminderId
    });
    return rem;
  }

  generateFinancialSummary(period = "DAILY") {
    const validInvoices = this.db.state.invoices.filter(i => i.status !== "CANCELLED");
    const serviceSales = validInvoices.reduce((s, i) => s + Number(i.subtotal_service_inr || 0), 0);
    const productSales = validInvoices.reduce((s, i) => s + Number(i.subtotal_product_inr || 0), 0);
    const totalIncome = Number((serviceSales + productSales).toFixed(2));
    const totalExpenses = this.db.state.expenses.reduce((s, e) => s + Number(e.amount_inr || 0), 0);

    const cashReceipts = validInvoices
      .filter(i => i.payment_method === "CASH")
      .reduce((s, i) => s + Number(i.amount_paid_inr || 0), 0);
    const bankReceipts = validInvoices
      .filter(i => i.payment_method === "BANK")
      .reduce((s, i) => s + Number(i.amount_paid_inr || 0), 0);
    const upiReceipts = validInvoices
      .filter(i => i.payment_method === "UPI")
      .reduce((s, i) => s + Number(i.amount_paid_inr || 0), 0);

    const membershipSales = this.db.state.memberships
      .filter(m => m.period_number === 1)
      .reduce((s, m) => s + Number(m.initial_deposit_inr || 0), 0);
    const membershipRenewals = this.db.state.memberships
      .filter(m => m.period_number > 1)
      .reduce((s, m) => s + Number(m.renewal_payment_inr || 0), 0);

    const activeWalletBalances = this.db.state.memberships
      .filter(m => m.status === "ACTIVE")
      .reduce((s, m) => s + Number(m.carry_forward_wallet_inr || 0) + Number(m.wallet_balance_inr || 0), 0);

    const customerCreditLiability = this.db.state.customerCredits
      .filter(c => c.status === "ACTIVE")
      .reduce((s, c) => s + Number(c.remaining_amount_inr || 0), 0);

    const outstandingInvoicesTotal = this.db.state.outstandingAllocations
      .reduce((s, o) => s + Number(o.outstanding_amount_inr || 0), 0);

    const stockValuation = this.db.state.catalogueItems
      .filter(i => i.item_type === "PRODUCT")
      .reduce((s, p) => s + Number(p.stock_qty || 0) * Number(p.purchase_cost_inr || 0), 0);

    const highValueCustomers = this.db.state.customers
      .filter(c => Number(c.fy_spend_inr || 0) > BUSINESS_CONFIG.highValueCustomerThresholdInr);

    return {
      period,
      financialYear: this.db.getIndianFinancialYearLabel(),
      totalIncomeInr: totalIncome,
      totalExpensesInr: totalExpenses,
      netProfitLossInr: Number((totalIncome - totalExpenses).toFixed(2)),
      serviceSalesInr: serviceSales,
      productSalesInr: productSales,
      cashReceiptsInr: cashReceipts,
      bankReceiptsInr: bankReceipts,
      upiReceiptsInr: upiReceipts,
      membershipSalesInr: membershipSales,
      membershipRenewalsInr: membershipRenewals,
      activeWalletBalancesInr: activeWalletBalances,
      customerCreditLiabilityInr: customerCreditLiability,
      outstandingInvoicesTotalInr: outstandingInvoicesTotal,
      stockValuationInr: stockValuation,
      highValueCustomerCount: highValueCustomers.length,
      highValueCustomers
    };
  }
}
