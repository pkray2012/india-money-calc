import { BONUS_RULES } from "../rules/bonus-rules.js";
import { calculateNewRegimeTax, calculateOldRegimeTax } from "./incomeTax.js";

/* -------------------------------------------------------------------------- */
/* Statutory bonus (Code on Wages, 2019, sections 26 and 27)                   */
/* -------------------------------------------------------------------------- */

export interface StatutoryBonusInputs {
  /** Monthly wages: basic pay plus dearness allowance. */
  monthlyWage: number;
  /** Months worked in the accounting year (April to March), 0 to 12. */
  monthsWorked: number;
  /** Bonus rate, per cent. Held between 8.33% and 20%. */
  bonusPercent: number;
  /** Eligibility wage limit per month notified for the establishment (entered by the user). */
  eligibilityLimit: number;
  /** Minimum wage per month for the employment (entered by the user; 0 if unknown). */
  minimumWage?: number;
  /** Calculation ceiling per month. Defaults to ₹7,000 under S.O. 4710(E). */
  calculationCeiling?: number;
}

export interface StatutoryBonusResult {
  eligible: boolean;
  /** Why the employee is not eligible, if not. */
  reason: "none" | "wageAboveLimit" | "tooFewDays";
  /** Rate actually applied, per cent, after holding it between the minimum and maximum. */
  ratePercent: number;
  /** Monthly wage the bonus is worked out on: the actual wage, or the ceiling / minimum wage if higher. */
  wageForCalculation: number;
  /** True when the actual wage is above the calculation ceiling. */
  ceilingApplied: boolean;
  /** Actual wages earned in the year: monthly wage x months. */
  wagesEarned: number;
  /** Wages the rate is applied to: wage for calculation x months. */
  wagesForBonus: number;
  /** Rate x wages for bonus. */
  bonusAtRate: number;
  /** ₹100, reduced in proportion to the months worked (s.27). */
  minimumAmount: number;
  /** Bonus for the year, rounded to the rupee. 0 when not eligible. */
  bonus: number;
  /** Bonus at the 8.33% minimum and the 20% maximum, for the same wages. */
  minimumBonus: number;
  maximumBonus: number;
}

/** Holds a rate between the statutory minimum (8⅓%) and maximum (20%); 8.33 is read as 8⅓. */
export function statutoryBonusRate(percent: number): number {
  const p = Number.isFinite(percent) ? percent : BONUS_RULES.minPercent;
  return Math.min(BONUS_RULES.maxPercent, Math.max(BONUS_RULES.minPercent, p));
}

/**
 * Monthly wage the bonus is calculated on (s.26(2)): if the wage is above the
 * ceiling, the bonus is worked out as if the wage were the ceiling or the
 * minimum wage, whichever is higher.
 */
export function bonusCalculationWage(monthlyWage: number, ceiling: number, minimumWage = 0): number {
  const wage = Math.max(0, monthlyWage);
  const cap = Math.max(0, ceiling);
  if (wage <= cap) return wage;
  return Math.max(cap, Math.max(0, minimumWage));
}

