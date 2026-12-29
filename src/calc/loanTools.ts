/**
 * Loan tools: home/any loan balance transfer and used car loans.
 *
 * Everything is built on the reducing-balance engine in ./emi, so the EMIs
 * and schedules here agree with every other loan calculator in this library.
 */
import {
  calculateLoan,
  calculateWithDownPayment,
  clamp,
  MAX_SCHEDULE_MONTHS,
  monthlyRate,
  round2,
  toYearly,
  type DownPaymentResult,
  type ScheduleRow,
  type YearRow,
} from "./emi.js";
import type { LoanProduct, LoanRateRecord } from "../types/rate-records.js";

/* ------------------------------------------------------------------ */
/* Fixed-EMI schedule                                                  */
/* ------------------------------------------------------------------ */

export interface FixedEmiResult {
  ok: boolean;
  months: number;
  totalInterest: number;
  totalPayment: number;
  schedule: ScheduleRow[];
  yearly: YearRow[];
}

/**
 * Runs a fixed EMI against a balance at a given rate until the loan clears.
 * The last instalment is whatever is left (balance + that month's interest).
 * `ok` is false when the EMI does not cover the first month's interest, so
 * the loan would never close.
 */
export function fixedEmiSchedule(principal: number, annualRate: number, emi: number): FixedEmiResult {
  const balance0 = Number.isFinite(principal) ? Math.max(0, principal) : 0;
  const instalment = Number.isFinite(emi) ? Math.max(0, emi) : 0;
  const r = monthlyRate(Number.isFinite(annualRate) ? Math.max(0, annualRate) : 0);
  const empty: FixedEmiResult = { ok: false, months: 0, totalInterest: 0, totalPayment: 0, schedule: [], yearly: [] };
  if (balance0 <= 0 || instalment <= 0) return empty;
  if (instalment <= round2(balance0 * r)) return empty;

  const schedule: ScheduleRow[] = [];
  let balance = round2(balance0);
  let totalInterest = 0;
  let totalPayment = 0;
  for (let m = 1; m <= MAX_SCHEDULE_MONTHS && balance > 0; m++) {
    const interest = round2(balance * r);
    let paid = instalment;
    let principalPaid = round2(instalment - interest);
    if (principalPaid >= balance) {
      principalPaid = balance;
      paid = round2(balance + interest);
    }
    const closing = round2(balance - principalPaid);
    schedule.push({
      month: m,
      openingBalance: balance,
      emi: paid,
      principalPaid,
      interestPaid: interest,
      closingBalance: closing <= 0 ? 0 : closing,
    });
    totalInterest = round2(totalInterest + interest);
    totalPayment = round2(totalPayment + paid);
    balance = closing <= 0 ? 0 : closing;
  }
  return {
    ok: balance <= 0,
    months: schedule.length,
    totalInterest,
    totalPayment,
    schedule,
    yearly: toYearly(schedule),
  };
}

/* ------------------------------------------------------------------ */
/* Balance transfer                                                    */
/* ------------------------------------------------------------------ */

export type TransferMode = "emi" | "tenure";

export interface BalanceTransferInput {
  /** Principal outstanding on the current loan today. */
  outstanding: number;
  /** Current annual rate, percent. */
  currentRate: number;
  /** Months left on the current loan. */
  remainingMonths: number;
  /** New lender's annual rate, percent. */
  newRate: number;
  /** New tenure in months ("emi" mode). Zero or missing = same as remaining. */
  newMonths?: number;
  /**
   * "emi": take a new loan over newMonths, so the EMI changes.
   * "tenure": keep paying the old EMI at the new rate, so the loan ends sooner.
   */
  mode?: TransferMode;
  /** New lender's processing fee as a percentage of the amount transferred. */
  processingFeePercent?: number;
  /** Optional rupee cap on the processing fee. Zero = no cap. */
  processingFeeCap?: number;
  /** Legal, valuation, MOD/registration and other one-time costs, rupees. */
  otherCosts?: number;
  /** Any foreclosure charge the old lender levies, rupees. */
  foreclosureCharge?: number;
}

