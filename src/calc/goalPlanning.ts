/**
 * Goal-planning engine shared by the Goal SIP, Child Education, Home Down
 * Payment and FIRE calculators.
 *
 * Every goal is reduced to the same question: a sum of money is needed in N
 * whole years; some savings already exist; what monthly SIP (or one-time
 * lumpsum today) closes the gap at an assumed return?
 *
 * Conventions and assumptions:
 *  - Costs grow at the inflation / price-growth rate you enter, compounded
 *    once a year: future cost = cost today x (1 + g)^years.
 *  - Existing savings and any lumpsum compound once a year at the expected
 *    return, exactly as calculateLumpsum does.
 *  - The SIP is invested at the START of each month at annual return / 12,
 *    exactly as calculateSip does. The required SIP is not a separate formula:
 *    a SIP's final value is linear in its instalment, so the engine prices one
 *    unit of instalment through calculateSip itself and divides. Feeding the
 *    answer back into calculateSip therefore reaches the goal by construction.
 *  - The displayed required SIP is rounded UP to the next rupee, so a SIP of
 *    that amount reaches (very slightly overshoots) the goal.
 *  - Returns are assumptions, not promises. No tax, expense ratio or exit load
 *    is deducted.
 *
 * Every input is guarded: NaN, Infinity and negatives are coerced to safe
 * values and every output is finite and non-negative.
 */

import { round2 } from "./emi.js";
import { MAX_INVESTMENT_YEARS, calculateLumpsum, calculateSip } from "./investment.js";

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

function safe(value: number, max = 1e12): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

function safeYears(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, Math.round(value)), MAX_INVESTMENT_YEARS);
}

function money(value: number): number {
  return Number.isFinite(value) ? round2(Math.max(0, value)) : 0;
}

/** Grows a value at `pct` a year for `years` whole years. */
export function inflate(value: number, pct: number, years: number): number {
  return money(safe(value) * Math.pow(1 + safe(pct, 100) / 100, safeYears(years)));
}

// ---------------------------------------------------------------------------
// SIP factor - priced through calculateSip so the convention cannot drift
// ---------------------------------------------------------------------------

/** Instalment used to price the factor. Large enough that 2-dp rounding is negligible. */
const PRICING_UNIT = 1_000_000;

/**
 * Final value of a SIP of ₹1 a month (start-of-month, annual return / 12,
 * optional annual step-up), computed by calculateSip itself.
 */
export function sipFactor(expectedReturn: number, years: number, stepUpPercent = 0): number {
  const y = safeYears(years);
  if (y <= 0) return 0;
  const priced = calculateSip({
    monthlyInvestment: PRICING_UNIT,
    expectedReturn: safe(expectedReturn, 100),
    years: y,
    annualStepUpPercent: safe(stepUpPercent, 100),
  });
  return priced.totalValue / PRICING_UNIT;
}

/**
 * Exact (unrounded) monthly instalment that grows to `target` under
 * calculateSip's convention. 0 when there is nothing to fund or no time.
 */
export function exactRequiredSip(
  target: number,
  expectedReturn: number,
  years: number,
  stepUpPercent = 0,
): number {
  const t = safe(target);
  const factor = sipFactor(expectedReturn, years, stepUpPercent);
  if (t <= 0 || factor <= 0) return 0;
  return t / factor;
}

/** Round up to the next whole rupee, tolerating float noise just above an integer. */
function ceilRupee(value: number): number {
  if (value <= 0) return 0;
  return Math.ceil(value - 1e-9);
}

// ---------------------------------------------------------------------------
// The shared plan
// ---------------------------------------------------------------------------

export interface GoalPlanInput {
  /** Money needed at the goal date, in future rupees. */
  goalAmount: number;
  /** Whole years until the goal. */
  years: number;
  /** Expected annual return on the savings and the SIP, in percent. */
  expectedReturn: number;
  /** Savings already set aside for this goal, today. */
  existingSavings: number;
  /** Optional annual step-up for the step-up SIP option, in percent. */
  stepUpPercent?: number;
}

