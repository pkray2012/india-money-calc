/**
 * Central statutory tax and payroll rules for India.
 *
 * Tax year: the slabs below are for TAX_YEAR in ./tax-year.ts (FY 2026-27);
 * the notes there say which official documents they were checked against.
 *
 * Covers:
 *  - New Tax Regime (Section 115BAC) as amended by Finance (No. 2) Act 2024
 *  - Old Tax Regime with standard deductions and Section 87A rebates
 *  - HRA Exemption under Section 10(13A) read with Rule 2A
 *  - Payment of Gratuity Act, 1972 statutory limits and formulas
 *  - Employees' Provident Fund (EPFO) contribution and interest parameters
 *  - Professional Tax statutory limits
 */

import { TAX_YEAR } from "./tax-year.js";

export interface TaxSlab {
  min: number;
  max: number | null; // null for above limit
  rate: number; // percentage, e.g. 5 for 5%
}

export const NEW_TAX_REGIME_RULES = {
  effectiveYear: TAX_YEAR.label,
  governingAct: "Income-tax Act, 2025 (Section 202), rates per Finance Act, 2026",
  standardDeduction: 75000, // Statutory standard deduction for salaried/pensioners
  section87aRebateLimit: 1200000, // Full rebate threshold up to ₹12 Lakhs
  section87aMaxRebate: 60000, // Maximum rebate under Section 156 of the 2025 Act (old Sec 87A)
  cessRate: 0.04, // 4% Health and Education Cess
  slabs: [
    { min: 0, max: 400000, rate: 0 },
    { min: 400000, max: 800000, rate: 5 },
    { min: 800000, max: 1200000, rate: 10 },
    { min: 1200000, max: 1600000, rate: 15 },
    { min: 1600000, max: 2000000, rate: 20 },
    { min: 2000000, max: 2400000, rate: 25 },
    { min: 2400000, max: null, rate: 30 },
  ] as TaxSlab[],
  surcharges: [
    { min: 5000000, max: 10000000, rate: 0.10 },
    { min: 10000000, max: 20000000, rate: 0.15 },
    { min: 20000000, max: null, rate: 0.25 }, // Capped at 25% under New Regime
  ],
};

export const OLD_TAX_REGIME_RULES = {
  effectiveYear: TAX_YEAR.label,
  governingAct: "Income-tax Act, 2025 (regular rates), rates per Finance Act, 2026",
  standardDeduction: 50000,
  section87aRebateLimit: 500000,
  section87aMaxRebate: 12500,
  cessRate: 0.04,
  slabsGeneral: [
    { min: 0, max: 250000, rate: 0 },
    { min: 250000, max: 500000, rate: 5 },
    { min: 500000, max: 1000000, rate: 20 },
    { min: 1000000, max: null, rate: 30 },
  ] as TaxSlab[],
  slabsSenior: [
    { min: 0, max: 300000, rate: 0 },
    { min: 300000, max: 500000, rate: 5 },
    { min: 500000, max: 1000000, rate: 20 },
    { min: 1000000, max: null, rate: 30 },
  ] as TaxSlab[],
  slabsSuperSenior: [
    { min: 0, max: 500000, rate: 0 },
    { min: 500000, max: 1000000, rate: 20 },
    { min: 1000000, max: null, rate: 30 },
  ] as TaxSlab[],
  deductionCaps: {
    section80C: 150000,
    section80CCD1B_NPS: 50000,
    section24bHomeLoanInterest: 200000,
    section80D_Self: 25000,
    /**
     * Self, spouse and dependent children when any of them is a senior citizen. Income Tax
     * e-filing portal, deductions table: "₹ 25,000 (₹ 50,000 if any person is a Senior Citizen)",
     * https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1 (read 2026-10-21).
     */
    section80D_SelfSenior: 50000,
    section80D_SeniorParents: 50000,
  },
  surcharges: [
    { min: 5000000, max: 10000000, rate: 0.10 },
    { min: 10000000, max: 20000000, rate: 0.15 },
    { min: 20000000, max: 50000000, rate: 0.25 },
    { min: 50000000, max: null, rate: 0.37 },
  ],
};

