/**
 * Government Small Savings Schemes calculation engines for India:
 *  - Sukanya Samriddhi Yojana (SSY)
 *  - Senior Citizen Savings Scheme (SCSS)
 *  - Post Office Monthly Income Scheme (POMIS)
 *
 * Implements statutory rules announced by the Ministry of Finance (DEA)
 * and Department of Posts. Rates are user-editable and default to the latest
 * officially notified circular rates.
 */

import { round2 } from "./emi.js";
import { TDS_194A } from "../rules/tax-rules.js";

function safe(val: number, max = 100_000_000): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(Math.max(0, val), max);
}

// ---------------------------------------------------------------------------
// Sukanya Samriddhi Yojana (SSY)
// ---------------------------------------------------------------------------

export interface SsyInput {
  /** Annual deposit in rupees (min ₹250, max ₹1,50,000). */
  annualDeposit: number;
  /** Annual sovereign interest rate in percent (default 8.20%). */
  annualRate?: number;
  /** Age of girl child at account opening (0 to 10 years). Default 1. */
  girlAgeAtOpening?: number;
}

export interface SsyYearRow {
  year: number;
  girlAge: number;
  openingBalance: number;
  depositedThisYear: number;
  totalDepositedToDate: number;
  interestEarned: number;
  closingBalance: number;
  note?: string;
}

export interface SsyResult {
  annualDeposit: number;
  annualRate: number;
  totalInvested: number;
  totalInterest: number;
  maturityValue: number;
  depositPeriodYears: number;
  maturityPeriodYears: number;
  girlAgeAtOpening: number;
  girlAgeAtMaturity: number;
  yearly: SsyYearRow[];
}

export function calculateSukanyaSamriddhi(input: SsyInput): SsyResult {
  const deposit = safe(input.annualDeposit, 150_000);
  const annualRate = safe(input.annualRate ?? 8.2, 50);
  const girlAge = Math.min(Math.max(0, Math.round(input.girlAgeAtOpening ?? 1)), 10);

  const depositYears = 15;
  const maturityYears = 21;

  if (deposit <= 0 || annualRate <= 0) {
    return {
      annualDeposit: deposit,
      annualRate,
      totalInvested: deposit * depositYears,
      totalInterest: 0,
      maturityValue: deposit * depositYears,
      depositPeriodYears: depositYears,
      maturityPeriodYears: maturityYears,
      girlAgeAtOpening: girlAge,
      girlAgeAtMaturity: girlAge + maturityYears,
      yearly: [],
    };
  }

  let balance = 0;
  let totalDeposited = 0;
  const yearly: SsyYearRow[] = [];

  for (let y = 1; y <= maturityYears; y++) {
    const currentAge = girlAge + y;
    const openingBalance = round2(balance);
    const depositedThisYear = y <= depositYears ? deposit : 0;
    totalDeposited += depositedThisYear;

    // Compound interest on (openingBalance + current year deposit)
    const baseForInterest = openingBalance + depositedThisYear;
    const interest = round2(baseForInterest * (annualRate / 100));
    balance = round2(baseForInterest + interest);

    let note: string | undefined;
    if (y === depositYears) {
      note = "Final statutory deposit year";
    } else if (currentAge === 18) {
      note = "Eligible for 50% partial withdrawal for higher education";
    } else if (y === maturityYears) {
      note = "Account reaches full 21-year maturity";
    }

    yearly.push({
      year: y,
      girlAge: currentAge,
      openingBalance,
      depositedThisYear,
      totalDepositedToDate: totalDeposited,
      interestEarned: interest,
      closingBalance: balance,
      note,
    });
  }

  const maturityValue = round2(balance);
  const totalInvested = round2(totalDeposited);
  const totalInterest = round2(Math.max(0, maturityValue - totalInvested));

  return {
    annualDeposit: deposit,
    annualRate,
    totalInvested,
    totalInterest,
    maturityValue,
    depositPeriodYears: depositYears,
    maturityPeriodYears: maturityYears,
    girlAgeAtOpening: girlAge,
    girlAgeAtMaturity: girlAge + maturityYears,
    yearly,
  };
}

// ---------------------------------------------------------------------------
// Senior Citizen Savings Scheme (SCSS)
// ---------------------------------------------------------------------------

export interface ScssInput {
  /** Deposit in rupees (min ₹1,000, max ₹30,00,000). */
  deposit: number;
  /** Annual interest rate in percent (default 8.20%). */
  annualRate?: number;
  /** Tenure in years (5 years standard, or 8 years with 3-year extension). */
  tenureYears?: 5 | 8;
}

export interface ScssQuarterRow {
  quarter: number;
  year: number;
  payoutAmount: number;
  cumulativeInterest: number;
  payoutDateLabel: string;
}

