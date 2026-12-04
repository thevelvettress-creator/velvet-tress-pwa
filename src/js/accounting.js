export class AccountingEngine {
  constructor(db) {
    this.db = db;
  }

  // Every journal entry must have total debits == total credits
  postJournalEntry({ entryDate, referenceType, referenceId, description, paymentMethod = null, isReversal = false, lines, deviceId }) {
    let totalDebit = 0;
    let totalCredit = 0;
    const normalizedLines = lines.map(l => {
      const debit = Number(l.debit || 0);
      const credit = Number(l.credit || 0);
      totalDebit += debit;
      totalCredit += credit;
      return {
        account_code: l.account_code,
        account_name: l.account_name,
        debit_inr: Number(debit.toFixed(2)),
        credit_inr: Number(credit.toFixed(2))
      };
    });

    const diff = Math.abs(Number(totalDebit.toFixed(2)) - Number(totalCredit.toFixed(2)));
    if (diff > 0.001) {
      throw new Error(`Unbalanced journal entry rejected: Debits (${totalDebit}) != Credits (${totalCredit}) for ${referenceId}`);
    }

    const journal = {
      journal_id: `JRN-${this.db.state.journalEntries.length + 1}-${Date.now()}`,
      entry_date: entryDate || new Date().toISOString().slice(0, 10),
      reference_type: referenceType,
      reference_id: referenceId,
      description,
      payment_method: paymentMethod,
      is_reversal: isReversal ? 1 : 0,
      created_by_device: deviceId || this.db.state.activeDevice.device_id,
      created_at: new Date().toISOString(),
      lines: normalizedLines
    };
    this.db.state.journalEntries.push(journal);
    this._updateCashRegisterOnJournal(journal);
    return journal;
  }

  _updateCashRegisterOnJournal(journal) {
    const openSession = this.db.state.cashRegisterSessions.find(s => s.status === "OPEN");
    if (!openSession) return;
    for (const line of journal.lines) {
      if (line.account_code === "1010_CASH") {
        openSession.expected_closing_cash_inr = Number(
          (openSession.expected_closing_cash_inr + line.debit_inr - line.credit_inr).toFixed(2)
        );
      }
      if (line.account_code === "1020_BANK") {
        openSession.bank_reconciled_inr = Number(
          (openSession.bank_reconciled_inr + line.debit_inr - line.credit_inr).toFixed(2)
        );
      }
      if (line.account_code === "1030_UPI") {
        openSession.upi_reconciled_inr = Number(
          (openSession.upi_reconciled_inr + line.debit_inr - line.credit_inr).toFixed(2)
        );
      }
    }
  }

  // Record membership creation or renewal with exact separation of actual cash/bank/UPI vs promotional credit
  recordMembershipReceipt({ membership, actualPaymentInr, promotionalCreditInr = 0, paymentMethod = "CASH", isRenewal = false, deviceId }) {
    const lines = [];
    const cashAcc = paymentMethod === "UPI"
      ? { code: "1030_UPI", name: "UPI Receipts Clearing" }
      : paymentMethod === "BANK"
        ? { code: "1020_BANK", name: "Bank Account" }
        : { code: "1010_CASH", name: "Cash in Hand" };

    // Actual receipt received from customer
    lines.push({
      account_code: cashAcc.code,
      account_name: cashAcc.name,
      debit: actualPaymentInr,
      credit: 0
    });

    if (isRenewal) {
      // Renewal payment is an actual receipt and opening threshold progress; NOT service sale or wallet credit
      lines.push({
        account_code: "2120_MEMBERSHIP_RENEWAL_DEPOSITS",
        account_name: "Membership Renewal Deposits & Threshold Liability",
        debit: 0,
        credit: actualPaymentInr
      });
    } else {
      // Initial membership deposit establishes customer wallet liability
      lines.push({
        account_code: "2110_CUSTOMER_WALLET_LIABILITY",
        account_name: "Customer Membership Wallet Liability",
        debit: 0,
        credit: actualPaymentInr
      });
    }

    // Promotional wallet credit is NOT cash income; recorded under Promotional Credit Reserve / Liability
    if (promotionalCreditInr > 0) {
      lines.push({
        account_code: "5210_PROMOTIONAL_WALLET_GRANT",
        account_name: "Promotional Wallet Credit Grant (Non-Cash)",
        debit: promotionalCreditInr,
        credit: 0
      });
      lines.push({
        account_code: "2115_PROMOTIONAL_WALLET_LIABILITY",
        account_name: "Customer Promotional Wallet Liability",
        debit: 0,
        credit: promotionalCreditInr
      });
    }

    return this.postJournalEntry({
      referenceType: isRenewal ? "MEMBERSHIP_RENEWAL" : "MEMBERSHIP_CREATION",
      referenceId: membership.membership_id,
      description: `${isRenewal ? "Renewal" : "New"} ${membership.tier} Membership (${membership.membership_number}) — Actual Paid: ₹${actualPaymentInr}, Promo Credit: ₹${promotionalCreditInr}`,
      paymentMethod,
      lines,
      deviceId
    });
  }

  // Record invoice posting (separates Service Sales, Product Sales, Wallet Deductions, Credit Deductions, Cash/Bank/UPI, Receivables)
  recordInvoicePosting({ invoice, deviceId }) {
    const lines = [];
    let totalDebit = 0;
    let totalCredit = 0;

    const addDebit = (code, name, amt) => {
      const v = Number(amt || 0);
      if (v > 0) {
        lines.push({ account_code: code, account_name: name, debit: v, credit: 0 });
        totalDebit = Number((totalDebit + v).toFixed(2));
      }
    };
    const addCredit = (code, name, amt) => {
      const v = Number(amt || 0);
      if (v > 0) {
        lines.push({ account_code: code, account_name: name, debit: 0, credit: v });
        totalCredit = Number((totalCredit + v).toFixed(2));
      }
    };

    // Credits: net service sales & net product sales
    const serviceLines = invoice.lines.filter(l => l.item_type === "SERVICE");
    const productLines = invoice.lines.filter(l => l.item_type === "PRODUCT");
    const netServiceSales = serviceLines.reduce((s, l) => s + Number(l.line_total_inr || 0), 0);
    const netProductSales = productLines.reduce((s, l) => s + Number(l.line_total_inr || 0), 0);

    addCredit("4010_SERVICE_SALES", "Service Sales Revenue", netServiceSales);
    addCredit("4020_PRODUCT_SALES", "Product Sales Revenue", netProductSales);

    // Debits: amount paid out-of-pocket by customer
    if (invoice.amount_paid_inr > 0) {
      if (invoice.payment_method === "UPI") {
        addDebit("1030_UPI", "UPI Receipts Clearing", invoice.amount_paid_inr);
      } else if (invoice.payment_method === "BANK") {
        addDebit("1020_BANK", "Bank Account", invoice.amount_paid_inr);
      } else {
        addDebit("1010_CASH", "Cash in Hand", invoice.amount_paid_inr);
      }
    }

    // Wallet deductions (not new cash income; reduces customer wallet liability)
    const totalWalletUsed = Number(invoice.old_wallet_deduction_inr || 0) + Number(invoice.wallet_deduction_inr || 0);
    if (totalWalletUsed > 0) {
      addDebit("2110_CUSTOMER_WALLET_LIABILITY", "Customer Membership Wallet Liability", totalWalletUsed);
    }

    // Customer credit deduction
    if (invoice.customer_credit_deduction_inr > 0) {
      addDebit("2130_CUSTOMER_CREDIT_LIABILITY", "Customer Credit Liability", invoice.customer_credit_deduction_inr);
    }

    // Outstanding receivable
    if (invoice.outstanding_inr > 0) {
      addDebit("1200_ACCOUNTS_RECEIVABLE", "Customer Accounts Receivable", invoice.outstanding_inr);
    }

    // Balance rounding adjustment if discount/wallet caused minor difference between debits and credits
    const diff = Number((totalDebit - totalCredit).toFixed(2));
    if (Math.abs(diff) > 0.001) {
      if (diff > 0) {
        addCredit("4090_OTHER_ADJUSTMENTS", "Billing & Rounding Adjustment", diff);
      } else {
        addDebit("5190_DISCOUNT_ALLOWED", "Promotional / Billing Adjustment", Math.abs(diff));
      }
    }

    return this.postJournalEntry({
      entryDate: invoice.service_date,
      referenceType: "INVOICE",
      referenceId: invoice.invoice_number,
      description: `Invoice ${invoice.invoice_number} for ${invoice.customer_name} (${invoice.membership_status_display})`,
      paymentMethod: invoice.payment_method,
      lines,
      deviceId
    });
  }

  // Create balanced reversal journal entry without erasing original history
  createReversalEntry({ originalJournal, reason, deviceId }) {
    const reversedLines = originalJournal.lines.map(l => ({
      account_code: l.account_code,
      account_name: l.account_name,
      debit: l.credit_inr,
      credit: l.debit_inr
    }));
    return this.postJournalEntry({
      referenceType: "REVERSAL",
      referenceId: originalJournal.reference_id,
      description: `REVERSAL of ${originalJournal.reference_id}: ${reason}`,
      paymentMethod: originalJournal.payment_method,
      isReversal: true,
      lines: reversedLines,
      deviceId
    });
  }

  getLedgerSummary() {
    const balances = {};
    for (const j of this.db.state.journalEntries) {
      for (const l of j.lines) {
        if (!balances[l.account_code]) {
          balances[l.account_code] = {
            account_code: l.account_code,
            account_name: l.account_name,
            debit_total: 0,
            credit_total: 0,
            net_balance: 0
          };
        }
        balances[l.account_code].debit_total = Number((balances[l.account_code].debit_total + l.debit_inr).toFixed(2));
        balances[l.account_code].credit_total = Number((balances[l.account_code].credit_total + l.credit_inr).toFixed(2));
        balances[l.account_code].net_balance = Number(
          (balances[l.account_code].debit_total - balances[l.account_code].credit_total).toFixed(2)
        );
      }
    }
    return balances;
  }
}
