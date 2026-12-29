/**
 * Goal calculators built on the shared goal-planning engine:
 * Coast FIRE, Barista FIRE, marriage, education abroad, car down payment
 * and vacation planning.
 *
 * Nothing here re-derives a SIP, lumpsum or EMI formula. Every goal is
 * reduced to a future sum and handed to planGoal / calculateGoalSip /
 * calculateFire (goalPlanning.ts), calculateSip / calculateLumpsum
 * (investment.ts) or calculateEMI (emi.ts), so the conventions match the
 * rest of the library:
 *  - costs grow at the rate entered, compounded once a year;
 *  - savings compound once a year at the expected return;
 *  - SIP / monthly saving is invested at the START of each month at
 *    annual return / 12, and the required instalment is rounded up to the
 *    next rupee.
 *
 * Every input is guarded: NaN, Infinity and negatives become safe values and
 * every output is finite and non-negative.
 */

import { calculateEMI, round2 } from "./emi.js";
import {
  calculateFire,
  calculateGoalSip,
  inflate,
  planGoal,
  type FireResult,
  type GoalPlanResult,
  type GoalSipResult,
} from "./goalPlanning.js";
import { MAX_INVESTMENT_YEARS, calculateLumpsum, calculateSip } from "./investment.js";

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------

function safe(value: number, max = 1e12): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

function safeInt(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, Math.round(value)), max);
}

function money(value: number): number {
  return Number.isFinite(value) ? round2(Math.max(0, value)) : 0;
}

function ceilRupee(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.ceil(value - 1e-9);
}

// ---------------------------------------------------------------------------
// Coast FIRE
// ---------------------------------------------------------------------------

export interface CoastFireInput {
  currentAge: number;
  /** Age at which you want the full FIRE corpus. */
  fireAge: number;
  /** Household spending for a year, in today's rupees. */
  annualExpenses: number;
  inflation: number;
  /** Safe withdrawal rate, percent. Same convention as the FIRE calculator. */
  withdrawalRate: number;
  /** Expected return before FIRE, percent a year. */
  expectedReturn: number;
  /** Investments already set aside for FIRE. */
  currentInvestments: number;
  /** What you keep investing every month until you reach Coast FIRE. */
  monthlyInvestment: number;
}

export interface CoastFirePathRow {
  year: number;
  age: number;
  /** Your portfolio at the end of the year if you keep investing. */
  portfolio: number;
  /** The Coast FIRE number at that point: FIRE number discounted over the years left. */
  coastNumber: number;
}

export interface CoastFireResult {
  yearsToFire: number;
  expensesAtFire: number;
  /** Corpus needed at the FIRE age (from calculateFire). */
  fireNumber: number;
  fireNumberToday: number;
  /** Amount needed invested today to coast to the FIRE number. */
  coastFireNumber: number;
  currentInvestments: number;
  /** Current investments grown to the FIRE age with no more contributions. */
  currentAtFire: number;
  /** True when current investments are already at or above the Coast FIRE number. */
  coastReached: boolean;
  /** Coast FIRE number minus current investments; 0 when reached. */
  gapToday: number;
  /** Current investments above the Coast FIRE number; 0 when not reached. */
  surplusToday: number;
  /**
   * Months of investing `monthlyInvestment` until the portfolio reaches the
   * Coast FIRE number for that date. 0 when already reached; null when it is
   * not reached before the FIRE age.
   */
  monthsToCoast: number | null;
  /** Age at Coast FIRE (fractional), or null. */
  coastAge: number | null;
  /** Portfolio value on the month Coast FIRE is reached, or null. */
  portfolioAtCoast: number | null;
  /** Full FIRE plan: SIP that reaches the FIRE number by the FIRE age. */
  fullFireSip: number;
  path: CoastFirePathRow[];
}

/** Coast number at a point `yearsLeft` before the FIRE age. */
function coastAt(fireNumber: number, rate: number, yearsLeft: number): number {
  return fireNumber / Math.pow(1 + rate / 100, Math.max(0, yearsLeft));
}

