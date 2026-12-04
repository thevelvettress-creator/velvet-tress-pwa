# MASTER BUSINESS RULES — THE VELVET TRESS

- **Business Name:** THE VELVET TRESS
- **Business Type:** Women's Beauty Salon and Academy
- **Proprietor:** Mukesh Kumari
- **Address:** PhoneX Mall, Rewari, Haryana – 123401, India
- **Contact:** 9588523830
- **Currency:** Indian Rupees (₹ / INR)
- **Date Format:** DD-MM-YYYY (`Asia/Kolkata`)
- **Financial Year:** 1 April to 31 March

## 1. Membership Engine Rules
- **GOLD Membership:**
  - Minimum initial deposit: ₹3,000; initial wallet = actual amount received; threshold = ₹5,000; validity = 10 months.
  - Before threshold: customer pays eligible service bills out of pocket toward ₹5,000 threshold; only excess beyond remaining threshold is deducted from GOLD wallet.
  - After threshold: eligible service bills paid from GOLD wallet (customer pays any shortfall).
  - Progressive discount per individual service item (`VT-...`): 10% (1st use), 15% (2nd), 20% (3rd), 25% (4th), +5% per repeat up to maximum 50%. Never combined across different services.
  - No discount stacking; products never receive GOLD progressive discount.
  - Strictly non-renewable. Upon expiry, marked permanently closed; unused wallet and free-service quotas expire without refund or carry-forward. A new GOLD membership requires a new number, minimum ₹3,000 deposit, fresh wallet/threshold/quotas, and reset counters.
- **PLATINUM Initial Membership:**
  - Minimum deposit: ₹5,000; total wallet = ₹14,000 (not ₹14,000 + deposit); promotional wallet portion = ₹9,000; threshold = ₹10,000; validity = 10 months.
- **DIAMOND Initial Membership:**
  - Minimum deposit: ₹5,000; total wallet = ₹30,000 (not ₹30,000 + deposit); promotional wallet portion = ₹25,000; threshold = ₹20,000; validity = 10 months.
- **PLATINUM & DIAMOND Renewal:**
  - Minimum fresh renewal payment: ₹5,000; fixed renewal wallet = ₹14,000 (PLATINUM) or ₹30,000 (DIAMOND). Renewal payment is not added to wallet and is not counted as service sales, but counts toward opening threshold progress.
  - Retains same membership number with a new period (starting after old expiry if renewed early). Old free-service quotas expire; new quotas allocated.
  - Old carried-forward wallet is used first (Stage 1: customer pays nothing for carried-forward portion and it does not count toward new threshold), followed by Stage 2 (pre-threshold) and Stage 3 (post-threshold) with automatic split when a bill spans both.

## 2. Accounting & Tax Notes
- Double-entry accounting separates cash, bank, UPI, service sales, product sales, promotional wallet credits, wallet deductions, renewal payments, threshold progress, customer credit, receivables, payables, purchases, expenses, refunds, and reversals.
- GST is disabled by default and configurable later.
- **Accountant Review Flag:** Promotional wallet credit and renewal payment accounting/GST/income-tax treatment should be reviewed with a qualified Indian Chartered Accountant before statutory filing.