export interface GoalPathRow {
  year: number;
  /** Existing savings plus SIP instalments paid to date. */
  investedToDate: number;
  /** Existing savings grown plus the SIP's value at year end. */
  value: number;
}

export interface GoalPlanResult {
  goalAmount: number;
  years: number;
  /** Existing savings grown at the expected return to the goal date. */
  existingSavingsFuture: number;
  /** Part of the goal the existing savings do not cover. */
  shortfall: number;
  /** True when existing savings alone reach the goal. */
  fullyFunded: boolean;
  /** Flat monthly SIP, rounded up to the next rupee. */
  requiredMonthlySip: number;
  /** Total paid into the flat SIP. */
  sipTotalInvested: number;
  /** Starting instalment of the step-up SIP, rounded up to the next rupee. */
  stepUpStartingSip: number;
  /** Instalment in the final year of the step-up SIP. */
  stepUpFinalSip: number;
  /** Total paid into the step-up SIP. */
  stepUpTotalInvested: number;
  stepUpPercent: number;
  /** One-time amount to invest today, on top of existing savings, instead of a SIP. */
  lumpsumToday: number;
  /** Year-by-year path of savings + flat SIP. Year 0 is today. */
  path: GoalPathRow[];
  /** Year-by-year path of savings + step-up SIP. Year 0 is today. */
  stepUpPath: GoalPathRow[];
}

function buildPath(
  savings: number,
  savingsYearly: { year: number; value: number }[],
  sipYearly: { year: number; investedToDate: number; value: number }[],
  years: number,
): GoalPathRow[] {
  const rows: GoalPathRow[] = [{ year: 0, investedToDate: money(savings), value: money(savings) }];
  for (let y = 1; y <= years; y++) {
    const s = savingsYearly.find((r) => r.year === y)?.value ?? savings;
    const sip = sipYearly.find((r) => r.year === y);
    rows.push({
      year: y,
      investedToDate: money(savings + (sip?.investedToDate ?? 0)),
      value: money(s + (sip?.value ?? 0)),
    });
  }
  return rows;
}

export function planGoal(input: GoalPlanInput): GoalPlanResult {
  const goalAmount = money(safe(input.goalAmount));
  const years = safeYears(input.years);
  const expectedReturn = safe(input.expectedReturn, 100);
  const savings = money(safe(input.existingSavings));
  const stepUpPercent = safe(input.stepUpPercent ?? 0, 100);

  const grown = calculateLumpsum({ investment: savings, expectedReturn, years });
  const existingSavingsFuture = years > 0 ? grown.totalValue : savings;
  const shortfall = money(goalAmount - existingSavingsFuture);
  const fullyFunded = shortfall <= 0;

  const requiredMonthlySip = years > 0 ? ceilRupee(exactRequiredSip(shortfall, expectedReturn, years)) : 0;
  const stepUpStartingSip =
    years > 0 ? ceilRupee(exactRequiredSip(shortfall, expectedReturn, years, stepUpPercent)) : 0;

  const flat = calculateSip({ monthlyInvestment: requiredMonthlySip, expectedReturn, years });
  const stepped = calculateSip({
    monthlyInvestment: stepUpStartingSip,
    expectedReturn,
    years,
    annualStepUpPercent: stepUpPercent,
  });

  const lumpsumToday = money(shortfall / Math.pow(1 + expectedReturn / 100, years));

  return {
    goalAmount,
    years,
    existingSavingsFuture,
    shortfall,
    fullyFunded,
    requiredMonthlySip,
    sipTotalInvested: flat.investedAmount,
    stepUpStartingSip,
    stepUpFinalSip: stepped.finalInstalment,
    stepUpTotalInvested: stepped.investedAmount,
    stepUpPercent,
    lumpsumToday,
    path: buildPath(savings, grown.yearly, flat.yearly, years),
    stepUpPath: buildPath(savings, grown.yearly, stepped.yearly, years),
  };
}