/**
 * Portfolio after m months: existing investments compound annually at the
 * expected return (fractional exponent, as calculateLumpsum), the monthly
 * SIP is invested at the start of each month at return / 12 (as calculateSip).
 */
export function coastPortfolioValue(
  current: number,
  monthly: number,
  expectedReturn: number,
  months: number,
): number {
  const m = safeInt(months, MAX_INVESTMENT_YEARS * 12);
  const r = safe(expectedReturn, 100);
  const lump = calculateLumpsum({ investment: safe(current), expectedReturn: r, years: m / 12 }).totalValue;
  const sip = m > 0 ? calculateSip({ monthlyInvestment: safe(monthly), expectedReturn: r, years: m / 12 }).totalValue : 0;
  return money(lump + sip);
}

export function calculateCoastFire(input: CoastFireInput): CoastFireResult {
  const fire: FireResult = calculateFire({
    currentAge: input.currentAge,
    fireAge: input.fireAge,
    annualExpenses: input.annualExpenses,
    inflation: input.inflation,
    withdrawalRate: input.withdrawalRate,
    preFireReturn: input.expectedReturn,
    currentCorpus: input.currentInvestments,
  });
  const currentAge = safeInt(input.currentAge, MAX_INVESTMENT_YEARS * 2);
  const rate = safe(input.expectedReturn, 100);
  const current = money(safe(input.currentInvestments));
  const monthly = money(safe(input.monthlyInvestment, 1e9));
  const years = fire.yearsToFire;
  const totalMonths = years * 12;

  const coastReached = fire.coastFireReached;
  const gapToday = money(fire.coastFireNumber - current);
  const surplusToday = money(current - fire.coastFireNumber);

  // Month-by-month: running SIP balance (start of month at r/12) plus the
  // existing investments compounded annually with a fractional exponent.
  let monthsToCoast: number | null = coastReached ? 0 : null;
  let portfolioAtCoast: number | null = coastReached ? current : null;
  const i = rate / 12 / 100;
  let sipBalance = 0;
  const path: CoastFirePathRow[] = [
    { year: 0, age: currentAge, portfolio: current, coastNumber: fire.coastFireNumber },
  ];
  for (let m = 1; m <= totalMonths; m++) {
    sipBalance = (sipBalance + monthly) * (1 + i);
    const value = current * Math.pow(1 + rate / 100, m / 12) + sipBalance;
    const needed = coastAt(fire.fireNumber, rate, years - m / 12);
    if (monthsToCoast === null && value + 1e-6 >= needed) {
      monthsToCoast = m;
      portfolioAtCoast = money(value);
    }
    if (m % 12 === 0) {
      path.push({ year: m / 12, age: currentAge + m / 12, portfolio: money(value), coastNumber: money(needed) });
    }
  }

  return {
    yearsToFire: years,
    expensesAtFire: fire.expensesAtFire,
    fireNumber: fire.fireNumber,
    fireNumberToday: fire.fireNumberToday,
    coastFireNumber: fire.coastFireNumber,
    currentInvestments: current,
    currentAtFire: fire.existingSavingsFuture,
    coastReached,
    gapToday,
    surplusToday,
    monthsToCoast,
    coastAge: monthsToCoast === null ? null : round2(currentAge + monthsToCoast / 12),
    portfolioAtCoast,
    fullFireSip: fire.requiredMonthlySip,
    path,
  };
}

// ---------------------------------------------------------------------------
// Barista FIRE
// ---------------------------------------------------------------------------

export interface BaristaFireInput {
  currentAge: number;
  fireAge: number;
  annualExpenses: number;
  /** Yearly take-home from part-time work after FIRE, in today's rupees. */
  partTimeIncome: number;
  inflation: number;
  withdrawalRate: number;
  expectedReturn: number;
  currentCorpus: number;
}