export const HRA_RULES = {
  section: "Income-tax Rules, 2026, rule 279 (old Section 10(13A) and Rule 2A)",
  /**
   * From tax year 2026-27 the 50% limit covers eight cities (rule 279 of the
   * Income-tax Rules, 2026, notified as G.S.R. 198(E), Notification No.
   * 22/2026, 20 March 2026). Until 2025-26 it was the first four only.
   */
  fiftyPercentCities: ["Mumbai", "Delhi", "Kolkata", "Chennai", "Bengaluru", "Hyderabad", "Pune", "Ahmedabad"],
  citiesSource: "Income-tax Rules, 2026, rule 279 (G.S.R. 198(E), Notification No. 22/2026, 20 March 2026)",
  /**
   * The notified Income-tax Rules, 2026 on the Income Tax Department's e-filing site. Rule 279's table
   * (50%: Mumbai, Kolkata, Delhi, Chennai, Hyderabad, Pune, Ahmedabad and Bengaluru; 40%: any other
   * place) was read in this PDF on 2026-10-21.
   */
  citiesSourceUrl: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/En-Notified-IT-Rules-2026-20-03-2026.pdf",
  /** The notification's page on incometaxindia.gov.in (unreachable from the build environment). */
  notificationPageUrl: "https://www.incometaxindia.gov.in/w/notification-no.-22/2026-f.-no.-370142/41/2025-tpl-/-g.s.r.-198-e-",
  metroPercent: 0.50, // 50% for the eight cities above
  nonMetroPercent: 0.40, // 40% for other cities
  basicSalaryThresholdPercent: 0.10, // Rent minus 10% of basic
};

/**
 * Gratuity is now governed by Chapter V (section 53) of the Code on Social
 * Security, 2020, in force from 21 November 2025 (S.O. 5319(E), Ministry of
 * Labour and Employment, 21 Nov 2025), replacing the Payment of Gratuity Act,
 * 1972. Read from the gazette copies on labour.gov.in:
 *  - s.53(1): five years' continuous service, but "shall not be necessary"
 *    on death, disablement or expiration of fixed term employment.
 *  - s.53(2): fifteen days' wages per completed year (or part above six
 *    months); monthly-rated: monthly wages ÷ 26 × 15. Third proviso: fixed
 *    term employees are paid "on pro rata basis".
 *  - s.53(3): capped at the amount notified (₹20 lakh per the Ministry's
 *    FAQs of 30 Dec 2025).
 *  - s.2(88) "wages": basic pay, dearness allowance and retaining
 *    allowance; if the excluded items (a)-(i), such as HRA and conveyance,
 *    exceed one-half of total remuneration, the excess is added to wages.
 * The Code sets no minimum service for fixed-term employees.
 */
export const GRATUITY_RULES = {
  act: "Code on Social Security, 2020 (section 53), in force from 21 November 2025",
  previousAct: "Payment of Gratuity Act, 1972",
  inForceFrom: "2025-11-21",
  /** s.2(88) first proviso: excluded allowances above this share of remuneration count as wages. */
  wagesExclusionCapPercent: 50,
  source: {
    label: "Code on Social Security, 2020, s.53 and s.2(88); commencement S.O. 5319(E), 21 Nov 2025",
    url: "https://www.labour.gov.in/static/uploads/2025/12/b602569a9cd014c49d91472b6a22b24c.pdf",
    asOf: "2026-10-21",
  },
  formulaDays: 15,
  workingDaysPerMonth: 26,
  minimumServiceYears: 5,
  statutoryExemptionLimit: 2000000, // ₹20 Lakhs tax exemption cap under Section 10(10)
  roundingThresholdMonths: 6, // > 6 months rounds up to next full year
};