export interface BalanceTransferResult {
  ok: boolean;
  error?: string;
  mode: TransferMode;
  outstanding: number;
  oldEmi: number;
  oldMonths: number;
  oldInterest: number;
  newEmi: number;
  newMonths: number;
  newInterest: number;
  /** Positive when the new EMI is lower. */
  emiChange: number;
  /** Months the loan closes earlier (negative = later). */
  monthsSaved: number;
  processingFee: number;
  otherCosts: number;
  foreclosureCharge: number;
  totalCosts: number;
  /** Old interest minus new interest. Negative means the switch costs more interest. */
  interestSaved: number;
  /** Interest saved minus all switching costs. */
  netSaving: number;
  /**
   * First month from which the cumulative interest saved stays at or above
   * the switching costs. Null when the switch never pays for itself.
   */
  breakEvenMonth: number | null;
  /** Cumulative interest saved minus costs, month by month. */
  cumulativeNet: number[];
  newSchedule: ScheduleRow[];
  newYearly: YearRow[];
}

export function processingFeeAmount(amount: number, percent: number, cap = 0): number {
  const base = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const pct = Math.max(0, Number.isFinite(percent) ? percent : 0);
  const fee = (base * pct) / 100;
  const c = Number.isFinite(cap) ? cap : 0;
  return round2(c > 0 ? Math.min(fee, c) : fee);
}

/**
 * Compares staying with the current lender against moving the outstanding
 * balance to a new lender. Switching costs are paid upfront from your own
 * pocket (not added to the loan), and both rates are held fixed.
 *
 * Break-even: if you closed both loans in month m, you would have paid
 * (interest to date + principal) on either side, so the difference is just
 * cumulative interest saved minus the switching costs.
 */
export function calculateBalanceTransfer(input: BalanceTransferInput): BalanceTransferResult {
  const outstanding = Number.isFinite(input.outstanding) ? Math.max(0, input.outstanding) : 0;
  const currentRate = Number.isFinite(input.currentRate) ? Math.max(0, input.currentRate) : 0;
  const newRate = Number.isFinite(input.newRate) ? Math.max(0, input.newRate) : 0;
  const remaining = clamp(Math.round(input.remainingMonths || 0), 0, MAX_SCHEDULE_MONTHS);
  const requestedNew = Math.round(input.newMonths || 0);
  const newMonthsInput = clamp(requestedNew > 0 ? requestedNew : remaining, 0, MAX_SCHEDULE_MONTHS);
  const mode: TransferMode = input.mode === "tenure" ? "tenure" : "emi";

  const processingFee = processingFeeAmount(outstanding, input.processingFeePercent ?? 0, input.processingFeeCap ?? 0);
  const otherCosts = round2(Math.max(0, input.otherCosts || 0));
  const foreclosureCharge = round2(Math.max(0, input.foreclosureCharge || 0));
  const totalCosts = round2(processingFee + otherCosts + foreclosureCharge);

  const empty: BalanceTransferResult = {
    ok: false,
    mode,
    outstanding: round2(outstanding),
    oldEmi: 0,
    oldMonths: 0,
    oldInterest: 0,
    newEmi: 0,
    newMonths: 0,
    newInterest: 0,
    emiChange: 0,
    monthsSaved: 0,
    processingFee,
    otherCosts,
    foreclosureCharge,
    totalCosts,
    interestSaved: 0,
    netSaving: 0,
    breakEvenMonth: null,
    cumulativeNet: [],
    newSchedule: [],
    newYearly: [],
  };

  if (outstanding <= 0 || remaining <= 0) {
    return { ...empty, error: "Enter the outstanding amount and the months left on the loan." };
  }

  const old = calculateLoan({ principal: outstanding, annualRate: currentRate, months: remaining });

  let newEmi: number;
  let newMonths: number;
  let newInterest: number;
  let newSchedule: ScheduleRow[];
  let newYearly: YearRow[];

  if (mode === "tenure") {
    const run = fixedEmiSchedule(outstanding, newRate, old.emi);
    if (!run.ok) {
      return {
        ...empty,
        oldEmi: old.emi,
        oldMonths: old.months,
        oldInterest: old.totalInterest,
        error: "At the new rate your current EMI does not cover the interest, so keeping the same EMI cannot work.",
      };
    }
    newEmi = old.emi;
    newMonths = run.months;
    newInterest = run.totalInterest;
    newSchedule = run.schedule;
    newYearly = run.yearly;
  } else {
    if (newMonthsInput <= 0) return { ...empty, error: "Enter the new tenure." };
    const loan = calculateLoan({ principal: outstanding, annualRate: newRate, months: newMonthsInput });
    newEmi = loan.emi;
    newMonths = loan.months;
    newInterest = loan.totalInterest;
    newSchedule = loan.schedule;
    newYearly = loan.yearly;
  }

  const interestSaved = round2(old.totalInterest - newInterest);
  const netSaving = round2(interestSaved - totalCosts);

  // Cumulative (old interest - new interest) - costs, for each month either loan runs.
  const horizon = Math.max(old.schedule.length, newSchedule.length);
  const cumulativeNet: number[] = [];
  let cumOld = 0;
  let cumNew = 0;
  for (let i = 0; i < horizon; i++) {
    cumOld += old.schedule[i]?.interestPaid ?? 0;
    cumNew += newSchedule[i]?.interestPaid ?? 0;
    cumulativeNet.push(round2(cumOld - cumNew - totalCosts));
  }

  let breakEvenMonth: number | null = null;
  if (netSaving > 0 && horizon > 0) {
    // The last month at which the position is still below zero; break-even is the month after.
    let lastNegative = -1;
    for (let i = cumulativeNet.length - 1; i >= 0; i--) {
      if (cumulativeNet[i] < 0) {
        lastNegative = i;
        break;
      }
    }
    breakEvenMonth = lastNegative + 2; // index -> month number, then the following month
    if (lastNegative === -1) breakEvenMonth = totalCosts > 0 ? 1 : 0;
  }

  return {
    ok: true,
    mode,
    outstanding: round2(outstanding),
    oldEmi: old.emi,
    oldMonths: old.months,
    oldInterest: old.totalInterest,
    newEmi,
    newMonths,
    newInterest,
    emiChange: round2(old.emi - newEmi),
    monthsSaved: old.months - newMonths,
    processingFee,
    otherCosts,
    foreclosureCharge,
    totalCosts,
    interestSaved,
    netSaving,
    breakEvenMonth,
    cumulativeNet,
    newSchedule,
    newYearly,
  };
}