// ---------------------------------------------------------------------------
// Goal SIP
// ---------------------------------------------------------------------------

export interface GoalSipInput {
  /** What the goal costs in today's rupees. */
  targetToday: number;
  years: number;
  /** Expected inflation for this goal, percent a year. */
  inflation: number;
  expectedReturn: number;
  existingSavings: number;
  stepUpPercent?: number;
}

export interface GoalSipResult extends GoalPlanResult {
  targetToday: number;
  /** The goal in future rupees: targetToday x (1 + inflation)^years. */
  inflatedGoal: number;
}

export function calculateGoalSip(input: GoalSipInput): GoalSipResult {
  const targetToday = money(safe(input.targetToday));
  const years = safeYears(input.years);
  const inflatedGoal = inflate(targetToday, input.inflation, years);
  const plan = planGoal({
    goalAmount: inflatedGoal,
    years,
    expectedReturn: input.expectedReturn,
    existingSavings: input.existingSavings,
    stepUpPercent: input.stepUpPercent,
  });
  return { ...plan, targetToday, inflatedGoal };
}

// ---------------------------------------------------------------------------
// Child education
// ---------------------------------------------------------------------------

export interface ChildEducationInput {
  /** Full cost of the course today, in rupees (India or abroad). */
  currentCost: number;
  childAge: number;
  admissionAge: number;
  /** Education cost inflation, percent a year. */
  educationInflation: number;
  expectedReturn: number;
  currentSavings: number;
}

export interface ChildEducationResult extends GoalPlanResult {
  currentCost: number;
  /** The course cost when the child is admitted. */
  futureCost: number;
}

export function calculateChildEducation(input: ChildEducationInput): ChildEducationResult {
  const childAge = safeYears(input.childAge);
  const admissionAge = safeYears(input.admissionAge);
  const years = Math.max(0, admissionAge - childAge);
  const currentCost = money(safe(input.currentCost));
  const futureCost = inflate(currentCost, input.educationInflation, years);
  const plan = planGoal({
    goalAmount: futureCost,
    years,
    expectedReturn: input.expectedReturn,
    existingSavings: input.currentSavings,
  });
  return { ...plan, currentCost, futureCost };
}

// ---------------------------------------------------------------------------
// Home down payment
// ---------------------------------------------------------------------------

/**
 * RBI loan-to-value ceiling for individual housing loans, by loan size:
 * up to ₹30 lakh 90%, above ₹30 lakh up to ₹75 lakh 80%, above ₹75 lakh 75%.
 * A lender may fund less than this; it may not fund more.
 */
export function rbiMaxLtvPercent(loanAmount: number): number {
  const loan = safe(loanAmount);
  if (loan <= 30_00_000) return 90;
  if (loan <= 75_00_000) return 80;
  return 75;
}

export interface HomeDownPaymentInput {
  /** Price of the property you want, in today's rupees. */
  propertyPrice: number;
  /** Share of the price you will pay yourself, percent. */
  downPaymentPercent: number;
  years: number;
  /** Assumed growth in the property's price, percent a year. */
  priceGrowth: number;
  /** Stamp duty plus registration, percent of the price. Varies by state. */
  stampDutyPercent: number;
  expectedReturn: number;
  currentSavings: number;
}

export interface HomeDownPaymentResult extends GoalPlanResult {
  propertyPrice: number;
  futurePrice: number;
  downPayment: number;
  stampDuty: number;
  /** Down payment plus stamp duty and registration: the cash you need. */
  cashNeeded: number;
  /** Price minus down payment: what a lender would be asked to fund. */
  loanAmount: number;
  /** Loan as a percent of the future price. */
  ltvPercent: number;
  /** RBI LTV ceiling for that loan size. */
  maxLtvPercent: number;
  /** True when the planned loan is above the RBI LTV ceiling for its size. */
  exceedsLtv: boolean;
}

