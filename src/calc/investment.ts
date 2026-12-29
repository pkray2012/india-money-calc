/**
 * Deterministic investment and deposit engine: SIP, lumpsum, FD, PPF, CAGR.
 *
 * Every function here is pure and guarded: a non-finite or negative input is
 * coerced to a safe value rather than propagating NaN into the UI, and every
 * generated schedule is bounded.
 *
 * Conventions are stated on each function, because the same "SIP calculator"
 * label covers two different annuity conventions in the wild and the answers
 * differ by a full instalment's worth of growth. Show the chosen convention
 * next to the result, so a reader can reconcile a different answer elsewhere.
 */

import { round2 } from "./emi.js";

/** No retail investment horizon runs past this. Bounds every loop below. */
export const MAX_INVESTMENT_YEARS = 60;
export const MAX_INVESTMENT_MONTHS = MAX_INVESTMENT_YEARS * 12;

/** Coerce to a finite number at or above zero. */
function safe(value: number, max = Number.MAX_SAFE_INTEGER): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

function safeYears(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), MAX_INVESTMENT_YEARS);
}

function safeMonths(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, Math.round(value)), MAX_INVESTMENT_MONTHS);
}

/** Guards a computed money value before it leaves the engine. */
function money(value: number): number {
  return Number.isFinite(value) ? round2(Math.max(0, value)) : 0;
}

// ---------------------------------------------------------------------------
// SIP
// ---------------------------------------------------------------------------

export interface SipInput {
  /** Instalment in rupees, invested every month. */
  monthlyInvestment: number;
  /** Expected annual return in percent. Not a promise - an assumption. */
  expectedReturn: number;
  /** Investment period in years. */
  years: number;
  /** Annual step-up in percent, applied at each anniversary. 0 for a flat SIP. */
  annualStepUpPercent?: number;
}

export interface SipYearRow {
  year: number;
  /** Amount invested during this year alone. */
  invested: number;
  /** Cumulative amount invested by the end of this year. */
  investedToDate: number;
  /** Value at the end of this year. */
  value: number;
  /** Value minus amount invested, at the end of this year. */
  gain: number;
  /** Instalment paid during this year (rises when a step-up is set). */
  instalment: number;
}

export interface SipResult {
  investedAmount: number;
  estimatedReturns: number;
  totalValue: number;
  months: number;
  monthlyRate: number;
  yearly: SipYearRow[];
  /** The instalment paid in the final year. Equals the first when no step-up. */
  finalInstalment: number;
}

/**
 * Convention: instalments are invested at the START of each month, so the
 * first instalment earns a full month's return. This is the annuity-due form
 *
 *   FV = P x [((1 + i)^n - 1) / i] x (1 + i)
 *
 * and it matches how a SIP actually behaves: money is debited on the SIP date
 * and buys units immediately. A calculator using end-of-month timing returns a
 * slightly smaller figure; the difference is one month's growth.
 *
 * The monthly rate is the nominal annual rate divided by 12, which is the
 * convention every Indian SIP calculator uses. It is not the effective monthly
 * equivalent of the annual rate.
 *
 * The result is built from the same month-by-month simulation that produces
 * the yearly table, so the headline figure and the table can never disagree.
 */
export function calculateSip(input: SipInput): SipResult {
  const baseInstalment = safe(input.monthlyInvestment, 100_000_000);
  const expectedReturn = safe(input.expectedReturn, 100);
  const years = safeYears(input.years);
  const stepUp = safe(input.annualStepUpPercent ?? 0, 100);
  const months = Math.round(years * 12);
  const i = expectedReturn / 12 / 100;

  let balance = 0;
  let invested = 0;
  let instalment = baseInstalment;
  const yearly: SipYearRow[] = [];
  let yearInvested = 0;

  for (let m = 1; m <= months; m++) {
    // Step up at each anniversary, before the month's instalment.
    if (m > 1 && (m - 1) % 12 === 0 && stepUp > 0) {
      instalment = instalment * (1 + stepUp / 100);
    }
    // Invested at the start of the month, so it earns this month's return.
    balance = (balance + instalment) * (1 + i);
    invested += instalment;
    yearInvested += instalment;

    if (m % 12 === 0 || m === months) {
      yearly.push({
        year: Math.ceil(m / 12),
        invested: money(yearInvested),
        investedToDate: money(invested),
        value: money(balance),
        gain: money(balance - invested),
        instalment: money(instalment),
      });
      yearInvested = 0;
    }
  }

  const investedAmount = money(invested);
  const totalValue = money(balance);

  return {
    investedAmount,
    estimatedReturns: money(totalValue - investedAmount),
    totalValue,
    months,
    monthlyRate: i,
    yearly,
    finalInstalment: money(instalment),
  };
}

