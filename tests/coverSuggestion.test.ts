import { describe, expect, it } from "vitest";
import { LIFE_COVER_STEP, calculateLifeCover, expensesPresentValue, suggestHealthCover, type LifeCoverInput } from "../src/calc/coverSuggestion.js";
import { HEALTH_COVER_CONFIG } from "../src/rules/health-cover-suggestions.js";

const family: LifeCoverInput = {
  age: 35,
  annualIncome: 1800000,
  monthlyExpenses: 60000,
  dependantYears: 20,
  retirementAge: 60,
  loans: 3000000,
  goals: [
    { label: "Child's education", amountToday: 2000000, years: 12 },
    { label: "Child's marriage", amountToday: 1500000, years: 20 },
  ],
  existingCover: 5000000,
  savings: 1000000,
  inflation: 6,
  returnRate: 7,
};

describe("life cover", () => {
  it("adds expenses, loans and goals, subtracts what exists, and rounds up to ₹25 lakh", () => {
    const r = calculateLifeCover(family);
    expect(r.supportYears).toBe(25);
    expect(r.need).toBe(r.expensesPv + r.loans + r.goalsPv);
    expect(r.gap).toBe(r.need - 6000000);
    expect(r.recommended % LIFE_COVER_STEP).toBe(0);
    expect(r.recommended).toBeGreaterThanOrEqual(r.gap);
    expect(r.recommended - r.gap).toBeLessThan(LIFE_COVER_STEP);
    expect(r.coverUntilAge).toBe(60);
  });

  it("never goes below zero when savings and cover exceed the need", () => {
    const r = calculateLifeCover({ ...family, existingCover: 500000000 });
    expect(r.gap).toBe(0);
    expect(r.recommended).toBe(0);
  });

  it("gives zero with no expenses, loans or goals", () => {
    const r = calculateLifeCover({ ...family, monthlyExpenses: 0, loans: 0, goals: [], existingCover: 0, savings: 0 });
    expect(r.recommended).toBe(0);
  });

  it("uses a plain sum when return equals inflation", () => {
    expect(expensesPresentValue(100000, 10, 6, 6)).toBeCloseTo(1000000, 0);
  });

  it("grows goals by inflation and discounts them at the return", () => {
    const r = calculateLifeCover({ ...family, goals: [{ label: "Goal", amountToday: 100000, years: 10 }] });
    expect(r.goals[0].future).toBe(Math.round(100000 * Math.pow(1.06, 10)));
    expect(r.goals[0].pv).toBeLessThan(r.goals[0].future);
  });
});

describe("health cover", () => {
  it("uses the city base and the super top-up from the config", () => {
    const r = suggestHealthCover({ city: "metro", floaterAges: [35, 33, 5], parentAges: [], employerCover: 0 });
    expect(r.base).toBe(HEALTH_COVER_CONFIG.baseByCity.metro);
    expect(r.superTopUp).toBe(HEALTH_COVER_CONFIG.superTopUpByCity.metro);
    expect(r.parentsBase).toBe(0);
  });

  it("adds for a large or older family and suggests a separate policy for parents", () => {
    const r = suggestHealthCover({ city: "tier3", floaterAges: [48, 45, 15, 12], parentAges: [72, 68], employerCover: 500000 });
    expect(r.base).toBe(HEALTH_COVER_CONFIG.baseByCity.tier3 + HEALTH_COVER_CONFIG.largeFamilyExtra + HEALTH_COVER_CONFIG.olderExtra);
    expect(r.parentsBase).toBeGreaterThan(0);
    expect(r.deduction80D).toEqual({ selfFamily: 25000, parents: 50000 });
  });
});
