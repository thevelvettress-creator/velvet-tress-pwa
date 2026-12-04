import { BUSINESS_CONFIG } from './config.js';

export class BillingEngine {
  constructor(db, membership, accounting) {
    this.db = db;
    this.membership = membership;
    this.accounting = accounting;
  }

  // Calculate line items and wallet/threshold/credit/cash split
  calculateBillPreview({
    customerId,
    linesInput,
    useFreeQuotaItems = [],
    useWallet = true,
    useCustomerCredit = false,
    creditSelectionMode = "FIFO",
    selectedCreditIds = [],
    manualOwnerDiscountPct = 0,
    serviceDateIso = null
  }) {
    const customer = this.db.state.customers.find(c => c.customer_id === customerId);
    if (!customer) throw new Error("Please select a valid customer.");

    const activeMem = this.db.state.memberships.find(
      m => m.customer_id === customer.customer_id && m.status === "ACTIVE"
    ) || null;

    const serviceDate = serviceDateIso || new Date().toISOString().slice(0, 10);
    const computedLines = [];
    let subtotalService = 0;
    let subtotalProduct = 0;
    let discountTotal = 0;
    let eligibleServiceSpendForThreshold = 0;

    for (const raw of linesInput) {
      const item = this.db.state.catalogueItems.find(
        i => i.item_id === raw.item_id || i.item_code === raw.item_code
      );
      if (!item) throw new Error(`Catalogue item not found: ${raw.item_code || raw.item_id}`);
      if (!item.active) throw new Error(`Catalogue item ${item.item_code} is inactive.`);

      const qty = Number(raw.quantity || 1);
      if (qty <= 0) throw new Error("Quantity must be greater than zero.");

      const rate = Number(item.rate_inr);
      const grossLine = Number((rate * qty).toFixed(2));
      let lineDiscountPct = 0;
      let lineDiscountAmt = 0;
      let quotaRedeemed = 0;

      // Check free-service quota redemption if requested and item is a SERVICE
      const freeQuotaReq = useFreeQuotaItems.find(q => q.item_code === item.item_code);
      if (freeQuotaReq && item.item_type === "SERVICE") {
        const remQuota = Number((activeMem && activeMem.quotas_remaining_json[item.category]) || 0);
        const wantQty = Math.min(qty, Number(freeQuotaReq.qty || 0));
        if (wantQty > remQuota) {
          throw new Error(`Insufficient free-service quota for category "${item.category}". Remaining: ${remQuota}, Requested: ${wantQty}.`);
        }
        quotaRedeemed = wantQty;
        // Free quota units are ₹0 charge; remaining units bill normally
        const paidUnits = qty - quotaRedeemed;
        const paidGross = Number((rate * paidUnits).toFixed(2));
        subtotalService = Number((subtotalService + paidGross).toFixed(2));
        computedLines.push({
          item_id: item.item_id,
          item_code: item.item_code,
          item_type: item.item_type,
          category: item.category,
          name: item.name,
          quantity: qty,
          quota_redeemed_qty: quotaRedeemed,
          paid_qty: paidUnits,
          rate_inr: rate,
          gross_inr: grossLine,
          discount_pct: 0,
          discount_inr: 0,
          line_total_inr: paidGross
        });
        continue;
      }

      if (item.item_type === "SERVICE") {
        if (activeMem && activeMem.tier === "GOLD") {
          // GOLD progressive discount; NO discount stacking with catalogue or manual owner % discount
          lineDiscountPct = this.membership.getGoldProgressiveDiscountPct(activeMem, item.item_code);
          lineDiscountAmt = Number(((grossLine * lineDiscountPct) / 100).toFixed(2));
        } else if (activeMem && (activeMem.tier === "PLATINUM" || activeMem.tier === "DIAMOND")) {
          // PLATINUM / DIAMOND: no automatic GOLD progressive or automatic general % discount
          lineDiscountPct = 0;
          lineDiscountAmt = 0;
        } else {
          // Non-member or expired member: catalogue discount or owner-approved discount (no stacking)
          lineDiscountPct = Number(raw.discount_pct ?? manualOwnerDiscountPct ?? item.default_discount_pct ?? 0);
          lineDiscountAmt = Number(((grossLine * lineDiscountPct) / 100).toFixed(2));
        }
        const netLine = Number((grossLine - lineDiscountAmt).toFixed(2));
        subtotalService = Number((subtotalService + netLine).toFixed(2));
        discountTotal = Number((discountTotal + lineDiscountAmt).toFixed(2));
        eligibleServiceSpendForThreshold = Number((eligibleServiceSpendForThreshold + netLine).toFixed(2));

        computedLines.push({
          item_id: item.item_id,
          item_code: item.item_code,
          item_type: item.item_type,
          category: item.category,
          name: item.name,
          quantity: qty,
          quota_redeemed_qty: 0,
          paid_qty: qty,
          rate_inr: rate,
          gross_inr: grossLine,
          discount_pct: lineDiscountPct,
          discount_inr: lineDiscountAmt,
          line_total_inr: netLine
        });
      } else {
        // PRODUCT line: same discount rules for all tiers; NEVER uses wallet or counts toward threshold/GOLD counter
        if (item.stock_qty < qty) {
          throw new Error(`Insufficient stock for product ${item.item_code} (${item.name}). Available: ${item.stock_qty}, Requested: ${qty}.`);
        }
        lineDiscountPct = Number(raw.discount_pct ?? manualOwnerDiscountPct ?? item.default_discount_pct ?? 0);
        lineDiscountAmt = Number(((grossLine * lineDiscountPct) / 100).toFixed(2));
        const netLine = Number((grossLine - lineDiscountAmt).toFixed(2));
        subtotalProduct = Number((subtotalProduct + netLine).toFixed(2));
        discountTotal = Number((discountTotal + lineDiscountAmt).toFixed(2));

        computedLines.push({
          item_id: item.item_id,
          item_code: item.item_code,
          item_type: item.item_type,
          category: item.category,
          name: item.name,
          quantity: qty,
          quota_redeemed_qty: 0,
          paid_qty: qty,
          rate_inr: rate,
          gross_inr: grossLine,
          discount_pct: lineDiscountPct,
          discount_inr: lineDiscountAmt,
          line_total_inr: netLine
        });
      }
    }

    const taxTotal = this.db.state.settings.gstEnabled
      ? Number((((subtotalService + subtotalProduct) * this.db.state.settings.gstRatePct) / 100).toFixed(2))
      : 0;
    const grandTotal = Number((subtotalService + subtotalProduct + taxTotal).toFixed(2));

    // Calculate service wallet & threshold logic
    let oldWalletDeduction = 0;
    let walletDeduction = 0;
    let serviceOutOfPocketRequired = subtotalService;
    let thresholdAdded = 0;

    if (activeMem && subtotalService > 0 && useWallet) {
      if (activeMem.tier === "GOLD") {
        const remainingThreshold = Math.max(0, Number((activeMem.threshold_target_inr - activeMem.threshold_progress_inr).toFixed(2)));
        if (subtotalService <= remainingThreshold) {
          // Entire eligible service bill is below remaining threshold -> customer pays out of pocket, adds to threshold
          serviceOutOfPocketRequired = subtotalService;
          walletDeduction = 0;
          thresholdAdded = subtotalService;
        } else {
          // Customer pays remainingThreshold to complete threshold; excess is deducted from GOLD wallet
          serviceOutOfPocketRequired = remainingThreshold;
          thresholdAdded = remainingThreshold;
          const excess = Number((subtotalService - remainingThreshold).toFixed(2));
          walletDeduction = Math.min(excess, Number(activeMem.wallet_balance_inr || 0));
          const shortfallAfterWallet = Number((excess - walletDeduction).toFixed(2));
          serviceOutOfPocketRequired = Number((serviceOutOfPocketRequired + shortfallAfterWallet).toFixed(2));
        }
      } else if (activeMem.tier === "PLATINUM" || activeMem.tier === "DIAMOND") {
        let remService = subtotalService;
        // Stage 1: Carry-forward old wallet first (customer pays nothing for this portion; does NOT count toward new threshold)
        if (activeMem.carry_forward_wallet_inr > 0) {
          oldWalletDeduction = Math.min(remService, Number(activeMem.carry_forward_wallet_inr));
          remService = Number((remService - oldWalletDeduction).toFixed(2));
        }
        // Stage 2 & 3: New wallet deduction
        const beforeThreshold = activeMem.threshold_progress_inr < activeMem.threshold_target_inr;
        const newWalletDed = Math.min(remService, Number(activeMem.wallet_balance_inr || 0));
        walletDeduction = newWalletDed;
        if (beforeThreshold && newWalletDed > 0) {
          const roomInThreshold = Math.max(0, Number((activeMem.threshold_target_inr - activeMem.threshold_progress_inr).toFixed(2)));
          thresholdAdded = Math.min(newWalletDed, roomInThreshold);
        }
        const shortfall = Number((remService - newWalletDed).toFixed(2));
        serviceOutOfPocketRequired = beforeThreshold ? remService : shortfall;
      }
    }

    // Products always require out-of-pocket payment (never use membership wallet)
    const totalOutOfPocketBeforeCredit = Number((serviceOutOfPocketRequired + subtotalProduct + taxTotal).toFixed(2));

    // Customer credit calculation (FIFO or manual selection)
    let customerCreditDeduction = 0;
    const activeCredits = this.db.state.customerCredits
      .filter(c => c.customer_id === customer.customer_id && c.status === "ACTIVE" && c.remaining_amount_inr > 0)
      .sort((a, b) => Date.parse(a.issue_date) - Date.parse(b.issue_date));

    if (useCustomerCredit && activeCredits.length > 0 && totalOutOfPocketBeforeCredit > 0) {
      const pool = creditSelectionMode === "MANUAL" && selectedCreditIds.length > 0
        ? activeCredits.filter(c => selectedCreditIds.includes(c.credit_id))
        : activeCredits;
      let remToCover = totalOutOfPocketBeforeCredit;
      for (const cr of pool) {
        if (remToCover <= 0) break;
        const take = Math.min(remToCover, Number(cr.remaining_amount_inr));
        customerCreditDeduction = Number((customerCreditDeduction + take).toFixed(2));
        remToCover = Number((remToCover - take).toFixed(2));
      }
    }

    const netPayableByCustomer = Number(Math.max(0, totalOutOfPocketBeforeCredit - customerCreditDeduction).toFixed(2));

    return {
      customer_id: customer.customer_id,
      customer_name: customer.full_name,
      customer_mobile: customer.mobile_number,
      service_date: serviceDate,
      membership_status_display: activeMem ? `${activeMem.tier} (${activeMem.membership_number})` : "MEMBERSHIP: NO",
      membership: activeMem,
      lines: computedLines,
      subtotal_service_inr: subtotalService,
      subtotal_product_inr: subtotalProduct,
      discount_total_inr: discountTotal,
      tax_total_inr: taxTotal,
      grand_total_inr: grandTotal,
      old_wallet_deduction_inr: oldWalletDeduction,
      wallet_deduction_inr: walletDeduction,
      customer_credit_deduction_inr: customerCreditDeduction,
      net_payable_by_customer_inr: netPayableByCustomer,
      threshold_added_inr: thresholdAdded
    };
  }