// ---------------------------------------------------------------------------
// Lumpsum
// ---------------------------------------------------------------------------

export interface LumpsumInput {
  investment: number;
  expectedReturn: number;
  years: number;
}

export interface LumpsumYearRow {
  year: number;
  value: number;
  gain: number;
}

export interface LumpsumResult {
  investedAmount: number;
  estimatedReturns: number;
  totalValue: number;
  years: number;
  yearly: LumpsumYearRow[];
}

/**
 * Convention: annual compounding, FV = P x (1 + r)^t.
 *
 * A market investment does not literally compound once a year - it moves
 * continuously - but "expected annual return" is quoted as an annualised
 * figure, so compounding it annually is what that figure means. A fractional
 * number of years is handled by the same exponent, which is the standard
 * treatment.
 */
export function calculateLumpsum(input: LumpsumInput): LumpsumResult {
  const investment = safe(input.investment, 10_000_000_000);
  const expectedReturn = safe(input.expectedReturn, 100);
  const years = safeYears(input.years);
  const r = expectedReturn / 100;

  const totalValue = money(investment * Math.pow(1 + r, years));
  const yearly: LumpsumYearRow[] = [];
  for (let y = 1; y <= Math.floor(years); y++) {
    const value = money(investment * Math.pow(1 + r, y));
    yearly.push({ year: y, value, gain: money(value - investment) });
  }
  // A part-year tail gets its own row so the table ends at the headline value.
  if (years > Math.floor(years)) {
    yearly.push({
      year: Math.ceil(years),
      value: totalValue,
      gain: money(totalValue - investment),
    });
  }

  return {
    investedAmount: money(investment),
    estimatedReturns: money(totalValue - investment),
    totalValue,
    years,
    yearly,
  };
}

// ---------------------------------------------------------------------------
// Fixed deposit
// ---------------------------------------------------------------------------

/** Compounding periods per year. Indian banks almost always use quarterly. */
export type FdFrequency = 1 | 2 | 4 | 12;

export interface FdInput {
  deposit: number;
  /** Annual rate in percent, as quoted by the bank. */
  annualRate: number;
  /** Tenure in months, so 18-month and 444-day style tenures are expressible. */
  months: number;
  frequency: FdFrequency;
  /** A non-cumulative FD pays interest out instead of compounding it. */
  payout?: boolean;
}

export interface FdResult {
  deposit: number;
  maturityValue: number;
  interestEarned: number;
  months: number;
  frequency: FdFrequency;
  /** Effective annual yield implied by the compounding, in percent. */
  effectiveAnnualRate: number;
  /** Interest paid per period on a non-cumulative FD; 0 on a cumulative one. */
  payoutPerPeriod: number;
  yearly: { year: number; value: number; interestToDate: number }[];
}

/**
 * Cumulative FD: A = P x (1 + r/n)^(n x t), the standard compound-interest
 * form, with t in years derived from the tenure in months.
 *
 * Non-cumulative FD: interest is paid out each period and never compounds, so
 * the maturity value is the deposit back and total interest is P x r x t.
 *
 * Banks set their own rates and their own day-count and premature-withdrawal
 * rules. No rate is assumed here - the rate is always a user input.
 */
/** At or below this many months, an FD earns simple interest at maturity. */
export const SHORT_FD_MONTHS = 6;
export const SHORT_FD_SOURCE = "https://www.hdfc.bank.in/fixed-deposit/fd-interest-rate";

