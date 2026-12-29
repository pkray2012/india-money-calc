/**
 * Recurring Deposit (RD) calculation engine for India.
 *
 * Implements:
 * 1. Bank RD: Indian Banks' Association (IBA) quarterly compounding on monthly deposits.
 * 2. Post Office RD: 5-year fixed tenure, quarterly compounding, statutory small savings rate.
 * 3. Section 194A TDS threshold alerting (₹50,000 general, ₹1,00,000 senior citizens).
 */

import { round2 } from "./emi.js";

export interface RdInput {
  /** Monthly instalment in rupees. */
  monthlyDeposit: number;
  /** Annual interest rate in percent. */
  annualRate: number;
  /** Tenure in months (e.g. 6, 12, 24, 36, 60, 120). */
  months: number;
  /** Whether the depositor is a senior citizen (60+ years). */
  isSeniorCitizen?: boolean;
  /** Institution convention: 'bank' (IBA standard) or 'post-office' (5-year sovereign). */
  convention?: "bank" | "post-office";
}

export interface RdYearRow {
  year: number;
  monthsCount: number;
  depositedThisYear: number;
  totalDepositedToDate: number;
  interestEarnedThisYear: number;
  cumulativeInterest: number;
  closingBalance: number;
}

export interface RdResult {
  monthlyDeposit: number;
  totalDeposited: number;
  totalInterest: number;
  maturityValue: number;
  months: number;
  annualRate: number;
  convention: "bank" | "post-office";
  /** Annual interest earned in a full year (for TDS assessment). */
  annualInterestEstimated: number;
  /** Whether annual interest exceeds Section 194A TDS threshold. */
  tdsThresholdExceeded: boolean;
  tdsThreshold: number;
  yearly: RdYearRow[];
}

function safe(val: number, max = 100_000_000): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(Math.max(0, val), max);
}

/**
 * Calculates Indian Bank Recurring Deposit using the IBA convention:
 * Each monthly deposit P compounds quarterly for its remaining tenure:
 *
 *   Maturity = SUM_{m=1..N} [ P * (1 + i)^((N - m + 1) / 3) ]
 *
 * where i = annualRate / 400 (quarterly rate), and tenure is N months.
 */
export function calculateRd(input: RdInput): RdResult {
  const monthlyDeposit = safe(input.monthlyDeposit, 10_000_000);
  const annualRate = safe(input.annualRate, 50);
  const convention = input.convention ?? "bank";
  const months = convention === "post-office" ? 60 : Math.min(Math.max(3, Math.round(input.months || 12)), 120);
  const isSenior = Boolean(input.isSeniorCitizen);

  const totalDeposited = round2(monthlyDeposit * months);

  if (annualRate <= 0 || monthlyDeposit <= 0 || months <= 0) {
    return {
      monthlyDeposit,
      totalDeposited,
      totalInterest: 0,
      maturityValue: totalDeposited,
      months,
      annualRate,
      convention,
      annualInterestEstimated: 0,
      tdsThresholdExceeded: false,
      tdsThreshold: isSenior ? 100000 : 50000,
      yearly: [],
    };
  }

  const i = annualRate / 400; // Quarterly compounding factor

  // Month-by-month maturity compounding sum
  let maturityExact = 0;
  for (let m = 1; m <= months; m++) {
    const remainingMonths = months - m + 1;
    const quartersRemaining = remainingMonths / 3;
    const compoundFactor = Math.pow(1 + i, quartersRemaining);
    maturityExact += monthlyDeposit * compoundFactor;
  }

  const maturityValue = round2(maturityExact);
  const totalInterest = round2(Math.max(0, maturityValue - totalDeposited));

  // Yearly progression table
  const yearly: RdYearRow[] = [];
  const totalYears = Math.ceil(months / 12);
  let cumulativeDeposited = 0;
  let previousClosingBalance = 0;

  for (let y = 1; y <= totalYears; y++) {
    const elapsedMonths = Math.min(y * 12, months);
    const monthsInThisYear = elapsedMonths - (y - 1) * 12;
    const depositedThisYear = monthlyDeposit * monthsInThisYear;
    cumulativeDeposited += depositedThisYear;

    // Balance at the end of this elapsed period:
    let balanceAtYearEnd = 0;
    for (let m = 1; m <= elapsedMonths; m++) {
      const remainingInPeriod = elapsedMonths - m + 1;
      balanceAtYearEnd += monthlyDeposit * Math.pow(1 + i, remainingInPeriod / 3);
    }
    const closingBalance = round2(balanceAtYearEnd);
    const interestEarnedThisYear = round2(closingBalance - previousClosingBalance - depositedThisYear);
    const cumulativeInterest = round2(closingBalance - cumulativeDeposited);

    yearly.push({
      year: y,
      monthsCount: elapsedMonths,
      depositedThisYear,
      totalDepositedToDate: cumulativeDeposited,
      interestEarnedThisYear: Math.max(0, interestEarnedThisYear),
      cumulativeInterest: Math.max(0, cumulativeInterest),
      closingBalance,
    });

    previousClosingBalance = closingBalance;
  }

  // Section 194A TDS threshold: ₹50,000 for general citizens, ₹1,00,000 for senior citizens
  const tdsThreshold = isSenior ? 100000 : 50000;
  // Estimated annual interest (average over tenure)
  const annualInterestEstimated = months > 0 ? round2((totalInterest / months) * 12) : 0;
  const tdsThresholdExceeded = convention === "bank" && annualInterestEstimated > tdsThreshold;

  return {
    monthlyDeposit,
    totalDeposited,
    totalInterest,
    maturityValue,
    months,
    annualRate,
    convention,
    annualInterestEstimated,
    tdsThresholdExceeded,
    tdsThreshold,
    yearly,
  };
}