  postInvoice({
    idempotencyKey,
    customerId,
    linesInput,
    useFreeQuotaItems = [],
    useWallet = true,
    useCustomerCredit = false,
    creditSelectionMode = "FIFO",
    selectedCreditIds = [],
    amountPaidInr = null,
    paymentMethod = "CASH",
    dueDateIso = null,
    serviceDateIso = null,
    deviceId,
    operatorRole = "OWNER_PRIMARY"
  }) {
    if (!idempotencyKey) {
      throw new Error("Idempotency key is required to prevent duplicate invoice creation.");
    }
    const existingByKey = this.db.state.invoices.find(inv => inv.idempotency_key === idempotencyKey);
    if (existingByKey) {
      return { invoice: existingByKey, deduplicated: true };
    }

    const preview = this.calculateBillPreview({
      customerId,
      linesInput,
      useFreeQuotaItems,
      useWallet,
      useCustomerCredit,
      creditSelectionMode,
      selectedCreditIds,
      serviceDateIso
    });

    const paid = amountPaidInr === null || amountPaidInr === undefined
      ? preview.net_payable_by_customer_inr
      : Number(amountPaidInr);
    if (paid < 0) throw new Error("Amount paid cannot be negative.");

    const outstanding = Number(Math.max(0, preview.net_payable_by_customer_inr - paid).toFixed(2));
    const baseDate = new Date(preview.service_date);
    const defaultDue = new Date(baseDate.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const dueDate = outstanding > 0 ? (dueDateIso || defaultDue) : null;

    const invoiceNumber = this.db.nextInvoiceNumber();
    const activeMem = preview.membership;

    // Apply wallet deductions, threshold progress, GOLD progressive counter, and free-service quotas
    if (activeMem) {
      if (preview.old_wallet_deduction_inr > 0) {
        activeMem.carry_forward_wallet_inr = Number(
          Math.max(0, activeMem.carry_forward_wallet_inr - preview.old_wallet_deduction_inr).toFixed(2)
        );
      }
      if (preview.wallet_deduction_inr > 0) {
        activeMem.wallet_balance_inr = Number(
          Math.max(0, activeMem.wallet_balance_inr - preview.wallet_deduction_inr).toFixed(2)
        );
      }
      if (preview.threshold_added_inr > 0) {
        activeMem.threshold_progress_inr = Number(
          Math.min(activeMem.threshold_target_inr, activeMem.threshold_progress_inr + preview.threshold_added_inr).toFixed(2)
        );
      }

      for (const line of preview.lines) {
        if (line.item_type === "SERVICE" && line.quota_redeemed_qty > 0) {
          const curQ = Number(activeMem.quotas_remaining_json[line.category] || 0);
          activeMem.quotas_remaining_json[line.category] = Math.max(0, curQ - line.quota_redeemed_qty);
        }
        if (line.item_type === "SERVICE" && activeMem.tier === "GOLD" && line.paid_qty > 0 && line.quota_redeemed_qty === 0) {
          const curCount = Number(activeMem.service_use_counts_json[line.item_code] || 0);
          activeMem.service_use_counts_json[line.item_code] = curCount + line.paid_qty;
        }
      }
    }

    // Apply customer credit deductions and reset effective expiry of remaining balance to 12 months from use date
    if (preview.customer_credit_deduction_inr > 0) {
      let remDed = preview.customer_credit_deduction_inr;
      const activeCredits = this.db.state.customerCredits
        .filter(c => c.customer_id === customerId && c.status === "ACTIVE" && c.remaining_amount_inr > 0)
        .sort((a, b) => Date.parse(a.issue_date) - Date.parse(b.issue_date));
      for (const cr of activeCredits) {
        if (remDed <= 0) break;
        const used = Math.min(remDed, cr.remaining_amount_inr);
        cr.remaining_amount_inr = Number((cr.remaining_amount_inr - used).toFixed(2));
        remDed = Number((remDed - used).toFixed(2));
        const useDate = new Date(preview.service_date);
        const newExpiry = new Date(useDate.getFullYear() + 1, useDate.getMonth(), useDate.getDate()).toISOString().slice(0, 10);
        cr.effective_expiry_date = newExpiry;
        cr.history_json.push({
          date: preview.service_date,
          used_inr: used,
          remaining_after_inr: cr.remaining_amount_inr,
          effective_expiry_date: newExpiry
        });
        if (cr.remaining_amount_inr === 0) cr.status = "EXHAUSTED";
      }
    }

    // Reduce product stock (never for services)
    for (const line of preview.lines) {
      if (line.item_type === "PRODUCT") {
        const prod = this.db.state.catalogueItems.find(i => i.item_id === line.item_id);
        if (prod) {
          prod.stock_qty = Number((prod.stock_qty - line.quantity).toFixed(2));
          this.db.state.stockMovements.push({
            movement_id: `SM-${this.db.state.stockMovements.length + 1}-${Date.now()}`,
            item_id: prod.item_id,
            item_code: prod.item_code,
            item_name: prod.name,
            movement_type: "SALE",
            qty_delta: -line.quantity,
            qty_after: prod.stock_qty,
            unit_cost_inr: prod.purchase_cost_inr || 0,
            reference_id: invoiceNumber,
            reason: `Sold on invoice ${invoiceNumber}`,
            created_at: new Date().toISOString()
          });
        }
      }
    }

    const invoice = {
      invoice_id: `INV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      invoice_number: invoiceNumber,
      idempotency_key: idempotencyKey,
      status: "POSTED",
      issued_at: new Date().toISOString(),
      service_date: preview.service_date,
      customer_id: preview.customer_id,
      customer_name: preview.customer_name,
      customer_mobile: preview.customer_mobile,
      membership_status_display: preview.membership_status_display,
      membership_id: activeMem ? activeMem.membership_id : null,
      membership_number: activeMem ? activeMem.membership_number : null,
      membership_tier: activeMem ? activeMem.tier : null,
      lines: preview.lines,
      subtotal_service_inr: preview.subtotal_service_inr,
      subtotal_product_inr: preview.subtotal_product_inr,
      discount_total_inr: preview.discount_total_inr,
      tax_total_inr: preview.tax_total_inr,
      grand_total_inr: preview.grand_total_inr,
      old_wallet_deduction_inr: preview.old_wallet_deduction_inr,
      wallet_deduction_inr: preview.wallet_deduction_inr,
      customer_credit_deduction_inr: preview.customer_credit_deduction_inr,
      amount_paid_inr: paid,
      outstanding_inr: outstanding,
      due_date: dueDate,
      payment_method: paymentMethod,
      threshold_added_inr: preview.threshold_added_inr,
      device_id: deviceId || this.db.state.activeDevice.device_id,
      operator_role: operatorRole,
      reason: null,
      parent_invoice_id: null,
      created_at: new Date().toISOString()
    };

    this.db.state.invoices.push(invoice);

    // Update customer aggregates
    const cust = this.db.state.customers.find(c => c.customer_id === customerId);
    if (cust) {
      cust.total_service_spend_inr = Number((cust.total_service_spend_inr + invoice.subtotal_service_inr).toFixed(2));
      cust.total_product_spend_inr = Number((cust.total_product_spend_inr + invoice.subtotal_product_inr).toFixed(2));
      cust.total_spend_inr = Number((cust.total_service_spend_inr + cust.total_product_spend_inr).toFixed(2));
      cust.fy_spend_inr = cust.total_spend_inr;
      cust.outstanding_inr = Number((cust.outstanding_inr + invoice.outstanding_inr).toFixed(2));
      cust.customer_credit_inr = Number((cust.customer_credit_inr - invoice.customer_credit_deduction_inr).toFixed(2));
      if (activeMem) {
        cust.wallet_balance_inr = Number((activeMem.carry_forward_wallet_inr + activeMem.wallet_balance_inr).toFixed(2));
      }
      cust.updated_at = new Date().toISOString();
    }

    // Track outstanding receivable invoice-by-invoice
    if (invoice.outstanding_inr > 0) {
      this.db.state.outstandingAllocations.push({
        allocation_id: `OUT-${this.db.state.outstandingAllocations.length + 1}`,
        invoice_id: invoice.invoice_id,
        invoice_number: invoice.invoice_number,
        customer_id: invoice.customer_id,
        original_amount_inr: invoice.net_payable_by_customer_inr ?? invoice.grand_total_inr,
        paid_amount_inr: invoice.amount_paid_inr,
        outstanding_amount_inr: invoice.outstanding_inr,
        due_date: dueDate,
        payment_history_json: [],
        status: invoice.amount_paid_inr > 0 ? "PARTIAL" : "OPEN"
      });
    }

    // Post balanced double-entry journal
    this.accounting.recordInvoicePosting({ invoice, deviceId });

    this.db.addAuditLog({
      deviceId,
      module: "Invoice and Billing",
      action: "POST_INVOICE",
      entityType: "INVOICE",
      entityId: invoice.invoice_number,
      details: {
        grand_total: invoice.grand_total_inr,
        paid: invoice.amount_paid_inr,
        outstanding: invoice.outstanding_inr,
        wallet_deduction: invoice.wallet_deduction_inr,
        old_wallet_deduction: invoice.old_wallet_deduction_inr,
        credit_deduction: invoice.customer_credit_deduction_inr
      }
    });

    return { invoice, deduplicated: false };
  }

  // Owner-only invoice cancellation: preserves original invoice, creates reversal journal, never restores consumed quota
  cancelInvoice({ invoiceNumber, reason, confirmed = true, createCustomerCreditInr = 0, deviceId }) {
    if (!confirmed) throw new Error("Owner confirmation is required to cancel a posted invoice.");
    if (!reason || !reason.trim()) throw new Error("A reason is required to cancel a posted invoice.");

    const inv = this.db.state.invoices.find(i => i.invoice_number === invoiceNumber);
    if (!inv) throw new Error(`Invoice ${invoiceNumber} not found.`);
    if (inv.status === "CANCELLED") throw new Error(`Invoice ${invoiceNumber} is already cancelled.`);

    inv.status = "CANCELLED";
    inv.reason = reason.trim();

    // Invoice number remains permanently reserved (never reused)
    const origJournal = this.db.state.journalEntries.find(
      j => j.reference_id === invoiceNumber && j.reference_type === "INVOICE" && !j.is_reversal
    );
    if (origJournal) {
      this.accounting.createReversalEntry({
        originalJournal: origJournal,
        reason: `Cancelled Invoice ${invoiceNumber}: ${reason}`,
        deviceId
      });
    }

    // Restore product stock if products were on the cancelled invoice
    for (const line of inv.lines) {
      if (line.item_type === "PRODUCT") {
        const prod = this.db.state.catalogueItems.find(i => i.item_id === line.item_id);
        if (prod) {
          prod.stock_qty = Number((prod.stock_qty + line.quantity).toFixed(2));
          this.db.state.stockMovements.push({
            movement_id: `SM-${this.db.state.stockMovements.length + 1}-${Date.now()}`,
            item_id: prod.item_id,
            item_code: prod.item_code,
            item_name: prod.name,
            movement_type: "RETURN",
            qty_delta: line.quantity,
            qty_after: prod.stock_qty,
            unit_cost_inr: prod.purchase_cost_inr || 0,
            reference_id: invoiceNumber,
            reason: `Reversal for cancelled invoice ${invoiceNumber}`,
            created_at: new Date().toISOString()
          });
        }
      }
    }

    // Optional customer credit creation instead of refund (12-month validity)
    if (createCustomerCreditInr > 0) {
      const issueDate = new Date().toISOString().slice(0, 10);
      const d = new Date(issueDate);
      const expiry = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()).toISOString().slice(0, 10);
      this.db.state.customerCredits.push({
        credit_id: `CRED-${this.db.state.customerCredits.length + 1}`,
        customer_id: inv.customer_id,
        source_invoice_id: inv.invoice_id,
        source_invoice_number: inv.invoice_number,
        original_amount_inr: Number(createCustomerCreditInr),
        remaining_amount_inr: Number(createCustomerCreditInr),
        issue_date: issueDate,
        original_expiry_date: expiry,
        effective_expiry_date: expiry,
        status: "ACTIVE",
        history_json: [{ event: "CREATED_ON_CANCELLATION", amount_inr: Number(createCustomerCreditInr), date: issueDate }]
      });
      const cust = this.db.state.customers.find(c => c.customer_id === inv.customer_id);
      if (cust) {
        cust.customer_credit_inr = Number((cust.customer_credit_inr + Number(createCustomerCreditInr)).toFixed(2));
      }
    }

    // Consumed free-service quota is NEVER restored after cancellation
    this.db.addAuditLog({
      deviceId,
      module: "Invoice and Billing",
      action: "CANCEL_INVOICE",
      entityType: "INVOICE",
      entityId: inv.invoice_number,
      reason,
      details: {
        consumedQuotasRestored: false,
        customerCreditCreatedInr: Number(createCustomerCreditInr || 0)
      }
    });

    return inv;
  }

  buildInvoicePdfPayload(invoiceNumber) {
    const inv = this.db.state.invoices.find(i => i.invoice_number === invoiceNumber);
    if (!inv) throw new Error(`Invoice ${invoiceNumber} not found.`);
    const dd = this.db.formatDateDDMMYYYY(inv.service_date);
    const filename = `${dd}_${inv.invoice_number}_${inv.customer_name.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
    const folderPath = `Invoices/${inv.service_date.slice(0, 4)}/${inv.service_date.slice(5, 7)}/${inv.customer_name}`;
    return {
      filename,
      folderPath,
      businessHeader: {
        name: BUSINESS_CONFIG.businessName,
        address: BUSINESS_CONFIG.address,
        contact: BUSINESS_CONFIG.contact,
        proprietor: BUSINESS_CONFIG.proprietor
      },
      invoice: inv,
      membershipDisplay: inv.membership_number
        ? `TIER: ${inv.membership_tier} | MEMBERSHIP NO: ${inv.membership_number}`
        : "Membership: NO"
    };
  }
}
