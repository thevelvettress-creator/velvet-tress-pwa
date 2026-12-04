import { MEMBERSHIP_RULES } from './config.js';

export class MembershipEngine {
  constructor(db, accounting) {
    this.db = db;
    this.accounting = accounting;
  }

  addMonthsIso(isoDateStr, months) {
    const d = new Date(isoDateStr);
    const targetMonth = d.getMonth() + months;
    const year = d.getFullYear() + Math.floor(targetMonth / 12);
    const month = ((targetMonth % 12) + 12) % 12;
    const day = Math.min(d.getDate(), new Date(year, month + 1, 0).getDate());
    const result = new Date(year, month, day, d.getHours(), d.getMinutes(), d.getSeconds());
    return result.toISOString();
  }

  createMembership({ customerId, tier, depositAmountInr, paymentMethod = "CASH", startDateIso = null, deviceId }) {
    const customer = this.db.state.customers.find(c => c.customer_id === customerId);
    if (!customer) throw new Error("Customer not found.");

    const startDate = startDateIso || new Date().toISOString();
    const deposit = Number(depositAmountInr);

    if (tier === "GOLD") {
      const rule = MEMBERSHIP_RULES.GOLD;
      if (deposit < rule.minDepositInr) {
        throw new Error(`GOLD membership requires minimum deposit of ₹${rule.minDepositInr}.`);
      }
      const memNum = `VT-GOLD-${this.db.state.memberships.length + 101}`;
      const membership = {
        membership_id: `MEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        membership_number: memNum,
        customer_id: customer.customer_id,
        tier: "GOLD",
        period_number: 1,
        status: "ACTIVE",
        start_date: startDate,
        expiry_date: this.addMonthsIso(startDate, rule.validityMonths),
        initial_deposit_inr: deposit,
        renewal_payment_inr: 0,
        promotional_credit_inr: 0,
        carry_forward_wallet_inr: 0,
        wallet_balance_inr: deposit, // Actual amount received
        threshold_target_inr: rule.thresholdInr, // ₹5,000
        threshold_progress_inr: 0,
        service_use_counts_json: {},
        quotas_initial_json: { ...this.db.state.quotaConfig.GOLD },
        quotas_remaining_json: { ...this.db.state.quotaConfig.GOLD },
        created_at: new Date().toISOString(),
        closed_at: null
      };
      this.db.state.memberships.push(membership);
      customer.membership_status = "ACTIVE";
      customer.active_membership_id = membership.membership_id;
      customer.wallet_balance_inr = membership.wallet_balance_inr;

      this.accounting.recordMembershipReceipt({
        membership,
        actualPaymentInr: deposit,
        promotionalCreditInr: 0,
        paymentMethod,
        isRenewal: false,
        deviceId
      });
      this.db.addAuditLog({
        deviceId,
        module: "Membership Management",
        action: "CREATE_GOLD_MEMBERSHIP",
        entityType: "MEMBERSHIP",
        entityId: membership.membership_id,
        details: { membership_number: memNum, deposit }
      });
      return membership;
    }

    if (tier === "PLATINUM") {
      const rule = MEMBERSHIP_RULES.PLATINUM;
      if (deposit < rule.minInitialDepositInr) {
        throw new Error(`PLATINUM initial membership requires minimum deposit of ₹${rule.minInitialDepositInr}.`);
      }
      const memNum = `VT-PLAT-${this.db.state.memberships.length + 101}`;
      const membership = {
        membership_id: `MEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        membership_number: memNum,
        customer_id: customer.customer_id,
        tier: "PLATINUM",
        period_number: 1,
        status: "ACTIVE",
        start_date: startDate,
        expiry_date: this.addMonthsIso(startDate, rule.validityMonths),
        initial_deposit_inr: deposit,
        renewal_payment_inr: 0,
        promotional_credit_inr: rule.promotionalCreditInr, // ₹9,000
        carry_forward_wallet_inr: 0,
        wallet_balance_inr: rule.totalWalletInr, // Fixed ₹14,000 total wallet (not ₹14,000 + deposit)
        threshold_target_inr: rule.thresholdInr, // ₹10,000
        threshold_progress_inr: 0,
        service_use_counts_json: {},
        quotas_initial_json: { ...this.db.state.quotaConfig.PLATINUM },
        quotas_remaining_json: { ...this.db.state.quotaConfig.PLATINUM },
        created_at: new Date().toISOString(),
        closed_at: null
      };
      this.db.state.memberships.push(membership);
      customer.membership_status = "ACTIVE";
      customer.active_membership_id = membership.membership_id;
      customer.wallet_balance_inr = membership.wallet_balance_inr;

      this.accounting.recordMembershipReceipt({
        membership,
        actualPaymentInr: deposit,
        promotionalCreditInr: rule.promotionalCreditInr,
        paymentMethod,
        isRenewal: false,
        deviceId
      });
      this.db.addAuditLog({
        deviceId,
        module: "Membership Management",
        action: "CREATE_PLATINUM_MEMBERSHIP",
        entityType: "MEMBERSHIP",
        entityId: membership.membership_id,
        details: { membership_number: memNum, deposit, totalWallet: rule.totalWalletInr, promoCredit: rule.promotionalCreditInr }
      });
      return membership;
    }

    if (tier === "DIAMOND") {
      const rule = MEMBERSHIP_RULES.DIAMOND;
      if (deposit < rule.minInitialDepositInr) {
        throw new Error(`DIAMOND initial membership requires minimum deposit of ₹${rule.minInitialDepositInr}.`);
      }
      const memNum = `VT-DIAM-${this.db.state.memberships.length + 101}`;
      const membership = {
        membership_id: `MEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        membership_number: memNum,
        customer_id: customer.customer_id,
        tier: "DIAMOND",
        period_number: 1,
        status: "ACTIVE",
        start_date: startDate,
        expiry_date: this.addMonthsIso(startDate, rule.validityMonths),
        initial_deposit_inr: deposit,
        renewal_payment_inr: 0,
        promotional_credit_inr: rule.promotionalCreditInr, // ₹25,000
        carry_forward_wallet_inr: 0,
        wallet_balance_inr: rule.totalWalletInr, // Fixed ₹30,000 total wallet (not ₹30,000 + deposit)
        threshold_target_inr: rule.thresholdInr, // ₹20,000
        threshold_progress_inr: 0,
        service_use_counts_json: {},
        quotas_initial_json: { ...this.db.state.quotaConfig.DIAMOND },
        quotas_remaining_json: { ...this.db.state.quotaConfig.DIAMOND },
        created_at: new Date().toISOString(),
        closed_at: null
      };
      this.db.state.memberships.push(membership);
      customer.membership_status = "ACTIVE";
      customer.active_membership_id = membership.membership_id;
      customer.wallet_balance_inr = membership.wallet_balance_inr;

      this.accounting.recordMembershipReceipt({
        membership,
        actualPaymentInr: deposit,
        promotionalCreditInr: rule.promotionalCreditInr,
        paymentMethod,
        isRenewal: false,
        deviceId
      });
      this.db.addAuditLog({
        deviceId,
        module: "Membership Management",
        action: "CREATE_DIAMOND_MEMBERSHIP",
        entityType: "MEMBERSHIP",
        entityId: membership.membership_id,
        details: { membership_number: memNum, deposit, totalWallet: rule.totalWalletInr, promoCredit: rule.promotionalCreditInr }
      });
      return membership;
    }

    throw new Error(`Unsupported membership tier: ${tier}`);
  }

  // GOLD is strictly non-renewable
  renewMembership({ membershipId, renewalPaymentInr, paymentMethod = "CASH", renewalDateIso = null, deviceId }) {
    const oldMem = this.db.state.memberships.find(m => m.membership_id === membershipId);
    if (!oldMem) throw new Error("Membership not found.");
    if (oldMem.tier === "GOLD") {
      throw new Error("GOLD membership is strictly non-renewable. A brand-new GOLD membership with a new number and ₹3,000 minimum deposit is required.");
    }
    if (oldMem.tier !== "PLATINUM" && oldMem.tier !== "DIAMOND") {
      throw new Error("Only PLATINUM and DIAMOND memberships can be renewed.");
    }

    const rule = MEMBERSHIP_RULES[oldMem.tier];
    const payment = Number(renewalPaymentInr);
    if (payment < rule.minRenewalPaymentInr) {
      throw new Error(`${oldMem.tier} renewal requires minimum fresh payment of ₹${rule.minRenewalPaymentInr}.`);
    }

    const customer = this.db.state.customers.find(c => c.customer_id === oldMem.customer_id);
    const carryForward = Number(oldMem.wallet_balance_inr || 0);

    // Mark prior period as RENEWED / closed for new period
    oldMem.status = "RENEWED";
    oldMem.wallet_balance_inr = 0; // Moved into carry_forward_wallet_inr of new period

    // If early renewal occurs, new period begins after old expiry; otherwise from renewalDate
    const nowIso = renewalDateIso || new Date().toISOString();
    const newStartIso = Date.parse(nowIso) < Date.parse(oldMem.expiry_date) ? oldMem.expiry_date : nowIso;

    const newPeriod = {
      membership_id: `MEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      membership_number: oldMem.membership_number, // Retain same membership number
      customer_id: oldMem.customer_id,
      tier: oldMem.tier,
      period_number: oldMem.period_number + 1,
      status: "ACTIVE",
      start_date: newStartIso,
      expiry_date: this.addMonthsIso(newStartIso, rule.validityMonths),
      initial_deposit_inr: oldMem.initial_deposit_inr,
      renewal_payment_inr: payment,
      promotional_credit_inr: 0,
      carry_forward_wallet_inr: carryForward,
      wallet_balance_inr: rule.renewalWalletInr, // Fixed ₹14,000 or ₹30,000 (renewal payment NOT added to wallet)
      threshold_target_inr: rule.thresholdInr,
      threshold_progress_inr: Math.min(rule.thresholdInr, payment), // Entire renewal payment counts toward opening threshold progress
      service_use_counts_json: {},
      quotas_initial_json: { ...this.db.state.quotaConfig[oldMem.tier] },
      quotas_remaining_json: { ...this.db.state.quotaConfig[oldMem.tier] },
      created_at: new Date().toISOString(),
      closed_at: null
    };

    this.db.state.memberships.push(newPeriod);
    if (customer) {
      customer.membership_status = "ACTIVE";
      customer.active_membership_id = newPeriod.membership_id;
      customer.wallet_balance_inr = Number((newPeriod.carry_forward_wallet_inr + newPeriod.wallet_balance_inr).toFixed(2));
    }

    this.accounting.recordMembershipReceipt({
      membership: newPeriod,
      actualPaymentInr: payment,
      promotionalCreditInr: 0,
      paymentMethod,
      isRenewal: true,
      deviceId
    });

    this.db.addAuditLog({
      deviceId,
      module: "Membership Management",
      action: "RENEW_MEMBERSHIP",
      entityType: "MEMBERSHIP",
      entityId: newPeriod.membership_id,
      details: {
        membership_number: newPeriod.membership_number,
        tier: newPeriod.tier,
        period_number: newPeriod.period_number,
        renewalPayment: payment,
        carryForwardWallet: carryForward,
        openingThresholdProgress: newPeriod.threshold_progress_inr
      }
    });

    return newPeriod;
  }

  expireMembership(membershipId, deviceId) {
    const mem = this.db.state.memberships.find(m => m.membership_id === membershipId);
    if (!mem) throw new Error("Membership not found.");
    mem.status = mem.tier === "GOLD" ? "CLOSED" : "EXPIRED";
    mem.closed_at = new Date().toISOString();
    // Unused wallet and unused free-service quotas expire without refund or carry-forward on expiry
    mem.wallet_balance_inr = 0;
    mem.carry_forward_wallet_inr = 0;
    mem.quotas_remaining_json = {};

    const customer = this.db.state.customers.find(c => c.customer_id === mem.customer_id);
    if (customer && customer.active_membership_id === mem.membership_id) {
      customer.membership_status = mem.status;
      customer.wallet_balance_inr = 0;
    }

    this.db.addAuditLog({
      deviceId,
      module: "Membership Management",
      action: "EXPIRE_MEMBERSHIP",
      entityType: "MEMBERSHIP",
      entityId: mem.membership_id,
      reason: "Validity period ended",
      details: { tier: mem.tier, finalStatus: mem.status }
    });
    return mem;
  }

  // Get GOLD progressive discount percentage for a specific service item_code (0-based prior uses)
  getGoldProgressiveDiscountPct(membership, itemCode) {
    if (!membership || membership.tier !== "GOLD" || membership.status !== "ACTIVE") return 0;
    const priorUses = Number(membership.service_use_counts_json[itemCode] || 0);
    // 1st eligible use (priorUses=0) => 10%, 2nd (priorUses=1) => 15%, ..., max 50%
    const pct = MEMBERSHIP_RULES.GOLD.progressiveStartPct + priorUses * MEMBERSHIP_RULES.GOLD.progressiveStepPct;
    return Math.min(MEMBERSHIP_RULES.GOLD.progressiveMaxPct, pct);
  }
}