export const EPF_RULES = {
  authority: "Employees' Provident Fund Organisation (EPFO)",
  interestRate: 8.25, // Current declared EPFO rate
  statutoryWageCeiling: 25000, // ₹25,000/month from 17 Sep 2026 (S.O. 5109(E)); ₹15,000 from Sep 2014 to 16 Sep 2026
  employeeRate: 0.12, // 12% of Basic + DA
  employerTotalRate: 0.12, // 12% total employer contribution
  employerEpsRate: 0.0833, // 8.33% goes to EPS, capped at 8.33% of ₹25,000 = ₹2,083/mo
  maxMonthlyEpsContribution: 2083, // ₹2,083/month (₹1,250 before 17 Sep 2026)
};

export const PROFESSIONAL_TAX_RULES = {
  statutoryMaxPerYear: 2500, // Constitutional ceiling under Article 276(2) is ₹2,500/year
  defaultAnnual: 2400, // Standard ₹200/month in most corporate payrolls
};

export const CAPITAL_GAINS_RULES = {
  governingAct: "Income-tax Act, 2025 (rates carried over from the 1961 Act as amended by Finance (No. 2) Act, 2024)",
  effectiveDate: "2024-07-23",
  verifiedDate: "2026-10-01",
  sourceLabel: "Income Tax Department / Ministry of Finance (Finance No. 2 Act 2024)",
  sourceUrl: "https://www.incometax.gov.in",
  equity: {
    holdingPeriodMonths: 12, // <=12 STCG, >12 LTCG
    stcgRate: 20, // Raised from 15% to 20% u/s 111A
    ltcgRate: 12.5, // Raised from 10% to 12.5% u/s 112A
    annualExemptionLimit: 125000, // Raised from ₹1,00,000 to ₹1,25,000
  },
  realEstate: {
    holdingPeriodMonths: 24, // <=24 STCG, >24 LTCG
    stcgRate: "slab", // Taxed at regular income tax slab rates
    ltcgRate: 12.5, // New rate without indexation
    grandfatheredIndexedRate: 20, // Optional 20% with indexation for property acquired before 23-Jul-2024
  },
  goldAndPhysicalAssets: {
    holdingPeriodMonths: 24, // Reduced from 36m to 24m in Finance Act 2024
    stcgRate: "slab",
    ltcgRate: 12.5, // Without indexation
  },
  unlistedShares: {
    holdingPeriodMonths: 24,
    stcgRate: "slab",
    ltcgRate: 12.5,
  },
  debtMutualFunds: {
    // For investments after 01-Apr-2023 under Section 50AA: deemed short-term capital gains at slab rate
    stcgRate: "slab",
    ltcgRate: "slab",
  },
  cessRate: 0.04,
};

/** Section 194A (interest from banks and the Post Office); read by every calculator that quotes the threshold. */
export const TDS_194A = {
  code: "194A",
  title: "Interest other than on Securities (Bank FDs / Post Office)",
  rate: 10,
  thresholdGeneral: 50000,
  thresholdSenior: 100000,
  /** When the payer is not a bank, co-operative bank or Post Office. */
  thresholdOtherPayer: 10000,
  notes: "TDS rate is 10% with PAN (20% without PAN). Per bank, per financial year: ₹50,000, or ₹1,00,000 for senior citizens (Finance Act 2025, from 1 April 2025).",
};

