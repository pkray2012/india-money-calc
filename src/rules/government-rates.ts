/**
 * Central regulatory rate registry for Indian small savings schemes,
 * government deposit schemes, and banking benchmarks.
 *
 * Rates and rules in this file are NOT permanent constants. Small savings
 * rates are notified quarterly by the Ministry of Finance (Department of
 * Economic Affairs).
 *
 * Every scheme defines:
 *  - official rate
 *  - effective date of notification
 *  - verified date
 *  - official government source URL
 *  - statutory deposit / investment limits
 */

import { TDS_194A } from "./tax-rules.js";

export interface SchemeRateSpec {
  schemeName: string;
  rate: number;
  compoundingFrequency: "monthly" | "quarterly" | "annual" | "simple-monthly" | "simple-quarterly";
  effectiveDate: string;
  verifiedDate: string;
  sourceLabel: string;
  sourceUrl: string;
  tenureYears?: number;
  minDeposit: number;
  maxDeposit?: number;
  taxSection?: string;
  description: string;
}

/**
 * The quarter every small savings rate in this file belongs to, and the one
 * notice and date behind it. Calculators quote this, never a quarter of their own.
 * Rates for October-December 2026 were left unchanged from the July-September
 * quarter by the DEA office memorandum below.
 */
export const SMALL_SAVINGS_QUARTER = {
  label: "October–December 2026",
  fyQuarter: "Q3 FY 2026-27",
  from: "2026-10-01",
  to: "2026-12-31",
  notice:
    "Department of Economic Affairs (Budget Division) office memorandum of 30 September 2026, File No. 1/4/2019-NS",
  notifiedOn: "2026-09-30",
  sourceUrl: "https://dea.gov.in/budget-division/475",
  /** When the rates below were last checked against the notice. */
  checked: "2026-10-21",
} as const;

/** The quarter's notice as a page source, for every small savings calculator. */
export const SMALL_SAVINGS_SOURCE = {
  label: `Ministry of Finance (DEA): small savings interest rates for ${SMALL_SAVINGS_QUARTER.label} (${SMALL_SAVINGS_QUARTER.notice})`,
  url: SMALL_SAVINGS_QUARTER.sourceUrl,
  asOf: SMALL_SAVINGS_QUARTER.checked,
};

export const GOVERNMENT_RATES: Record<string, SchemeRateSpec> = {
  ssy: {
    schemeName: "Sukanya Samriddhi Account (SSY)",
    rate: 8.2,
    compoundingFrequency: "annual",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Ministry of Finance, DEA OM F.No.1/4/2019-NS",
    sourceUrl: "https://dea.gov.in",
    tenureYears: 21,
    minDeposit: 250,
    maxDeposit: 150000,
    taxSection: "Section 80C (EEE tax status: deposit, interest & maturity are 100% tax-free)",
    description: "Government of India small savings scheme for girl children up to age 10. Deposits accepted for 15 years; account matures after 21 years.",
  },
  scss: {
    schemeName: "Senior Citizen Savings Scheme (SCSS)",
    rate: 8.2,
    compoundingFrequency: "simple-quarterly",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Ministry of Finance, DEA OM F.No.1/4/2019-NS",
    sourceUrl: "https://dea.gov.in",
    tenureYears: 5,
    minDeposit: 1000,
    maxDeposit: 3000000,
    taxSection: `Section 80C (deposit); Interest taxable, with TDS under section 393 (old section 194A) above ₹${TDS_194A.thresholdSenior.toLocaleString("en-IN")} a year for seniors`,
    description: "Sovereign guaranteed retirement cash flow scheme for senior citizens aged 60+. Interest paid quarterly on 1st of April, July, October, January. Limit raised to ₹30 Lakhs in Budget 2023.",
  },
  pomis: {
    schemeName: "Post Office Monthly Income Scheme (POMIS)",
    rate: 7.4,
    compoundingFrequency: "simple-monthly",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Department of Posts, Ministry of Communications",
    sourceUrl: "https://www.indiapost.gov.in",
    tenureYears: 5,
    minDeposit: 1000,
    maxDeposit: 900000, // 1500000 for joint
    taxSection: "Interest taxable at individual slab rate (no TDS by Post Office)",
    description: "Government-guaranteed monthly income scheme. Maximum limit ₹9 Lakh for single account, ₹15 Lakh for joint account (revised in Budget 2023).",
  },
  post_office_rd: {
    schemeName: "Post Office 5-Year Recurring Deposit (PORD)",
    rate: 6.7,
    compoundingFrequency: "quarterly",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Department of Posts",
    sourceUrl: "https://www.indiapost.gov.in",
    tenureYears: 5,
    minDeposit: 100,
    description: "Fixed 5-year post office recurring deposit with quarterly compounding on monthly deposits.",
  },
  ppf: {
    schemeName: "Public Provident Fund (PPF)",
    rate: 7.1,
    compoundingFrequency: "annual",
    effectiveDate: "2020-04-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Ministry of Finance, DEA",
    sourceUrl: "https://dea.gov.in",
    tenureYears: 15,
    minDeposit: 500,
    maxDeposit: 150000,
    taxSection: "Section 80C (EEE tax status)",
    description: "15-year statutory public provident fund with annual compounding and EEE tax-free status.",
  },
  nsc: {
    schemeName: "National Savings Certificate (VIII Issue)",
    rate: 7.7,
    compoundingFrequency: "annual",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Ministry of Finance, DEA OM F.No.1/4/2019-NS",
    sourceUrl: "https://dea.gov.in",
    tenureYears: 5,
    minDeposit: 1000,
    taxSection: "Section 80C (Deposit & deemed reinvested interest Years 1–4; Year 5 taxable)",
    description: "Fixed 5-year sovereign savings certificate with annual compounding, payable at maturity. Interest for the first 4 years qualifies for Section 80C reinvestment deduction.",
  },
  kvp: {
    schemeName: "Kisan Vikas Patra (KVP)",
    rate: 7.5,
    compoundingFrequency: "annual",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Ministry of Finance, DEA Gazette Notification",
    sourceUrl: "https://dea.gov.in",
    tenureYears: 9.5833, // 115 months (9 years 7 months)
    minDeposit: 1000,
    taxSection: "Interest taxable at slab rate under Income from Other Sources (no Section 80C, no TDS)",
    description: "Sovereign guaranteed certificate scheme that doubles your invested capital in exactly 115 months (9 years 7 months) at 7.5% annual interest.",
  },
  potd_5yr: {
    schemeName: "Post Office 5-Year Time Deposit (POTD)",
    rate: 7.5,
    compoundingFrequency: "annual",
    effectiveDate: "2026-10-01",
    verifiedDate: SMALL_SAVINGS_QUARTER.checked,
    sourceLabel: "Ministry of Finance, DEA",
    sourceUrl: "https://dea.gov.in",
    tenureYears: 5,
    minDeposit: 1000,
    taxSection: "Section 80C eligible on deposit; annual interest is taxable",
    description: "5-year fixed deposit scheme with the Department of Posts, offering annual interest payouts and Section 80C tax deduction.",
  },
} as const;