export function calculateFd(input: FdInput): FdResult {
  const deposit = safe(input.deposit, 10_000_000_000);
  const annualRate = safe(input.annualRate, 50);
  const months = safeMonths(input.months);
  const n: FdFrequency = ([1, 2, 4, 12] as const).includes(input.frequency)
    ? input.frequency
    : 4;
  const years = months / 12;
  const r = annualRate / 100;

  const effectiveAnnualRate = round2((Math.pow(1 + r / n, n) - 1) * 100);

  if (input.payout) {
    const totalInterest = deposit * r * years;
    const periods = Math.max(1, Math.round(years * n));
    const yearly: { year: number; value: number; interestToDate: number }[] = [];
    for (let y = 1; y <= Math.ceil(years); y++) {
      const t = Math.min(y, years);
      yearly.push({
        year: y,
        value: money(deposit),
        interestToDate: money(deposit * r * t),
      });
    }
    return {
      deposit: money(deposit),
      maturityValue: money(deposit),
      interestEarned: money(totalInterest),
      months,
      frequency: n,
      effectiveAnnualRate,
      payoutPerPeriod: money(totalInterest / periods),
      yearly,
    };
  }

  // Deposits of 6 months or less earn simple interest, paid at maturity
  // (HDFC Bank: "A deposit with a tenor <= 6 months, interest is calculated
  // on maturity as Simple Interest").
  if (months <= SHORT_FD_MONTHS) {
    const interest = deposit * r * years;
    return {
      deposit: money(deposit),
      maturityValue: money(deposit + interest),
      interestEarned: money(interest),
      months,
      frequency: n,
      effectiveAnnualRate,
      payoutPerPeriod: 0,
      yearly: [{ year: 1, value: money(deposit + interest), interestToDate: money(interest) }],
    };
  }

  const maturityValue = money(deposit * Math.pow(1 + r / n, n * years));
  const yearly: { year: number; value: number; interestToDate: number }[] = [];
  for (let y = 1; y <= Math.ceil(years); y++) {
    const t = Math.min(y, years);
    const value = money(deposit * Math.pow(1 + r / n, n * t));
    yearly.push({ year: y, value, interestToDate: money(value - deposit) });
  }

  return {
    deposit: money(deposit),
    maturityValue,
    interestEarned: money(maturityValue - deposit),
    months,
    frequency: n,
    effectiveAnnualRate,
    payoutPerPeriod: 0,
    yearly,
  };
}

// ---------------------------------------------------------------------------
// PPF
// ---------------------------------------------------------------------------

/** Statutory limits, PPF Scheme 2019. */
export const PPF_MIN_ANNUAL = 500;
export const PPF_MAX_ANNUAL = 150000;
export const PPF_DEFAULT_YEARS = 15;

export type PpfFrequency = "monthly" | "yearly";

export interface PpfInput {
  /** Deposit per instalment: per month, or per year for a yearly deposit. */
  deposit: number;
  /** Annual rate in percent. Government-set and revised quarterly. */
  annualRate: number;
  /** Full financial years to run, normally 15, extendable in blocks of 5. */
  years: number;
  frequency: PpfFrequency;
  /**
   * Whether each deposit lands on or before the 5th of the month.
   * PPF pays interest on the lowest balance between the close of the 5th and
   * the end of the month, so a deposit made on the 6th earns nothing that
   * month. This is the single biggest lever a PPF investor controls, and most
   * calculators ignore it.
   */
  onOrBeforeFifth?: boolean;
}

export interface PpfYearRow {
  year: number;
  openingBalance: number;
  deposited: number;
  interest: number;
  closingBalance: number;
}

export interface PpfResult {
  totalDeposited: number;
  totalInterest: number;
  maturityValue: number;
  years: number;
  /** Deposit per financial year, after the statutory cap is applied. */
  annualDeposit: number;
  /** True when the requested deposit exceeded the yearly statutory maximum. */
  cappedToMaximum: boolean;
  /** True when the requested deposit was below the yearly statutory minimum. */
  belowMinimum: boolean;
  yearly: PpfYearRow[];
}

/**
 * PPF interest rule, from the Public Provident Fund Scheme 2019:
 * interest for a calendar month accrues on the LOWEST balance between the
 * close of the fifth day and the end of that month, and is credited to the
 * account at the end of each financial year.
 *
 * So the simulation runs month by month:
 *  - a deposit on or before the 5th counts towards that month's lowest balance
 *  - a deposit after the 5th does not
 *  - monthly accruals are summed and added to the balance once a year
 *
 * That last point matters: interest credited at year end earns interest only
 * from the following year, which is why a naive "compound annually on the
 * total deposited" calculator overstates the maturity value.
 */
