/**
 * Systematic Withdrawal Plan (SWP) calculation engine for Indian mutual funds.
 *
 * Runs a deterministic month-by-month cashflow simulation:
 *  - Deducts monthly withdrawal at start of each month
 *  - Calculates investment return on remaining balance
 *  - Tracks exact depletion month and year if withdrawals exceed growth
 *  - Supports optional annual percentage step-up (inflation-adjusted withdrawals)
 */

import { round2 } from "./emi.js";

export interface SwpInput {
  /** Initial investment corpus in rupees. */
  initialCorpus: number;
  /** Monthly withdrawal amount in rupees. */
  monthlyWithdrawal: number;
  /** Expected annual portfolio return in percent (assumption, not guaranteed). */
  expectedReturn: number;
  /** Simulation duration in years. */
  years: number;
  /** Optional annual percentage increase in monthly withdrawal (e.g. 5% inflation). */
  annualStepUpPercent?: number;
}

export interface SwpYearRow {
  year: number;
  withdrawnThisYear: number;
  totalWithdrawnToDate: number;
  closingBalance: number;
  growthThisYear: number;
}

export interface SwpResult {
  startingCorpus: number;
  monthlyWithdrawal: number;
  finalMonthlyWithdrawal: number;
  assumedAnnualReturn: number;
  totalWithdrawn: number;
  remainingCorpus: number;
  totalGrowthGenerated: number;
  yearsSimulated: number;
  isDepleted: boolean;
  /** The 1-based month index when balance reached zero, or null if sustained. */
  depletionMonth: number | null;
  depletionYear: number | null;
  yearly: SwpYearRow[];
}

function safe(val: number, max = 100_000_000_000): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(Math.max(0, val), max);
}

export function calculateSwp(input: SwpInput): SwpResult {
  const startingCorpus = safe(input.initialCorpus, 100_000_000_000);
  const initialWithdrawal = safe(input.monthlyWithdrawal, 100_000_000);
  const expectedReturn = safe(input.expectedReturn, 50);
  const years = Math.min(Math.max(1, Math.round(input.years || 1)), 50);
  const stepUp = safe(input.annualStepUpPercent ?? 0, 50);

  const totalMonths = years * 12;
  const monthlyRate = expectedReturn / 12 / 100;

  if (startingCorpus <= 0 || initialWithdrawal <= 0 || years <= 0) {
    return {
      startingCorpus,
      monthlyWithdrawal: initialWithdrawal,
      finalMonthlyWithdrawal: initialWithdrawal,
      assumedAnnualReturn: expectedReturn,
      totalWithdrawn: 0,
      remainingCorpus: startingCorpus,
      totalGrowthGenerated: 0,
      yearsSimulated: years,
      isDepleted: startingCorpus <= 0,
      depletionMonth: startingCorpus <= 0 ? 1 : null,
      depletionYear: startingCorpus <= 0 ? 1 : null,
      yearly: [],
    };
  }

  let balance = startingCorpus;
  let totalWithdrawn = 0;
  let totalGrowth = 0;
  let currentWithdrawal = initialWithdrawal;
  let isDepleted = false;
  let depletionMonth: number | null = null;
  let depletionYear: number | null = null;

  const yearly: SwpYearRow[] = [];
  let yearWithdrawn = 0;
  let yearGrowth = 0;

  for (let m = 1; m <= totalMonths; m++) {
    // Annual step-up in withdrawal amount at each 12-month anniversary
    if (m > 1 && (m - 1) % 12 === 0 && stepUp > 0 && !isDepleted) {
      currentWithdrawal = round2(currentWithdrawal * (1 + stepUp / 100));
    }

    if (!isDepleted) {
      // Withdrawal taken at start of month
      const actualWithdrawal = Math.min(balance, currentWithdrawal);
      balance -= actualWithdrawal;
      totalWithdrawn += actualWithdrawal;
      yearWithdrawn += actualWithdrawal;

      if (balance <= 0.001) {
        balance = 0;
        isDepleted = true;
        depletionMonth = m;
        depletionYear = Math.ceil(m / 12);
      } else {
        // Remaining balance earns return for the month
        const growth = balance * monthlyRate;
        balance += growth;
        totalGrowth += growth;
        yearGrowth += growth;
      }
    }

    if (m % 12 === 0 || m === totalMonths) {
      yearly.push({
        year: Math.ceil(m / 12),
        withdrawnThisYear: round2(yearWithdrawn),
        totalWithdrawnToDate: round2(totalWithdrawn),
        closingBalance: round2(balance),
        growthThisYear: round2(yearGrowth),
      });

      yearWithdrawn = 0;
      yearGrowth = 0;
    }
  }

  return {
    startingCorpus,
    monthlyWithdrawal: initialWithdrawal,
    finalMonthlyWithdrawal: round2(currentWithdrawal),
    assumedAnnualReturn: expectedReturn,
    totalWithdrawn: round2(totalWithdrawn),
    remainingCorpus: round2(balance),
    totalGrowthGenerated: round2(totalGrowth),
    yearsSimulated: years,
    isDepleted,
    depletionMonth,
    depletionYear,
    yearly,
  };
}