export const TDS_SECTIONS = {
  effectiveYear: TAX_YEAR.fy,
  sourceLabel: "Central Board of Direct Taxes (CBDT), Income Tax Act Chapter XVII-B",
  sourceUrl: "https://www.incometax.gov.in",
  sections: [
    TDS_194A,
    {
      code: "194C",
      title: "Payments to Contractors & Sub-contractors",
      rateIndividual: 1,
      rateOthers: 2,
      singleThreshold: 30000,
      aggregateThreshold: 100000,
      notes: "1% for Individual/HUF contractors, 2% for corporate/partnership entities.",
    },
    {
      code: "194J",
      title: "Fees for Professional or Technical Services",
      rateTechnicalOrCallCenter: 2,
      rateProfessional: 10,
      threshold: 50000,
      notes: "10% for professional services; 2% for fees for technical services (FTS) and call centre operators.",
    },
    {
      code: "194I_Land",
      title: "Rent on Land, Building or Furniture",
      rate: 10,
      monthlyThreshold: 50000,
      notes: "10% when rent exceeds ₹50,000 for a month or part of a month.",
    },
    {
      code: "194I_Plant",
      title: "Rent on Plant, Machinery or Equipment",
      rate: 2,
      monthlyThreshold: 50000,
      notes: "2% on lease/hire charges of plant, machinery and equipment.",
    },
    {
      code: "194H",
      title: "Commission or Brokerage",
      rate: 2, // Reduced from 5% to 2% in Finance (No. 2) Act 2024 effective 01-Oct-2024
      threshold: 20000,
      notes: "2% TDS on commission or brokerage exceeding ₹20,000 a year.",
    },
    {
      code: "194DA",
      title: "Payment under Life Insurance Policy",
      rate: 2,
      threshold: 100000,
      notes: "2% on the net taxable income component (payout minus total premiums paid); cut from 5% from 1 October 2024 by Finance (No. 2) Act 2024.",
    },
    {
      code: "194M",
      title: "Payments by Individuals/HUFs for Contract / Commission / Professional Fees",
      rate: 2,
      annualThreshold: 5000000,
      notes: "2% on aggregate payments exceeding ₹50,00,000 in a financial year by non-audited individuals; cut from 5% from 1 October 2024 by Finance (No. 2) Act 2024.",
    },
  ],
};

export const ADVANCE_TAX_SCHEDULE = {
  governingSections: "Sections 208, 209, 210, 211, 234B & 234C",
  minimumTaxThreshold: 10000, // Mandatory if net tax liability after TDS is ₹10,000 or more
  installmentsRegular: [
    { installmentNumber: 1, dueDate: "15th June", cumulativePercentage: 15 },
    { installmentNumber: 2, dueDate: "15th September", cumulativePercentage: 45 },
    { installmentNumber: 3, dueDate: "15th December", cumulativePercentage: 75 },
    { installmentNumber: 4, dueDate: "15th March", cumulativePercentage: 100 },
  ],
  installmentsPresumptive44AD_44ADA: [
    { installmentNumber: 1, dueDate: "15th March", cumulativePercentage: 100 },
  ],
  interestSection234C: {
    monthlyRate: 0.01, // 1% per month for shortfall in quarterly installments
  },
  interestSection234B: {
    monthlyRate: 0.01, // 1% per month if advance tax paid < 90% of assessed tax
  },
};

export const PRESUMPTIVE_TAX_RULES = {
  section44ADA: {
    title: "Presumptive Taxation for Professionals (Section 44ADA)",
    applicableProfessions: [
      "Legal",
      "Medical",
      "Engineering",
      "Architectural",
      "Accountancy",
      "Technical Consultancy",
      "Interior Decoration",
      "IT / Software Services",
      "Freelancers & Content Creators",
    ],
    standardLimit: 5000000, // ₹50 Lakhs
    enhancedLimitDigital: 7500000, // ₹75 Lakhs if cash receipts <= 5%
    minimumDeemedProfitRate: 0.50, // 50% of gross receipts deemed as net taxable income
  },
  section44AD: {
    title: "Presumptive Taxation for Small Businesses (Section 44AD)",
    standardLimit: 20000000, // ₹2 Crores
    enhancedLimitDigital: 30000000, // ₹3 Crores if cash receipts <= 5%
    deemedProfitRateDigital: 0.06, // 6% on digital / banking receipts
    deemedProfitRateCash: 0.08, // 8% on cash receipts
  },
};