export function calculatePpf(input: PpfInput): PpfResult {
  const rawDeposit = safe(input.deposit, 10_000_000);
  const annualRate = safe(input.annualRate, 50);
  const years = Math.min(Math.max(1, Math.round(safeYears(input.years) || 1)), MAX_INVESTMENT_YEARS);
  const frequency: PpfFrequency = input.frequency === "yearly" ? "yearly" : "monthly";
  const onOrBeforeFifth = input.onOrBeforeFifth !== false;

  const requestedAnnual = frequency === "monthly" ? rawDeposit * 12 : rawDeposit;
  const annualDeposit = Math.min(requestedAnnual, PPF_MAX_ANNUAL);
  const monthlyDeposit = frequency === "monthly" ? annualDeposit / 12 : 0;
  const monthlyRate = annualRate / 12 / 100;

  let balance = 0;
  let totalDeposited = 0;
  let totalInterest = 0;
  const yearly: PpfYearRow[] = [];

  for (let y = 1; y <= years; y++) {
    const openingBalance = balance;
    let deposited = 0;
    let accrued = 0;

    for (let m = 1; m <= 12; m++) {
      const deposit = frequency === "monthly" ? monthlyDeposit : m === 1 ? annualDeposit : 0;
      balance += deposit;
      deposited += deposit;
      // The balance that earns interest this month.
      const earning = onOrBeforeFifth ? balance : balance - deposit;
      accrued += Math.max(0, earning) * monthlyRate;
    }

    // Interest is credited once, at the end of the financial year.
    balance += accrued;
    totalDeposited += deposited;
    totalInterest += accrued;

    yearly.push({
      year: y,
      openingBalance: money(openingBalance),
      deposited: money(deposited),
      interest: money(accrued),
      closingBalance: money(balance),
    });
  }

  return {
    totalDeposited: money(totalDeposited),
    totalInterest: money(totalInterest),
    maturityValue: money(balance),
    years,
    annualDeposit: money(annualDeposit),
    cappedToMaximum: requestedAnnual > PPF_MAX_ANNUAL,
    belowMinimum: requestedAnnual > 0 && requestedAnnual < PPF_MIN_ANNUAL,
    yearly,
  };
}

// ---------------------------------------------------------------------------
// CAGR
// ---------------------------------------------------------------------------

export interface CagrInput {
  initialValue: number;
  finalValue: number;
  years: number;
}

export interface CagrResult {
  initialValue: number;
  finalValue: number;
  years: number;
  /** Compound annual growth rate in percent. Negative when the value fell. */
  cagr: number;
  /** Total change in percent over the whole period. */
  absoluteGrowth: number;
  /** Rupee change over the whole period. Negative when the value fell. */
  totalGain: number;
  /** Whether the inputs allow a rate at all. */
  ok: boolean;
  /** Why the inputs do not allow a rate, when ok is false. */
  reason?: string;
  /** The value at the end of each year if it had grown at exactly the CAGR. */
  yearly: { year: number; value: number }[];
}

/**
 * CAGR = (final / initial)^(1 / years) - 1
 *
 * This is the constant annual rate that would take the initial value to the
 * final value over the period. It is a smoothed figure: it says nothing about
 * the path taken, and it ignores money added or withdrawn along the way. For
 * an investment with contributions, CAGR is the wrong measure and XIRR is the
 * right one.
 *
 * A zero or negative starting value has no CAGR, and neither does a zero
 * period; both return ok: false rather than Infinity or NaN.
 */
export function calculateCagr(input: CagrInput): CagrResult {
  const initialValue = Number.isFinite(input.initialValue) ? input.initialValue : 0;
  const finalValue = Number.isFinite(input.finalValue) ? Math.max(0, input.finalValue) : 0;
  const years = safeYears(input.years);

  const base = {
    initialValue: money(initialValue),
    finalValue: money(finalValue),
    years,
    absoluteGrowth: 0,
    totalGain: round2(finalValue - initialValue),
    yearly: [] as { year: number; value: number }[],
  };

  if (initialValue <= 0) {
    return { ...base, cagr: 0, ok: false, reason: "The starting value must be more than zero." };
  }
  if (years <= 0) {
    return { ...base, cagr: 0, ok: false, reason: "The period must be at least a fraction of a year." };
  }

  const ratio = finalValue / initialValue;
  const cagrRaw = (Math.pow(ratio, 1 / years) - 1) * 100;
  const cagr = Number.isFinite(cagrRaw) ? round2(cagrRaw) : 0;
  const absoluteGrowth = round2((ratio - 1) * 100);

  // The path is projected from the UNROUNDED rate, and the last row is set to
  // the value the user actually entered. Projecting from the displayed 2dp
  // rate drifts by tens of rupees over a long period, which would leave the
  // table ending somewhere other than the figure above it.
  const exactRate = Math.pow(ratio, 1 / years) - 1;
  const yearly: { year: number; value: number }[] = [];
  const rows = Math.ceil(years);
  for (let y = 1; y <= rows; y++) {
    const t = Math.min(y, years);
    yearly.push({
      year: y,
      value: y === rows ? money(finalValue) : money(initialValue * Math.pow(1 + exactRate, t)),
    });
  }

  return { ...base, cagr, absoluteGrowth, yearly, ok: true };
}

// ---------------------------------------------------------------------------
// Batch 1 Engines: RD, Step-Up SIP, SWP, Government Schemes
// ---------------------------------------------------------------------------
export * from "./rd.js";
export * from "./stepUpSip.js";
export * from "./swp.js";
export * from "./governmentSchemes.js";
export * from "./fdComparison.js";

