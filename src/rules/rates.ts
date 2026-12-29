/**
 * Central registry of government rates.
 * Single Source of Truth for government rates, small savings interest,
 * statutory ceilings, tax exemption caps, and regulatory benchmarks.
 *
 * Every value contains an official verification source and last verified date.
 */

export interface RateItem<T = number> {
  value: T;
  label: string;
  sourceUrl: string;
  sourceAuthority: string;
  verifiedOn: string;
  notes?: string;
}

export const CENTRAL_RATES = {
  // 1. Central Government Dearness Allowance (DA / DR)
  daRateCurrent: {
    value: 63,
    label: "7th CPC Central Government DA Rate (Effective 1 Jul 2026)",
    sourceUrl: "https://doe.gov.in/office-memorandums",
    sourceAuthority: "Union Cabinet approval and Department of Expenditure, Ministry of Finance Office Memorandum, both dated 28 Oct 2026",
    verifiedOn: "2026-11-10",
    notes: "63% of basic pay for central government employees (DR for pensioners) from 1 Jul 2026, up 3 points from 60% (from 1 Jan 2026). Arrears from July are payable with the October 2026 salary or later.",
  } as RateItem<number>,

  /** The rate in force before the latest revision, used as the default "DA before the hike". */
  daRatePrevious: {
    value: 60,
    label: "7th CPC Central Government DA Rate (1 Jan 2026 to 30 Jun 2026)",
    sourceUrl: "https://doe.gov.in/office-memorandums",
    sourceAuthority: "Department of Expenditure, Ministry of Finance (DoE OM No. 1/1(i)/2026-E.II(B), 22 Apr 2026)",
    verifiedOn: "2026-11-10",
  } as RateItem<number>,

  /** Effective date and arrears guidance for the latest revision. */
  daLatestRevision: {
    effectiveFrom: "1 July 2026",
    announced: "28 October 2026",
    arrearsNote: "Arrears are payable with the October 2026 salary or later: July to September (3 months) if paid with the October salary.",
    defaultArrearsMonths: 3,
  },

  daHistory7thCpc: [
    { period: "Jan 2021", rate: 17, omRef: "Freezed during COVID-19 pandemic" },
    { period: "Jul 2021", rate: 28, omRef: "DoE OM 1/1/2020-E-II(B)" },
    { period: "Jan 2022", rate: 34, omRef: "DoE OM 1/2/2022-E-II(B)" },
    { period: "Jul 2022", rate: 38, omRef: "DoE OM 1/3/2022-E-II(B)" },
    { period: "Jan 2023", rate: 42, omRef: "DoE OM 1/1/2023-E-II(B)" },
    { period: "Jul 2023", rate: 46, omRef: "DoE OM 1/4/2023-E-II(B)" },
    { period: "Jan 2024", rate: 50, omRef: "DoE OM 1/1/2024-E-II(B)" },
    { period: "Jul 2024", rate: 53, omRef: "DoE OM 1/2/2024-E-II(B)" },
    { period: "Jan 2025", rate: 55, omRef: "DoE OM 1/1/2025-E-II(B)" },
    { period: "Jul 2025", rate: 58, omRef: "DoE OM 1/2/2025-E-II(B)" },
    { period: "Jan 2026", rate: 60, omRef: "DoE OM 1/1/2026-E-II(B)" },
    { period: "Jul 2026", rate: 63, omRef: "DoE OM dated 28 Oct 2026 (Cabinet approval 28 Oct 2026)" },
  ],

  // 2. Employees' Provident Fund & EPS (EPFO)
  epfInterestRate: {
    value: 8.25,
    label: "EPF Annual Crediting Interest Rate",
    sourceUrl: "https://www.epfindia.gov.in",
    sourceAuthority: "Central Board of Trustees, Employees' Provident Fund Organisation (EPFO)",
    verifiedOn: "2026-10-20",
    notes: "Approved rate of 8.25% p.a. for EPF members.",
  } as RateItem<number>,

  epsWageCeiling: {
    value: 25000,
    label: "Statutory EPS Pensionable Wage Ceiling",
    sourceUrl: "https://www.epfindia.gov.in",
    sourceAuthority: "Ministry of Labour & Employment, Notification S.O. 5109(E) dated 17 September 2026",
    verifiedOn: "2026-11-10",
    notes: "₹25,000 a month from 17 September 2026 (₹15,000 from 1 September 2014 to 16 September 2026).",
  } as RateItem<number>,

  epsMaxMonthlyContribution: {
    value: 2083,
    label: "Max Monthly Employer Contribution to EPS (8.33% of ₹25,000)",
    sourceUrl: "https://www.epfindia.gov.in",
    sourceAuthority: "EPFO Statutory Wage Norms",
    verifiedOn: "2026-11-10",
  } as RateItem<number>,

  epsMinMonthlyPension: {
    value: 1000,
    label: "Statutory Minimum Monthly Pension under EPS-95",
    sourceUrl: "https://www.epfindia.gov.in",
    sourceAuthority: "Ministry of Labour & Employment, Government of India",
    verifiedOn: "2026-10-20",
  } as RateItem<number>,

  // 3. Post Office Small Savings Interest Rates (Quarterly MoF Gazette)
  postOfficeRdRate: {
    value: 6.70,
    label: "Post Office 5-Year Recurring Deposit (RD) Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in/Financial/Pages/Content/Post-Office-Saving-Schemes.aspx",
    sourceAuthority: "Department of Economic Affairs, Ministry of Finance (MoF Notification)",
    verifiedOn: "2026-10-21",
    notes: "Compounded quarterly, 5-year fixed duration.",
  } as RateItem<number>,

  postOfficeTimeDepositRates: {
    oneYear: 6.90,
    twoYear: 7.00,
    threeYear: 7.10,
    fiveYear: 7.50,
    verifiedOn: "2026-10-21",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance, Small Savings Rate Schedule",
    notes: "Quarterly compounding with annual interest payout. 5-year TD eligible under 80C.",
  },

  postOfficeMisRate: {
    value: 7.40,
    label: "Post Office Monthly Income Scheme (MIS) Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance, Government of India",
    verifiedOn: "2026-10-21",
    notes: "Monthly payout. Single account cap ₹9 Lakh, Joint account cap ₹15 Lakh.",
  } as RateItem<number>,

  postOfficeMisLimits: {
    single: 900000,
    joint: 1500000,
  },

  postOfficeNscRate: {
    value: 7.70,
    label: "National Savings Certificate (NSC VIII Issue, 5-Year) Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance Small Savings Directorate",
    verifiedOn: "2026-10-21",
    notes: "Compounded annually, payable at maturity. Accrued interest deemed reinvested for 80C.",
  } as RateItem<number>,

  ppfInterestRate: {
    value: 7.10,
    label: "Public Provident Fund (PPF) Annual Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance Small Savings Directorate",
    verifiedOn: "2026-10-21",
    notes: "Annual compounding. 15-year statutory tenure, annual limit ₹1.5 Lakh.",
  } as RateItem<number>,

  ssyInterestRate: {
    value: 8.20,
    label: "Sukanya Samriddhi Yojana (SSY) Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance Small Savings Directorate",
    verifiedOn: "2026-10-21",
  } as RateItem<number>,

  scssInterestRate: {
    value: 8.20,
    label: "Senior Citizen Savings Scheme (SCSS) Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance Small Savings Directorate",
    verifiedOn: "2026-10-21",
    notes: "Max investment limit ₹30 Lakh.",
  } as RateItem<number>,

  kvpInterestRate: {
    value: 7.50,
    label: "Kisan Vikas Patra (KVP) Interest Rate",
    sourceUrl: "https://www.indiapost.gov.in",
    sourceAuthority: "Ministry of Finance Small Savings Directorate",
    verifiedOn: "2026-10-21",
    notes: "Maturity period 115 months (9 years & 7 months) to double investment.",
  } as RateItem<number>,

  // 4. Tax Exemption Ceilings (CBDT / Ministry of Finance / Income-tax Act, 2025)
  leaveEncashmentExemptionCap: {
    value: 2500000,
    label: "Leave Encashment Tax Exemption Limit (Non-Govt) - Section 19, Table Sl. No. 14 [old Sec 10(10AA)]",
    sourceUrl: "https://incometaxindia.gov.in",
    sourceAuthority: "CBDT Notification S.O. 2276(E) / Income-tax Act, 2025 Section 19, Table Sl. No. 14 [old Sec 10(10AA)]",
    verifiedOn: "2026-10-20",
    notes: "Non-govt employees capped at ₹25 Lakh under Section 19, Table Sl. No. 14 [old Sec 10(10AA)]. Central & State Government employees are 100% tax-exempt under Section 19, Table Sl. No. 13 [old Sec 10(10AA)(i)].",
  } as RateItem<number>,

  gratuityExemptionCap: {
    value: 2000000,
    label: "Gratuity Tax Exemption Limit (Private Sector) - Section 19, Table Sl. No. 5 [old Sec 10(10)]",
    sourceUrl: "https://incometaxindia.gov.in",
    sourceAuthority: "Payment of Gratuity Act, 1972 / Income-tax Act, 2025 Section 19, Table Sl. No. 5 [old Sec 10(10)]",
    verifiedOn: "2026-10-20",
    notes: "Statutory tax exemption cap of ₹20,00,000 for private sector employees covered under Payment of Gratuity Act as per Section 19, Table Sl. No. 5 [old Sec 10(10)].",
  } as RateItem<number>,

  gratuityGovernmentCeiling: {
    value: 2500000,
    label: "Central Civil Services Gratuity Payout Ceiling",
    sourceUrl: "https://doe.gov.in",
    sourceAuthority: "Department of Expenditure, Ministry of Finance (CCS Pension Rules / 7th CPC)",
    verifiedOn: "2026-10-20",
    notes: "Government employees' gratuity is 100% tax-exempt without limit under Section 19, Table Sl. No. 3 [old Sec 10(10)(i)] of Income-tax Act; ₹25 Lakh is the statutory departmental payout ceiling, not a tax limit.",
  } as RateItem<number>,

  hraLandlordPanThreshold: {
    value: 100000,
    label: "Annual Rent Threshold Requiring Landlord PAN for HRA Exemption",
    sourceUrl: "https://incometaxindia.gov.in",
    sourceAuthority: "CBDT Circular / Income-tax Rules, Rule 2A [old Sec 10(13A)]",
    verifiedOn: "2026-10-20",
  } as RateItem<number>,

  // 5. Reserve Bank of India Regulatory Mandates
  rbiGoldLoanLtvLimit: {
    value: 75,
    tieredTiers: [
      { maxAmount: 250000, ltvPercent: 85, label: "Up to ₹2.5 Lakh (85% LTV)" },
      { maxAmount: 500000, ltvPercent: 80, label: "₹2.5 Lakh to ₹5 Lakh (80% LTV)" },
      { maxAmount: Infinity, ltvPercent: 75, label: "Above ₹5 Lakh (75% LTV)" },
    ],
    label: "Tiered RBI Gold Loan to Value (LTV) Mandate",
    sourceUrl: "https://www.rbi.org.in",
    sourceAuthority: "Reserve Bank of India Master Directions on Gold Loans",
    verifiedOn: "2026-10-20",
    notes: "Tiered LTV per RBI directions: 85% for loans up to ₹2.5 Lakh, 80% for ₹2.5-5 Lakh, and 75% for loans above ₹5 Lakh.",
  },

  // 6. GST 2.0 Slabs (GST Council / CBIC Effective 22 Sep 2025)
  gstSlabs: {
    structure: "GST 2.0 (Effective 22 Sep 2025)",
    standardRates: [0, 3, 5, 18, 40],
    goldRate: 3,
    meritRate: 5,
    standardRate: 18,
    luxurySinRate: 40,
    makingChargesRate: 18,
    hallmarkChargePerArticle: 45, // Plus 18% GST = ₹53.10
    sourceUrl: "https://www.cbic.gov.in",
    sourceAuthority: "Central Board of Indirect Taxes and Customs (CBIC) / GST Council Notifications",
    verifiedOn: "2026-10-20",
    notes: "GST 2.0 structure effective 22 Sep 2025: 0% essential, 3% precious metals, 5% merit essentials, 18% standard goods/services, 40% demerit/luxury (replacing previous 12% and 28% slabs).",
  },

  // 7. National Pension System (NPS) Contribution Norms
  npsGovernmentContribution: {
    employeePercent: 10,
    employerGovtPercent: 14,
    sourceUrl: "https://www.pfrda.org.in",
    sourceAuthority: "Pension Fund Regulatory and Development Authority (PFRDA)",
    verifiedOn: "2026-10-20",
    notes: "10% employee basic+DA and 14% central government employer contribution.",
  },

  // 8. 8th Pay Commission Preset Scenarios (Pending Official Commission Formation)
  eighthCpcScenarios: {
    status: "Proposal Stage - Official Fitment Factor Not Yet Notified",
    sourceUrl: "https://doe.gov.in",
    sourceAuthority: "Ministry of Finance, Government of India",
    verifiedOn: "2026-10-20",
    presetFitmentFactors: [1.92, 2.28, 2.57, 2.86],
    defaultFactor: 2.28,
  },

  // 9. New Tax Regime Statutory Slabs & Section 156 [old Sec 87A] Rebate (Finance Act, 2025 / Section 202 [old Sec 115BAC])
  newTaxRegime: {
    governingAct: "Income-tax Act, 2025 / Section 202 [old Sec 115BAC]",
    standardDeduction: 75000,
    section87aRebateLimit: 1200000,
    section87aMaxRebate: 60000,
    salariedZeroTaxThreshold: 1275000, // ₹12L taxable + ₹75k standard deduction
    cessRate: 0.04,
    slabs: [
      { min: 0, max: 400000, rate: 0, label: "₹0 to ₹4 Lakh (Nil)" },
      { min: 400000, max: 800000, rate: 5, label: "₹4 Lakh to ₹8 Lakh (5%)" },
      { min: 800000, max: 1200000, rate: 10, label: "₹8 Lakh to ₹12 Lakh (10%)" },
      { min: 1200000, max: 1600000, rate: 15, label: "₹12 Lakh to ₹16 Lakh (15%)" },
      { min: 1600000, max: 2000000, rate: 20, label: "₹16 Lakh to ₹20 Lakh (20%)" },
      { min: 2000000, max: 2400000, rate: 25, label: "₹20 Lakh to ₹24 Lakh (25%)" },
      { min: 2400000, max: null, rate: 30, label: "Above ₹24 Lakh (30%)" },
    ],
    sourceUrl: "https://incometaxindia.gov.in",
    sourceAuthority: "Central Board of Direct Taxes (CBDT), Ministry of Finance",
    verifiedOn: "2026-10-20",
    notes: "New Tax Regime under Section 202 [old Sec 115BAC]: slabs 0-4L nil, 4-8L 5%, 8-12L 10%, 12-16L 15%, 16-20L 20%, 20-24L 25%, above 24L 30%. Section 156 [old Sec 87A] rebate wipes out tax for taxable income up to ₹12,00,000 (max rebate ₹60,000), making salaried income up to ₹12,75,000 tax-free with marginal relief just above ₹12L.",
  },
};