export interface ScssResult {
  deposit: number;
  annualRate: number;
  tenureYears: number;
  quarterlyPayout: number;
  annualInterest: number;
  totalInterest: number;
  maturityValue: number;
  isTdsApplicable: boolean;
  tdsThreshold: number;
  schedule: ScssQuarterRow[];
}

export function calculateScss(input: ScssInput): ScssResult {
  const deposit = safe(input.deposit, 3_000_000);
  const annualRate = safe(input.annualRate ?? 8.2, 50);
  const tenureYears = input.tenureYears === 8 ? 8 : 5;

  const totalQuarters = tenureYears * 4;
  const quarterlyPayout = round2((deposit * (annualRate / 100)) / 4);
  const annualInterest = round2(quarterlyPayout * 4);
  const totalInterest = round2(quarterlyPayout * totalQuarters);

  const quarterDates = ["1 Apr", "1 Jul", "1 Oct", "1 Jan"];
  const schedule: ScssQuarterRow[] = [];
  let cumulative = 0;

  for (let q = 1; q <= totalQuarters; q++) {
    cumulative = round2(cumulative + quarterlyPayout);
    const dateIdx = (q - 1) % 4;
    const yearIdx = Math.ceil(q / 4);
    schedule.push({
      quarter: q,
      year: yearIdx,
      payoutAmount: quarterlyPayout,
      cumulativeInterest: cumulative,
      payoutDateLabel: `${quarterDates[dateIdx]} (Year ${yearIdx})`,
    });
  }

  // Section 194A threshold for senior citizens, per financial year
  const tdsThreshold = TDS_194A.thresholdSenior;
  const isTdsApplicable = annualInterest > tdsThreshold;

  return {
    deposit: round2(deposit),
    annualRate,
    tenureYears,
    quarterlyPayout,
    annualInterest,
    totalInterest,
    maturityValue: round2(deposit),
    isTdsApplicable,
    tdsThreshold,
    schedule,
  };
}

// ---------------------------------------------------------------------------
// Post Office Monthly Income Scheme (POMIS)
// ---------------------------------------------------------------------------

export interface PomisInput {
  /** Deposit in rupees (min ₹1,000, max ₹9L Single, ₹15L Joint). */
  deposit: number;
  /** Account type: 'single' (₹9L limit) or 'joint' (₹15L limit). */
  accountType?: "single" | "joint";
  /** Annual interest rate in percent (default 7.40%). */
  annualRate?: number;
}

export interface PomisYearRow {
  year: number;
  monthlyPayout: number;
  annualPayout: number;
  cumulativeInterest: number;
  refundIfPrematureClosed: number;
}

export interface PomisResult {
  deposit: number;
  accountType: "single" | "joint";
  annualRate: number;
  tenureYears: number;
  monthlyPayout: number;
  annualInterest: number;
  totalInterest: number;
  maturityValue: number;
  prematurePenalty1To3Years: number;
  prematurePenalty3To5Years: number;
  yearly: PomisYearRow[];
}

export function calculatePostOfficeMis(input: PomisInput): PomisResult {
  const accountType = input.accountType ?? "single";
  const maxLimit = accountType === "joint" ? 1_500_000 : 900_000;
  const deposit = safe(input.deposit, maxLimit);
  const annualRate = safe(input.annualRate ?? 7.4, 50);
  const tenureYears = 5;

  const monthlyPayout = round2((deposit * (annualRate / 100)) / 12);
  const annualInterest = round2(monthlyPayout * 12);
  const totalInterest = round2(monthlyPayout * 60);

  // Premature encashment deductions: 2% between 1-3 yrs, 1% between 3-5 yrs
  const prematurePenalty1To3Years = round2(deposit * 0.02);
  const prematurePenalty3To5Years = round2(deposit * 0.01);

  const yearly: PomisYearRow[] = [];
  let cumulative = 0;

  for (let y = 1; y <= tenureYears; y++) {
    cumulative = round2(cumulative + annualInterest);
    // Refund if closed during this year
    let refund = deposit;
    if (y <= 3) {
      refund = round2(deposit - prematurePenalty1To3Years);
    } else if (y < 5) {
      refund = round2(deposit - prematurePenalty3To5Years);
    } else {
      refund = deposit;
    }

    yearly.push({
      year: y,
      monthlyPayout,
      annualPayout: annualInterest,
      cumulativeInterest: cumulative,
      refundIfPrematureClosed: refund,
    });
  }

  return {
    deposit: round2(deposit),
    accountType,
    annualRate,
    tenureYears,
    monthlyPayout,
    annualInterest,
    totalInterest,
    maturityValue: round2(deposit),
    prematurePenalty1To3Years,
    prematurePenalty3To5Years,
    yearly,
  };
}