export interface BaristaFireResult {
  yearsToFire: number;
  expensesAtFire: number;
  /** Part-time income at the FIRE age, grown at the same inflation. */
  partTimeIncomeAtFire: number;
  /** Share of expenses the part-time income covers, percent (capped at 100). */
  coveredPercent: number;
  /** Expenses the corpus must still fund, at the FIRE age. */
  gapAtFire: number;
  /** Full FIRE plan from calculateFire. */
  full: FireResult;
  /** Corpus needed when part-time income covers part of the spending. */
  baristaNumber: number;
  baristaNumberToday: number;
  /** Plan to reach the Barista number. */
  barista: GoalPlanResult;
  /** Full FIRE number minus Barista number. */
  corpusSaved: number;
  /** Full FIRE SIP minus Barista SIP. */
  sipSaved: number;
}

export function calculateBaristaFire(input: BaristaFireInput): BaristaFireResult {
  const full = calculateFire({
    currentAge: input.currentAge,
    fireAge: input.fireAge,
    annualExpenses: input.annualExpenses,
    inflation: input.inflation,
    withdrawalRate: input.withdrawalRate,
    preFireReturn: input.expectedReturn,
    currentCorpus: input.currentCorpus,
  });
  const years = full.yearsToFire;
  const expenses = money(safe(input.annualExpenses));
  const partTime = Math.min(money(safe(input.partTimeIncome)), expenses);
  const partTimeIncomeAtFire = inflate(partTime, input.inflation, years);
  const gapAtFire = money(full.expensesAtFire - partTimeIncomeAtFire);

  // Same withdrawal-rate convention as calculateFire: FIRE number = expenses / w.
  // full.fireNumber > 0 implies expensesAtFire > 0, so the ratio is the corpus multiple.
  const multiple = full.expensesAtFire > 0 ? full.fireNumber / full.expensesAtFire : 0;
  const multipleToday = expenses > 0 ? full.fireNumberToday / expenses : 0;
  const baristaNumber = money(gapAtFire * multiple);
  const baristaNumberToday = money((expenses - partTime) * multipleToday);

  const barista = planGoal({
    goalAmount: baristaNumber,
    years,
    expectedReturn: input.expectedReturn,
    existingSavings: input.currentCorpus,
  });

  return {
    yearsToFire: years,
    expensesAtFire: full.expensesAtFire,
    partTimeIncomeAtFire,
    coveredPercent: expenses > 0 ? round2((partTime / expenses) * 100) : 0,
    gapAtFire,
    full,
    baristaNumber,
    baristaNumberToday,
    barista,
    corpusSaved: money(full.fireNumber - baristaNumber),
    sipSaved: money(full.requiredMonthlySip - barista.requiredMonthlySip),
  };
}

// ---------------------------------------------------------------------------
// Marriage planning
// ---------------------------------------------------------------------------

export interface MarriageInput {
  venue: number;
  catering: number;
  /** Clothing and jewellery, in today's rupees. */
  clothingJewellery: number;
  other: number;
  years: number;
  inflation: number;
  expectedReturn: number;
  existingSavings: number;
  stepUpPercent?: number;
}

export interface MarriageItem {
  key: "venue" | "catering" | "clothingJewellery" | "other";
  label: string;
  today: number;
  future: number;
}

export interface MarriageResult extends GoalSipResult {
  items: MarriageItem[];
}

export function calculateMarriagePlan(input: MarriageInput): MarriageResult {
  const parts: [MarriageItem["key"], string, number][] = [
    ["venue", "Venue", input.venue],
    ["catering", "Catering", input.catering],
    ["clothingJewellery", "Clothing and jewellery", input.clothingJewellery],
    ["other", "Other costs", input.other],
  ];
  const items: MarriageItem[] = parts.map(([key, label, v]) => {
    const today = money(safe(v));
    return { key, label, today, future: inflate(today, input.inflation, input.years) };
  });
  const totalToday = money(items.reduce((s, x) => s + x.today, 0));
  const plan = calculateGoalSip({
    targetToday: totalToday,
    years: input.years,
    inflation: input.inflation,
    expectedReturn: input.expectedReturn,
    existingSavings: input.existingSavings,
    stepUpPercent: input.stepUpPercent,
  });
  return { ...plan, items };
}

// ---------------------------------------------------------------------------
// Education abroad
// ---------------------------------------------------------------------------