/* ------------------------------------------------------------------ */
/* Used car loan                                                       */
/* ------------------------------------------------------------------ */

export interface UsedCarLoanInput {
  carPrice: number;
  /** Age of the car today, in years. */
  carAgeYears: number;
  downPayment: number;
  annualRate: number;
  months: number;
}

export interface UsedCarLoanResult extends DownPaymentResult {
  carAgeYears: number;
  /** Age of the car when the last EMI is paid, in years (one decimal). */
  carAgeAtEnd: number;
  /** Financed amount as a share of the car price, percent. */
  fundedPercent: number;
}

/** A used car loan is a normal reducing-balance loan on price minus down payment. */
export function calculateUsedCarLoan(input: UsedCarLoanInput): UsedCarLoanResult {
  const loan = calculateWithDownPayment({
    price: input.carPrice,
    downPayment: input.downPayment,
    annualRate: input.annualRate,
    months: input.months,
  });
  const age = Number.isFinite(input.carAgeYears) ? Math.max(0, input.carAgeYears) : 0;
  return {
    ...loan,
    carAgeYears: age,
    carAgeAtEnd: Math.round((age + loan.months / 12) * 10) / 10,
    fundedPercent: loan.price > 0 ? round2((loan.financedAmount / loan.price) * 100) : 0,
  };
}

/**
 * The lowest published starting rate for a product among records that are
 * genuine card rates. Records that only disclose rates charged in a past
 * period (`realisedPeriod`) are skipped, because they are not an offer.
 * Ties go to the earlier record. Returns null when there is nothing to show.
 */
export function lowestVerifiedRate(
  records: LoanRateRecord[],
  product: LoanProduct,
): LoanRateRecord | null {
  let best: LoanRateRecord | null = null;
  for (const r of records) {
    if (r.product !== product || r.realisedPeriod) continue;
    if (!Number.isFinite(r.startingRate) || r.startingRate <= 0) continue;
    if (!best || r.startingRate < best.startingRate) best = r;
  }
  return best;
}