export function calculateHomeDownPayment(input: HomeDownPaymentInput): HomeDownPaymentResult {
  const propertyPrice = money(safe(input.propertyPrice));
  const dpPct = safe(input.downPaymentPercent, 100);
  const stampPct = safe(input.stampDutyPercent, 100);
  const years = safeYears(input.years);
  const futurePrice = inflate(propertyPrice, input.priceGrowth, years);
  const downPayment = money((futurePrice * dpPct) / 100);
  const stampDuty = money((futurePrice * stampPct) / 100);
  const cashNeeded = money(downPayment + stampDuty);
  const loanAmount = money(futurePrice - downPayment);
  const ltvPercent = futurePrice > 0 ? round2((loanAmount / futurePrice) * 100) : 0;
  const maxLtvPercent = rbiMaxLtvPercent(loanAmount);
  const plan = planGoal({
    goalAmount: cashNeeded,
    years,
    expectedReturn: input.expectedReturn,
    existingSavings: input.currentSavings,
  });
  return {
    ...plan,
    propertyPrice,
    futurePrice,
    downPayment,
    stampDuty,
    cashNeeded,
    loanAmount,
    ltvPercent,
    maxLtvPercent,
    exceedsLtv: loanAmount > 0 && ltvPercent > maxLtvPercent + 1e-9,
  };
}

// ---------------------------------------------------------------------------
// FIRE
// ---------------------------------------------------------------------------

export interface FireInput {
  currentAge: number;
  fireAge: number;
  /** Household spending for a year, in today's rupees. */
  annualExpenses: number;
  inflation: number;
  /** Assumed safe withdrawal rate, percent of the corpus in the first year. */
  withdrawalRate: number;
  /** Expected return before FIRE, percent a year. */
  preFireReturn: number;
  currentCorpus: number;
}

export interface FireResult extends GoalPlanResult {
  yearsToFire: number;
  /** Annual expenses inflated to the FIRE age. */
  expensesAtFire: number;
  /** Corpus needed at FIRE: expenses at FIRE / withdrawal rate. */
  fireNumber: number;
  /** The FIRE number in today's rupees: annual expenses / withdrawal rate. */
  fireNumberToday: number;
  /** Corpus needed today that, left alone, grows to the FIRE number by the FIRE age. */
  coastFireNumber: number;
  /** True when the current corpus is already at or above the Coast FIRE number. */
  coastFireReached: boolean;
}

/** The lowest withdrawal rate the engine accepts, to keep the FIRE number finite. */
export const MIN_WITHDRAWAL_RATE = 1;

export function calculateFire(input: FireInput): FireResult {
  const currentAge = safeYears(input.currentAge);
  const fireAge = safeYears(input.fireAge);
  const yearsToFire = Math.max(0, fireAge - currentAge);
  const swr = Math.min(Math.max(MIN_WITHDRAWAL_RATE, safe(input.withdrawalRate, 100)), 100);
  const annualExpenses = money(safe(input.annualExpenses));
  const preFireReturn = safe(input.preFireReturn, 100);

  const expensesAtFire = inflate(annualExpenses, input.inflation, yearsToFire);
  const fireNumber = money(expensesAtFire / (swr / 100));
  const fireNumberToday = money(annualExpenses / (swr / 100));
  const coastFireNumber = money(fireNumber / Math.pow(1 + preFireReturn / 100, yearsToFire));
  const corpus = money(safe(input.currentCorpus));

  const plan = planGoal({
    goalAmount: fireNumber,
    years: yearsToFire,
    expectedReturn: preFireReturn,
    existingSavings: corpus,
  });

  return {
    ...plan,
    yearsToFire,
    expensesAtFire,
    fireNumber,
    fireNumberToday,
    coastFireNumber,
    coastFireReached: corpus >= coastFireNumber,
  };
}