export interface EducationAbroadInput {
  /** Tuition for one year, in the foreign currency, at today's prices. */
  tuitionPerYear: number;
  /** Living costs for one year, in the foreign currency, at today's prices. */
  livingPerYear: number;
  courseYears: number;
  yearsToStart: number;
  /** Cost inflation abroad, percent a year, in the foreign currency. */
  costInflation: number;
  /** Rupees per 1 unit of the foreign currency today. User-entered. */
  exchangeRate: number;
  /** Assumed fall in the rupee against that currency, percent a year. */
  rupeeDepreciation: number;
  expectedReturn: number;
  existingSavings: number;
}

export interface EducationAbroadYear {
  /** 1 = first year of the course. */
  courseYear: number;
  /** Years from today. */
  yearsFromNow: number;
  foreignCost: number;
  exchangeRate: number;
  rupeeCost: number;
}

export interface EducationAbroadResult extends GoalPlanResult {
  foreignCostToday: number;
  rupeeCostToday: number;
  /** Rupee cost of the first year when the course starts. */
  firstYearRupeeCost: number;
  /** Total rupee cost of every course year. The savings target. */
  totalRupeeCost: number;
  /** Total foreign-currency cost of the course. */
  totalForeignCost: number;
  /** Exchange rate assumed when the course starts. */
  rateAtStart: number;
  schedule: EducationAbroadYear[];
}

export const MAX_COURSE_YEARS = 8;

export function calculateEducationAbroad(input: EducationAbroadInput): EducationAbroadResult {
  const tuition = money(safe(input.tuitionPerYear));
  const living = money(safe(input.livingPerYear));
  const courseYears = safeInt(input.courseYears, MAX_COURSE_YEARS);
  const yearsToStart = safeInt(input.yearsToStart, 30);
  const g = safe(input.costInflation, 100) / 100;
  const fx = safe(input.exchangeRate, 1e6);
  const dep = safe(input.rupeeDepreciation, 100) / 100;

  const foreignCostToday = money(tuition + living);
  const schedule: EducationAbroadYear[] = [];
  for (let k = 0; k < courseYears; k++) {
    const t = yearsToStart + k;
    const foreignCost = foreignCostToday * Math.pow(1 + g, t);
    const rate = fx * Math.pow(1 + dep, t);
    schedule.push({
      courseYear: k + 1,
      yearsFromNow: t,
      foreignCost: money(foreignCost),
      exchangeRate: Math.round(rate * 10000) / 10000,
      rupeeCost: money(foreignCost * rate),
    });
  }
  const totalRupeeCost = money(schedule.reduce((s, r) => s + r.rupeeCost, 0));
  const totalForeignCost = money(schedule.reduce((s, r) => s + r.foreignCost, 0));

  const plan = planGoal({
    goalAmount: totalRupeeCost,
    years: yearsToStart,
    expectedReturn: input.expectedReturn,
    existingSavings: input.existingSavings,
  });

  return {
    ...plan,
    foreignCostToday,
    rupeeCostToday: money(foreignCostToday * fx),
    firstYearRupeeCost: schedule[0]?.rupeeCost ?? 0,
    totalRupeeCost,
    totalForeignCost,
    rateAtStart: Math.round(fx * Math.pow(1 + dep, yearsToStart) * 10000) / 10000,
    schedule,
  };
}

// ---------------------------------------------------------------------------
// Car down payment
// ---------------------------------------------------------------------------

export interface CarDownPaymentInput {
  /** On-road price of the car today. */
  carPrice: number;
  /** Assumed yearly rise in the car's price, percent. */
  priceGrowth: number;
  years: number;
  downPaymentPercent: number;
  /** Car loan interest rate, percent a year. User-entered. */
  loanRate: number;
  /** Car loan tenure in months. */
  loanMonths: number;
  expectedReturn: number;
  existingSavings: number;
}

export interface CarDownPaymentResult extends GoalPlanResult {
  carPrice: number;
  futurePrice: number;
  downPayment: number;
  loanAmount: number;
  emi: number;
  totalInterest: number;
  loanMonths: number;
}

