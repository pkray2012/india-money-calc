/**
 * "How much insurance do I need?": a life (term) cover figure from the
 * family's needs, and a health cover suggestion from the config file.
 */
import {
  HEALTH_COVER_CONFIG,
  SECTION_80D,
  type CityTier,
} from "../rules/health-cover-suggestions.js";

/** Term cover is suggested in steps of this amount. */
export const LIFE_COVER_STEP = 2500000;

export interface LifeCoverInput {
  age: number;
  annualIncome: number;
  monthlyExpenses: number;
  /** Years until the youngest dependant is independent. */
  dependantYears: number;
  retirementAge: number;
  loans: number;
  /** Future goals in today's money, with years until each is needed. */
  goals: { label: string; amountToday: number; years: number }[];
  existingCover: number;
  savings: number;
  /** Percent a year. */
  inflation: number;
  /** Percent a year the family could earn on the payout. */
  returnRate: number;
}

export interface LifeCoverResult {
  supportYears: number;
  expensesPv: number;
  loans: number;
  goalsPv: number;
  goals: { label: string; future: number; pv: number }[];
  need: number;
  existing: number;
  gap: number;
  /** Gap rounded up to the next ₹25 lakh; 0 when there is no gap. */
  recommended: number;
  /** The 10-15x income rule of thumb, shown only as a check. */
  incomeCheck: { low: number; high: number };
  /** Cover until this age. */
  coverUntilAge: number;
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/**
 * Present value of the household's expenses, growing with inflation, for
 * the years the family needs support, discounted at the expected return.
 */
export function expensesPresentValue(
  annual: number,
  years: number,
  inflation: number,
  returnRate: number,
): number {
  if (annual <= 0 || years <= 0) return 0;
  const real = (1 + returnRate / 100) / (1 + inflation / 100) - 1;
  if (Math.abs(real) < 1e-9) return annual * years;
  return annual * ((1 - Math.pow(1 + real, -years)) / real);
}

export function calculateLifeCover(input: LifeCoverInput): LifeCoverResult {
  const age = clamp(Math.round(input.age), 18, 75);
  const retirementAge = clamp(Math.round(input.retirementAge), age, 80);
  const supportYears = Math.max(
    clamp(Math.round(input.dependantYears), 0, 50),
    retirementAge - age,
  );
  const inflation = clamp(input.inflation, 0, 20);
  const returnRate = clamp(input.returnRate, 0, 20);

  const expensesPv = Math.round(
    expensesPresentValue(
      Math.max(0, input.monthlyExpenses) * 12,
      supportYears,
      inflation,
      returnRate,
    ),
  );
  const loans = Math.max(0, input.loans || 0);
  const goals = input.goals
    .filter((g) => g.amountToday > 0)
    .map((g) => {
      const years = clamp(g.years, 0, 50);
      const future = g.amountToday * Math.pow(1 + inflation / 100, years);
      return {
        label: g.label,
        future: Math.round(future),
        pv: Math.round(future / Math.pow(1 + returnRate / 100, years)),
      };
    });
  const goalsPv = goals.reduce((s, g) => s + g.pv, 0);
  const need = expensesPv + loans + goalsPv;
  const existing =
    Math.max(0, input.existingCover || 0) + Math.max(0, input.savings || 0);
  const gap = Math.max(0, need - existing);
  const recommended =
    gap > 0 ? Math.ceil(gap / LIFE_COVER_STEP) * LIFE_COVER_STEP : 0;
  const income = Math.max(0, input.annualIncome || 0);

  return {
    supportYears,
    expensesPv,
    loans,
    goalsPv,
    goals,
    need,
    existing,
    gap,
    recommended,
    incomeCheck: { low: income * 10, high: income * 15 },
    coverUntilAge: age + supportYears,
  };
}

export interface HealthCoverInput {
  city: CityTier;
  /** Ages of the people on the family floater (you, spouse, children). */
  floaterAges: number[];
  /** Ages of parents to cover on a separate policy (0-2). */
  parentAges: number[];
  employerCover: number;
}

export interface HealthCoverResult {
  base: number;
  superTopUp: number;
  parentsBase: number;
  parentsSuperTopUp: number;
  reasons: string[];
  /** Section 80D limits that apply (old regime). */
  deduction80D: { selfFamily: number; parents: number };
}

const roundUp = (n: number, step: number) => Math.ceil(n / step) * step;

export function suggestHealthCover(input: HealthCoverInput): HealthCoverResult {
  const c = HEALTH_COVER_CONFIG;
  const ages = input.floaterAges.filter((a) => a >= 0);
  const eldest = ages.length ? Math.max(...ages) : 0;
  const reasons: string[] = [
    `${input.city === "metro" ? "Metro" : input.city === "tier2" ? "Tier-2 city" : "Tier-3 city or town"} hospital costs set the starting point.`,
  ];
  let base = c.baseByCity[input.city];
  if (ages.length >= c.largeFamilySize) {
    base += c.largeFamilyExtra;
    reasons.push(
      `${ages.length} people share one floater, so more than one claim in a year is likelier.`,
    );
  }
  if (eldest >= c.olderAge) {
    base += c.olderExtra;
    reasons.push(
      `The eldest person is ${eldest}; hospital stays get more frequent with age.`,
    );
  }
  if (input.employerCover > 0) {
    reasons.push(
      "Employer cover is not counted: it usually ends when you change or leave the job, and may be lower than it looks after sub-limits.",
    );
  }
  const parents = input.parentAges.filter((a) => a > 0);
  const seniorParent = parents.some((a) => a >= 60);
  const seniorSelf = eldest >= 60;
  if (parents.length)
    reasons.push(
      "Parents are on a separate policy so their claims do not use up your family's cover.",
    );

  return {
    base: roundUp(base, c.roundTo),
    superTopUp: c.superTopUpByCity[input.city],
    parentsBase: parents.length ? c.parentsBaseByCity[input.city] : 0,
    parentsSuperTopUp: parents.length ? c.parentsSuperTopUp : 0,
    reasons,
    deduction80D: {
      selfFamily: seniorSelf
        ? SECTION_80D.selfFamilySenior
        : SECTION_80D.selfFamily,
      parents: parents.length
        ? seniorParent
          ? SECTION_80D.parentsSenior
          : SECTION_80D.parents
        : 0,
    },
  };
}
