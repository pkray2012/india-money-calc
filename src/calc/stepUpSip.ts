/**
 * Step-Up (Top-Up) SIP calculation engine for Indian mutual funds.
 *
 * Simulates month-by-month investment with annual increment applied at each
 * 12-month anniversary:
 *  - Percentage Step-Up: e.g. +10% every year
 *  - Fixed Rupee Step-Up: e.g. +₹1,000 every year
 *
 * Uses the Indian standard annuity-due convention: money is invested at the
 * start of each month and earns that month's compounding return.
 */

import { round2 } from "./emi.js";

export interface StepUpSipInput {
  /** Initial monthly instalment in rupees. */
  monthlyInvestment: number;
  /** Expected annualized return in percent. */
  expectedReturn: number;
  /** Total investment horizon in years. */
  years: number;
  /** Step-up mode: percentage increment or fixed rupee increment. */
  stepUpType: "percent" | "fixed";
  /** Percentage (e.g. 10) or rupee amount (e.g. 1000) added every year. */
  stepUpValue: number;
}

export interface StepUpYearRow {
  year: number;
  monthlyInstalment: number;
  investedThisYear: number;
  investedToDate: number;
  yearEndValue: number;
  cumulativeGain: number;
}

export interface StepUpSipResult {
  initialMonthlyInvestment: number;
  finalMonthlyInvestment: number;
  totalInvested: number;
  estimatedGain: number;
  estimatedCorpus: number;
  years: number;
  totalMonths: number;
  stepUpType: "percent" | "fixed";
  stepUpValue: number;
  yearly: StepUpYearRow[];
}

function safe(val: number, max = 100_000_000): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(Math.max(0, val), max);
}

export function calculateStepUpSip(input: StepUpSipInput): StepUpSipResult {
  const initial = safe(input.monthlyInvestment, 10_000_000);
  const expectedReturn = safe(input.expectedReturn, 100);
  const years = Math.min(Math.max(1, Math.round(input.years || 1)), 50);
  const stepUpType = input.stepUpType ?? "percent";
  const stepUpValue = safe(input.stepUpValue, stepUpType === "percent" ? 100 : 1_000_000);

  const totalMonths = years * 12;
  const monthlyRate = expectedReturn / 12 / 100;

  if (initial <= 0 || years <= 0) {
    return {
      initialMonthlyInvestment: 0,
      finalMonthlyInvestment: 0,
      totalInvested: 0,
      estimatedGain: 0,
      estimatedCorpus: 0,
      years,
      totalMonths,
      stepUpType,
      stepUpValue,
      yearly: [],
    };
  }

  let balance = 0;
  let totalInvested = 0;
  let currentInstalment = initial;
  const yearly: StepUpYearRow[] = [];
  let yearInvested = 0;

  for (let m = 1; m <= totalMonths; m++) {
    // Step up at each anniversary (month 13, 25, 37...), before the month's instalment
    if (m > 1 && (m - 1) % 12 === 0) {
      if (stepUpType === "percent") {
        currentInstalment = round2(currentInstalment * (1 + stepUpValue / 100));
      } else {
        currentInstalment = round2(currentInstalment + stepUpValue);
      }
    }

    // Annuity-due: credited at start of month, earns return for that month
    balance = (balance + currentInstalment) * (1 + monthlyRate);
    totalInvested += currentInstalment;
    yearInvested += currentInstalment;

    if (m % 12 === 0 || m === totalMonths) {
      const yearIndex = Math.ceil(m / 12);
      const roundedBalance = round2(balance);
      const roundedInvested = round2(totalInvested);

      yearly.push({
        year: yearIndex,
        monthlyInstalment: round2(currentInstalment),
        investedThisYear: round2(yearInvested),
        investedToDate: roundedInvested,
        yearEndValue: roundedBalance,
        cumulativeGain: round2(Math.max(0, roundedBalance - roundedInvested)),
      });

      yearInvested = 0;
    }
  }

  const finalInvested = round2(totalInvested);
  const estimatedCorpus = round2(balance);
  const estimatedGain = round2(Math.max(0, estimatedCorpus - finalInvested));

  return {
    initialMonthlyInvestment: initial,
    finalMonthlyInvestment: round2(currentInstalment),
    totalInvested: finalInvested,
    estimatedGain,
    estimatedCorpus,
    years,
    totalMonths,
    stepUpType,
    stepUpValue,
    yearly,
  };
}
