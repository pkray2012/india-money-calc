/**
 * Savings account interest, the way Indian banks work it out.
 *
 * Rules (RBI Master Direction - Interest Rate on Deposits, 2025):
 *  - Interest is calculated on the daily closing balance ("daily product").
 *  - It is credited at least quarterly; some banks credit monthly. Interest
 *    only compounds when it is credited, so between credits the balance that
 *    earns interest is what you put in.
 *  - Banks may pay different rates on different balance bands. Two styles
 *    exist and each bank says which it uses:
 *      "tiered" - each part of the balance earns its own band's rate
 *                 (2.70% on the first ₹1 lakh, 3% on the part above);
 *      "whole"  - the whole balance earns the rate of the band it falls in.
 *
 * Simplifications:
 *  - A month's balance is treated as constant (the month's average balance),
 *    and a month is 1/12 of a year. With a constant daily balance this gives
 *    the same result as the daily product to within a rupee or two.
 *  - Rates stay as entered for the whole period.
 *
 * Tax (Income-tax Act; Chapter VI-A deductions, old regime only):
 *  - Below 60: savings interest is deductible up to ₹10,000 a year
 *    (Section 80TTA).
 *  - 60 and above: interest on all deposits, including FDs, is deductible up
 *    to ₹50,000 a year (Section 80TTB). The calculator applies it to the
 *    savings interest alone and says that FD interest shares the limit.
 *  - New regime: neither deduction is available.
 *  - Banks do not deduct TDS on savings account interest; it is still
 *    taxable and has to be declared in the return.
 */

export type SlabStyle = "tiered" | "whole";
export type CreditFrequency = "monthly" | "quarterly" | "half-yearly";

export interface RateSlab {
  /** Lower bound of the band in rupees, inclusive. */
  from: number;
  /** Upper bound in rupees, inclusive; null for no upper limit. */
  to: number | null;
  /** Annual rate in percent. */
  rate: number;
}

export interface SavingsInterestInput {
  slabs: RateSlab[];
  slabStyle: SlabStyle;
  creditFrequency: CreditFrequency;
  /** One balance per month, in rupees, before any interest credited by this calculation. */
  monthlyBalances: number[];
  ageGroup: "below60" | "senior";
  regime: "new" | "old";
}

export interface CreditRow {
  /** 1-based index of the credit period. */
  period: number;
  /** Months covered, e.g. "Months 1-3". */
  label: string;
  interest: number;
  /** Balance after the credit, including all interest credited so far. */
  balanceAfter: number;
}

export interface SavingsInterestResult {
  totalInterest: number;
  months: number;
  averageBalance: number;
  /** Total interest as an annual rate on the average balance. */
  effectiveAnnualYield: number;
  credits: CreditRow[];
  /** Interest earned in each 12-month block (the last may be shorter). */
  yearlyInterest: number[];
  deductionSection: "80TTA" | "80TTB" | null;
  deduction: number;
  taxableInterest: number;
}

export const SAVINGS_TAX_LIMITS = {
  /** Section 80TTA, individuals below 60, savings interest only. */
  section80TTA: 10000,
  /** Section 80TTB, resident senior citizens, interest on all deposits. */
  section80TTB: 50000,
} as const;

const PERIOD_MONTHS: Record<CreditFrequency, number> = {
  monthly: 1,
  quarterly: 3,
  "half-yearly": 6,
};

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function clean(v: number): number {
  return Number.isFinite(v) ? Math.max(0, v) : 0;
}

/** Sorted, valid slabs; a missing first band from ₹0 is not invented. */
function normaliseSlabs(slabs: RateSlab[]): RateSlab[] {
  return slabs
    .filter(
      (s) => Number.isFinite(s.from) && Number.isFinite(s.rate) && s.rate >= 0,
    )
    .map((s) => ({
      from: Math.max(0, s.from),
      to: s.to === null || !Number.isFinite(s.to) ? null : s.to,
      rate: s.rate,
    }))
    .sort((a, b) => a.from - b.from);
}

/**
 * The band a balance falls in. Banks write bands as "up to ₹1 lakh" then
 * "above ₹1 lakh", so a balance exactly on a limit belongs to the lower band:
 * the first band whose upper limit covers the balance.
 */
export function slabFor(
  balance: number,
  slabs: RateSlab[],
): RateSlab | undefined {
  const sorted = normaliseSlabs(slabs);
  return (
    sorted.find((s) => s.to === null || balance <= s.to) ??
    sorted[sorted.length - 1]
  );
}