export function calculateStatutoryBonus(inputs: StatutoryBonusInputs): StatutoryBonusResult {
  const wage = Math.max(0, inputs.monthlyWage);
  const months = Math.max(0, Math.min(12, inputs.monthsWorked));
  const ceiling = inputs.calculationCeiling ?? BONUS_RULES.calculationCeilingMonthly;
  const ratePercent = statutoryBonusRate(inputs.bonusPercent);

  // s.26(1): at least thirty days' work. A month worked is taken as thirty days.
  const tooFewDays = months * 30 < BONUS_RULES.minDaysWorked;
  const wageAboveLimit = wage > Math.max(0, inputs.eligibilityLimit);
  const eligible = !tooFewDays && !wageAboveLimit;

  const wageForCalculation = bonusCalculationWage(wage, ceiling, inputs.minimumWage ?? 0);
  const wagesEarned = wage * months;
  const wagesForBonus = wageForCalculation * months;
  const minimumAmount = (BONUS_RULES.minAmountPerYear * months) / 12;
  const atRate = (pct: number) => (wagesForBonus * pct) / 100;
  const bonusAtRate = atRate(ratePercent);
  const floor = (v: number) => Math.round(Math.max(v, minimumAmount));

  return {
    eligible,
    reason: wageAboveLimit ? "wageAboveLimit" : tooFewDays ? "tooFewDays" : "none",
    ratePercent,
    wageForCalculation,
    ceilingApplied: wage > ceiling,
    wagesEarned,
    wagesForBonus,
    bonusAtRate,
    minimumAmount,
    bonus: eligible ? floor(bonusAtRate) : 0,
    minimumBonus: eligible ? floor(atRate(BONUS_RULES.minPercent)) : 0,
    maximumBonus: eligible ? floor(atRate(BONUS_RULES.maxPercent)) : 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Performance / CTC bonus: tax and take-home                                  */
/* -------------------------------------------------------------------------- */

export type BonusMode = "percent" | "fixed";
export type TaxRegime = "new" | "old";

export interface PerformanceBonusInputs {
  /** Annual gross salary before the bonus (CTC as a stand-in). */
  annualSalary: number;
  mode: BonusMode;
  /** Bonus as a percentage of the annual salary, when mode is "percent". */
  bonusPercent: number;
  /** Fixed bonus in rupees, when mode is "fixed". */
  bonusAmount: number;
  regime: TaxRegime;
  /** Old regime only: deductions such as 80C, 80D and HRA, in total. */
  oldRegimeDeductions?: number;
}

export interface PerformanceBonusResult {
  bonus: number;
  taxWithoutBonus: number;
  taxWithBonus: number;
  /** Extra tax caused by the bonus, cess and surcharge included. */
  taxOnBonus: number;
  /** Bonus less the extra tax. */
  takeHome: number;
  /** Extra tax as a share of the bonus, per cent. */
  effectiveRateOnBonus: number;
}

function regimeTax(gross: number, regime: TaxRegime, deductions: number): number {
  return regime === "new"
    ? calculateNewRegimeTax(gross, true).totalTax
    : calculateOldRegimeTax({ grossIncome: gross, salaried: true, otherDeductions: deductions }).totalTax;
}

/**
 * Tax on a bonus is the tax on salary plus bonus minus the tax on salary
 * alone, so it picks up the slab rate, the rebate, surcharge and cess.
 */
export function calculatePerformanceBonus(inputs: PerformanceBonusInputs): PerformanceBonusResult {
  const salary = Math.max(0, inputs.annualSalary);
  const bonus = Math.round(
    inputs.mode === "percent" ? (salary * Math.max(0, inputs.bonusPercent)) / 100 : Math.max(0, inputs.bonusAmount),
  );
  const deductions = Math.max(0, inputs.oldRegimeDeductions ?? 0);
  const taxWithoutBonus = regimeTax(salary, inputs.regime, deductions);
  const taxWithBonus = regimeTax(salary + bonus, inputs.regime, deductions);
  const taxOnBonus = Math.max(0, taxWithBonus - taxWithoutBonus);
  return {
    bonus,
    taxWithoutBonus,
    taxWithBonus,
    taxOnBonus,
    takeHome: bonus - taxOnBonus,
    effectiveRateOnBonus: bonus > 0 ? (taxOnBonus / bonus) * 100 : 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Depreciation: straight-line (SLM) and written-down value (WDV)              */
/* -------------------------------------------------------------------------- */

/**
 * How the first year is charged.
 *  - full: a full year's depreciation.
 *  - half: half the year's depreciation (the income-tax treatment of an asset
 *    put to use for less than 180 days in the year it is bought).
 *  - prorata: the year's depreciation x months used / 12.
 */
export type FirstYearBasis = "full" | "half" | "prorata";

export interface DepreciationRow {
  year: number;
  opening: number;
  depreciation: number;
  closing: number;
}

export interface DepreciationSchedule {
  rows: DepreciationRow[];
  totalDepreciation: number;
  finalValue: number;
}

export function firstYearFactor(basis: FirstYearBasis, monthsUsed = 12): number {
  if (basis === "half") return 0.5;
  if (basis === "prorata") return Math.max(0, Math.min(12, monthsUsed)) / 12;
  return 1;
}

function summarise(rows: DepreciationRow[], cost: number): DepreciationSchedule {
  const totalDepreciation = rows.reduce((s, r) => s + r.depreciation, 0);
  return { rows, totalDepreciation, finalValue: rows.length ? rows[rows.length - 1].closing : cost };
}

const EPS = 1e-6;

/**
 * Straight line: (cost - salvage) / life each year. When the first year is
 * charged at less than a full year, the shortfall is charged in an extra
 * year at the end, so the asset still reaches its salvage value.
 */
export function straightLineSchedule(input: {
  cost: number;
  salvage: number;
  lifeYears: number;
  firstYear?: FirstYearBasis;
  monthsUsed?: number;
}): DepreciationSchedule {
  const cost = Math.max(0, input.cost);
  const salvage = Math.min(cost, Math.max(0, input.salvage));
  const life = Math.floor(Math.max(0, input.lifeYears));
  const depreciable = cost - salvage;
  if (life === 0 || cost === 0) return summarise([], cost);
  const annual = depreciable / life;
  const f = firstYearFactor(input.firstYear ?? "full", input.monthsUsed);

  const rows: DepreciationRow[] = [];
  let book = cost;
  let year = 1;
  while (book - salvage > EPS && year <= life + 1) {
    const charge = Math.min(year === 1 ? annual * f : annual, book - salvage);
    rows.push({ year, opening: book, depreciation: charge, closing: book - charge });
    book -= charge;
    year += 1;
  }
  return summarise(rows, cost);
}

/**
 * Written-down value: rate x opening value each year. The first year can be
 * charged at half or pro rata. Depreciation stops at the salvage value.
 */
export function writtenDownValueSchedule(input: {
  cost: number;
  salvage: number;
  ratePercent: number;
  years: number;
  firstYear?: FirstYearBasis;
  monthsUsed?: number;
}): DepreciationSchedule {
  const cost = Math.max(0, input.cost);
  const salvage = Math.min(cost, Math.max(0, input.salvage));
  const rate = Math.max(0, Math.min(100, input.ratePercent)) / 100;
  const years = Math.floor(Math.max(0, input.years));
  const f = firstYearFactor(input.firstYear ?? "full", input.monthsUsed);
  if (cost === 0) return summarise([], cost);

  const rows: DepreciationRow[] = [];
  let book = cost;
  for (let year = 1; year <= years; year += 1) {
    const charge = Math.max(0, Math.min(book * rate * (year === 1 ? f : 1), book - salvage));
    rows.push({ year, opening: book, depreciation: charge, closing: book - charge });
    book -= charge;
  }
  return summarise(rows, cost);
}

/**
 * The WDV rate that brings cost down to salvage in exactly `lifeYears` full
 * years: 1 - (salvage / cost)^(1 / life). Null when salvage is zero (no finite
 * rate reaches zero) or the inputs do not allow it.
 */
export function impliedWdvRate(cost: number, salvage: number, lifeYears: number): number | null {
  if (!(cost > 0) || !(salvage > 0) || salvage >= cost || !(lifeYears >= 1)) return null;
  return (1 - Math.pow(salvage / cost, 1 / lifeYears)) * 100;
}

export interface DepreciationComparison {
  slm: DepreciationSchedule;
  wdv: DepreciationSchedule;
  /** Rows aligned by year, for a side-by-side table. */
  years: { year: number; slmDepreciation: number; slmClosing: number; wdvDepreciation: number; wdvClosing: number }[];
  impliedWdvRate: number | null;
}

/** Both methods over the same horizon: the straight-line schedule's length. */
export function compareDepreciation(input: {
  cost: number;
  salvage: number;
  lifeYears: number;
  wdvRatePercent: number;
  firstYear?: FirstYearBasis;
  monthsUsed?: number;
}): DepreciationComparison {
  const slm = straightLineSchedule(input);
  const horizon = Math.max(slm.rows.length, Math.floor(Math.max(0, input.lifeYears)));
  const wdv = writtenDownValueSchedule({ ...input, ratePercent: input.wdvRatePercent, years: horizon });
  const cost = Math.max(0, input.cost);
  const years = Array.from({ length: horizon }, (_, i) => {
    const s = slm.rows[i];
    const w = wdv.rows[i];
    const lastSlm = slm.rows.length ? slm.rows[slm.rows.length - 1].closing : cost;
    return {
      year: i + 1,
      slmDepreciation: s ? s.depreciation : 0,
      slmClosing: s ? s.closing : lastSlm,
      wdvDepreciation: w ? w.depreciation : 0,
      wdvClosing: w ? w.closing : wdv.finalValue,
    };
  });
  return { slm, wdv, years, impliedWdvRate: impliedWdvRate(input.cost, input.salvage, input.lifeYears) };
}
