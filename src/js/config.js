export const BUSINESS_CONFIG = {
  businessName: "THE VELVET TRESS",
  businessType: "Women's Beauty Salon and Academy",
  proprietor: "Mukesh Kumari",
  address: "PhoneX Mall, Rewari, Haryana – 123401, India",
  contact: "9588523830",
  currency: "₹",
  currencyCode: "INR",
  dateFormat: "DD-MM-YYYY",
  timeZone: "Asia/Kolkata",
  financialYearStartMonth: 4, // April
  financialYearEndMonth: 3,   // March
  highValueCustomerThresholdInr: 10000,
  gstEnabledByDefault: false,
  gstRateDefaultPct: 0,
  sessionTimeoutMinutes: 30,
  maxFailedLoginAttempts: 5,
  lockoutDurationMinutes: 15,
  backupRetentionDefaultDays: 90,
  backupRetentionDefaultVersions: 30,
  reminderWindowDays: 30,
  colors: {
    champagneGold: "#C9A25E",
    velvetBurgundy: "#4A1525",
    warmIvory: "#FAF6F0",
    deepCharcoal: "#1E1B18"
  }
};

export const MEMBERSHIP_RULES = {
  GOLD: {
    tier: "GOLD",
    minDepositInr: 3000,
    thresholdInr: 5000,
    validityMonths: 10,
    renewable: false,
    progressiveStartPct: 10,
    progressiveStepPct: 5,
    progressiveMaxPct: 50
  },
  PLATINUM: {
    tier: "PLATINUM",
    minInitialDepositInr: 5000,
    totalWalletInr: 14000,
    promotionalCreditInr: 9000,
    thresholdInr: 10000,
    validityMonths: 10,
    renewable: true,
    minRenewalPaymentInr: 5000,
    renewalWalletInr: 14000
  },
  DIAMOND: {
    tier: "DIAMOND",
    minInitialDepositInr: 5000,
    totalWalletInr: 30000,
    promotionalCreditInr: 25000,
    thresholdInr: 20000,
    validityMonths: 10,
    renewable: true,
    minRenewalPaymentInr: 5000,
    renewalWalletInr: 30000
  }
};

export const DEFAULT_QUOTAS = {
  GOLD: { "Haircut": 3, "Facial": 2, "Hair Spa": 1 },
  PLATINUM: { "Haircut": 3, "Facial": 2, "Hair Spa": 2 },
  DIAMOND: { "Haircut": 5, "Facial": 4, "Hair Spa": 3 }
};

export const SYNC_OPTIONS_COMPARISON = [
  {
    option: "Self-Hosted Node.js + PostgreSQL API over TLS (Recommended)",
    cost: "Low (~₹400–₹1,200/mo VPS or free-tier during testing)",
    dataOwnership: "100% Full Ownership (Your server & database, zero vendor lock-in)",
    setupRequirements: "HTTPS domain/IP, API key secret in server env, device token registration",
    offlineSupport: "Full offline queue on tablet with idempotent sync replay"
  },
  {
    option: "Cloud Serverless Functions + Managed Database",
    cost: "Pay-as-you-go (Free tier initially, scales with requests)",
    dataOwnership: "High (Owned in your cloud project database)",
    setupRequirements: "Cloud account, environment secrets, CORS & auth enforcement",
    offlineSupport: "Full offline queue on tablet with idempotent sync replay"
  },
  {
    option: "Google Drive Direct Polling (Not Recommended for Live DB Sync)",
    cost: "Included with Google Workspace/Drive quota",
    dataOwnership: "Stored in Google Drive",
    setupRequirements: "OAuth consent screen & Drive API",
    offlineSupport: "Poor for live multi-device conflict resolution; reserved strictly for encrypted versioned backups"
  }
];