/**
 * Annual interest on a balance, as if held for a full year at these slabs
 * (no compounding). Used for per-month interest and for comparing banks.
 */
export function annualInterestOn(
  balance: number,
  slabs: RateSlab[],
  style: SlabStyle,
): number {
  const b = clean(balance);
  const sorted = normaliseSlabs(slabs);
  if (!sorted.length || b === 0) return 0;
  if (style === "whole") {
    const s = slabFor(b, sorted);
    return s ? (b * s.rate) / 100 : 0;
  }
  // Tiered: each band earns on its own slice of the balance. A band ends at
  // its upper limit ("up to ₹1 lakh") and the next band covers everything
  // above that, so ₹2 lakh is ₹1 lakh at the first rate and ₹1 lakh at the next.
  let interest = 0;
  let lower = 0;
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[i + 1];
    const upper = sorted[i].to ?? (next ? next.from : Infinity);
    if (b <= lower) break;
    interest += ((Math.min(b, upper) - lower) * sorted[i].rate) / 100;
    lower = upper;
  }
  return interest;
}

/** The rate a balance effectively earns: annual interest ÷ balance. */
export function effectiveRateOn(
  balance: number,
  slabs: RateSlab[],
  style: SlabStyle,
): number {
  const b = clean(balance);
  return b > 0 ? (annualInterestOn(b, slabs, style) / b) * 100 : 0;
}

export function calculateSavingsInterest(
  input: SavingsInterestInput,
): SavingsInterestResult {
  const balances = input.monthlyBalances.map(clean).slice(0, 600);
  const months = balances.length;
  const step = PERIOD_MONTHS[input.creditFrequency] ?? 3;
  const slabs = normaliseSlabs(input.slabs);

  let credited = 0; // interest credited so far; it earns interest from the next period
  let pending = 0; // interest accrued in the current credit period
  let totalInterest = 0;
  const credits: CreditRow[] = [];
  const yearly: number[] = [];

  for (let m = 0; m < months; m++) {
    const balance = balances[m] + credited;
    const monthInterest =
      annualInterestOn(balance, slabs, input.slabStyle) / 12;
    pending += monthInterest;
    yearly[Math.floor(m / 12)] =
      (yearly[Math.floor(m / 12)] ?? 0) + monthInterest;

    const endOfPeriod = (m + 1) % step === 0 || m === months - 1;
    if (endOfPeriod) {
      const interest = round2(pending);
      credited = round2(credited + interest);
      totalInterest = round2(totalInterest + interest);
      const first = m - ((m % step) + 1) + 2;
      credits.push({
        period: credits.length + 1,
        label: first === m + 1 ? `Month ${m + 1}` : `Months ${first}-${m + 1}`,
        interest,
        balanceAfter: round2(balances[m] + credited),
      });
      pending = 0;
    }
  }

  const averageBalance = months
    ? balances.reduce((a, b) => a + b, 0) / months
    : 0;
  const effectiveAnnualYield =
    averageBalance > 0 && months > 0
      ? (totalInterest / averageBalance / (months / 12)) * 100
      : 0;

  const yearlyInterest = yearly.map(round2);
  let deductionSection: SavingsInterestResult["deductionSection"] = null;
  let deduction = 0;
  if (input.regime === "old") {
    deductionSection = input.ageGroup === "senior" ? "80TTB" : "80TTA";
    const cap =
      input.ageGroup === "senior"
        ? SAVINGS_TAX_LIMITS.section80TTB
        : SAVINGS_TAX_LIMITS.section80TTA;
    // The limit applies per financial year; each 12-month block gets its own.
    deduction = round2(
      yearlyInterest.reduce((sum, y) => sum + Math.min(y, cap), 0),
    );
  }

  return {
    totalInterest,
    months,
    averageBalance: round2(averageBalance),
    effectiveAnnualYield: round2(effectiveAnnualYield * 100) / 100,
    credits,
    yearlyInterest,
    deductionSection,
    deduction,
    taxableInterest: round2(Math.max(0, totalInterest - deduction)),
  };
}

/** Same balance every month. */
export function constantBalances(balance: number, months: number): number[] {
  const n = Math.min(Math.max(0, Math.round(clean(months))), 600);
  return Array.from({ length: n }, () => clean(balance));
}