export function calculateCarDownPayment(input: CarDownPaymentInput): CarDownPaymentResult {
  const carPrice = money(safe(input.carPrice));
  const years = safeInt(input.years, MAX_INVESTMENT_YEARS);
  const futurePrice = inflate(carPrice, input.priceGrowth, years);
  const dpPct = safe(input.downPaymentPercent, 100);
  const downPayment = money((futurePrice * dpPct) / 100);
  const loanAmount = money(futurePrice - downPayment);
  const loanMonths = safeInt(input.loanMonths, 120);
  const loanRate = safe(input.loanRate, 50);
  const emi = loanAmount > 0 && loanMonths > 0 ? calculateEMI({ principal: loanAmount, annualRate: loanRate, months: loanMonths }) : 0;
  const plan = planGoal({
    goalAmount: downPayment,
    years,
    expectedReturn: input.expectedReturn,
    existingSavings: input.existingSavings,
  });
  return {
    ...plan,
    carPrice,
    futurePrice,
    downPayment,
    loanAmount,
    emi,
    totalInterest: money(emi * loanMonths - loanAmount),
    loanMonths,
  };
}

// ---------------------------------------------------------------------------
// Vacation planning
// ---------------------------------------------------------------------------

export interface VacationInput {
  travel: number;
  stay: number;
  other: number;
  /** Months until the trip, 1 to 120. */
  months: number;
  inflation: number;
  expectedReturn: number;
  existingSavings: number;
}

export interface VacationResult {
  costToday: number;
  futureCost: number;
  months: number;
  /** "deposit" under 12 months (recurring deposit or savings), "sip" from 12 months. */
  mode: "deposit" | "sip";
  existingSavingsFuture: number;
  shortfall: number;
  fullyFunded: boolean;
  /** Monthly amount to set aside, rounded up to the next rupee. */
  requiredMonthly: number;
  totalPutIn: number;
  /** One-time amount today, on top of savings, instead of the monthly saving. */
  lumpsumToday: number;
  /** Month-by-month path, month 0 is today. */
  path: { month: number; putIn: number; value: number }[];
}

export const MAX_VACATION_MONTHS = 120;

export function calculateVacation(input: VacationInput): VacationResult {
  const costToday = money(safe(input.travel) + safe(input.stay) + safe(input.other));
  const months = safeInt(input.months, MAX_VACATION_MONTHS);
  const years = months / 12;
  const inflation = safe(input.inflation, 100);
  const rate = safe(input.expectedReturn, 100);
  const savings = money(safe(input.existingSavings));

  const futureCost = money(costToday * Math.pow(1 + inflation / 100, years));
  const existingSavingsFuture = calculateLumpsum({ investment: savings, expectedReturn: rate, years }).totalValue;
  const shortfall = money(futureCost - existingSavingsFuture);
  const fullyFunded = shortfall <= 0;

  // Value of ₹1 a month for `months` months, start of month at rate / 12,
  // priced through calculateSip so the convention matches the SIP calculator.
  const UNIT = 1_000_000;
  const factor = months > 0 ? calculateSip({ monthlyInvestment: UNIT, expectedReturn: rate, years }).totalValue / UNIT : 0;
  const requiredMonthly = factor > 0 ? ceilRupee(shortfall / factor) : 0;
  const lumpsumToday = money(shortfall / Math.pow(1 + rate / 100, years));

  const i = rate / 12 / 100;
  const path: VacationResult["path"] = [{ month: 0, putIn: savings, value: savings }];
  let bal = 0;
  for (let m = 1; m <= months; m++) {
    bal = (bal + requiredMonthly) * (1 + i);
    path.push({
      month: m,
      putIn: money(savings + requiredMonthly * m),
      value: money(savings * Math.pow(1 + rate / 100, m / 12) + bal),
    });
  }

  return {
    costToday,
    futureCost,
    months,
    mode: months < 12 ? "deposit" : "sip",
    existingSavingsFuture,
    shortfall,
    fullyFunded,
    requiredMonthly,
    totalPutIn: money(requiredMonthly * months),
    lumpsumToday,
    path,
  };
}
