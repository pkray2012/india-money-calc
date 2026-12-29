import { describe, expect, it } from "vitest";
import {
  annualInterestOn,
  calculateSavingsInterest,
  constantBalances,
  effectiveRateOn,
  slabFor,
  type RateSlab,
} from "../src/calc/savingsInterest.js";

// Mock slabs, not any real bank's rates.
const SLABS: RateSlab[] = [
  { from: 0, to: 100000, rate: 2.7 },
  { from: 100001, to: null, rate: 3 },
];

describe("Savings slabs", () => {
  it("tiered: each part of the balance earns its own band's rate", () => {
    // ₹1,00,000 at 2.7% + the ₹1,00,000 above it at 3%.
    expect(annualInterestOn(200000, SLABS, "tiered")).toBeCloseTo(2700 + 3000, 2);
  });

  it("whole: the whole balance earns the band it falls in", () => {
    expect(annualInterestOn(200000, SLABS, "whole")).toBeCloseTo(6000, 2);
  });

  it("a balance exactly on a slab boundary stays in the lower band", () => {
    expect(slabFor(100000, SLABS)?.rate).toBe(2.7);
    expect(annualInterestOn(100000, SLABS, "whole")).toBeCloseTo(2700, 2);
    expect(annualInterestOn(100000, SLABS, "tiered")).toBeCloseTo(2700, 2);
    expect(slabFor(100001, SLABS)?.rate).toBe(3);
  });

  it("whole-balance style jumps at the boundary; tiered does not", () => {
    const below = effectiveRateOn(100000, SLABS, "whole");
    const above = effectiveRateOn(100001, SLABS, "whole");
    expect(above - below).toBeCloseTo(0.3, 5);
    expect(effectiveRateOn(100001, SLABS, "tiered")).toBeCloseTo(2.7, 3);
  });
});

describe("Slabs written the way banks write them", () => {
  // "Up to ₹1 lakh" then "above ₹1 lakh": the second band starts at the first band's limit.
  const BANK_STYLE: RateSlab[] = [
    { from: 0, to: 100000, rate: 2.5 },
    { from: 100000, to: 500000, rate: 3 },
    { from: 500000, to: null, rate: 3.5 },
  ];

  it("puts a balance exactly on a limit in the lower band", () => {
    expect(slabFor(100000, BANK_STYLE)?.rate).toBe(2.5);
    expect(slabFor(500000, BANK_STYLE)?.rate).toBe(3);
    expect(slabFor(500001, BANK_STYLE)?.rate).toBe(3.5);
  });

  it("tiered slices do not overlap", () => {
    expect(annualInterestOn(600000, BANK_STYLE, "tiered")).toBeCloseTo(2500 + 12000 + 3500, 2);
  });
});

describe("Credit frequency", () => {
  const flat: RateSlab[] = [{ from: 0, to: null, rate: 4 }];

  it("quarterly credit compounds four times a year", () => {
    const r = calculateSavingsInterest({
      slabs: flat,
      slabStyle: "whole",
      creditFrequency: "quarterly",
      monthlyBalances: constantBalances(100000, 12),
      ageGroup: "below60",
      regime: "new",
    });
    expect(r.credits).toHaveLength(4);
    // 1% a quarter, compounded at each credit.
    expect(r.totalInterest).toBeCloseTo(100000 * (1.01 ** 4 - 1), 0);
    expect(r.credits[0].label).toBe("Months 1-3");
  });

  it("monthly credit earns slightly more than quarterly on the same rate", () => {
    const base = { slabs: flat, slabStyle: "whole" as const, monthlyBalances: constantBalances(100000, 12), ageGroup: "below60" as const, regime: "new" as const };
    const monthly = calculateSavingsInterest({ ...base, creditFrequency: "monthly" });
    const quarterly = calculateSavingsInterest({ ...base, creditFrequency: "quarterly" });
    expect(monthly.credits).toHaveLength(12);
    expect(monthly.totalInterest).toBeGreaterThan(quarterly.totalInterest);
    expect(monthly.totalInterest).toBeCloseTo(100000 * ((1 + 0.04 / 12) ** 12 - 1), 0);
  });

  it("a period that is not a whole number of quarters credits the remainder at the end", () => {
    const r = calculateSavingsInterest({
      slabs: flat,
      slabStyle: "whole",
      creditFrequency: "quarterly",
      monthlyBalances: constantBalances(100000, 7),
      ageGroup: "below60",
      regime: "new",
    });
    expect(r.credits.map((c) => c.label)).toEqual(["Months 1-3", "Months 4-6", "Month 7"]);
    expect(r.credits.reduce((s, c) => s + c.interest, 0)).toBeCloseTo(r.totalInterest, 2);
  });

  it("a changing balance is followed month by month", () => {
    const r = calculateSavingsInterest({
      slabs: flat,
      slabStyle: "whole",
      creditFrequency: "quarterly",
      monthlyBalances: [120000, 0, 0],
      ageGroup: "below60",
      regime: "new",
    });
    expect(r.totalInterest).toBeCloseTo(400, 2); // one month of 4% on ₹1.2 lakh
  });
});

describe("Tax on savings interest", () => {
  const rich: RateSlab[] = [{ from: 0, to: null, rate: 4 }];
  const run = (balance: number, ageGroup: "below60" | "senior", regime: "new" | "old", months = 12) =>
    calculateSavingsInterest({
      slabs: rich,
      slabStyle: "whole",
      creditFrequency: "quarterly",
      monthlyBalances: constantBalances(balance, months),
      ageGroup,
      regime,
    });

  it("80TTA caps the deduction at ₹10,000 below 60 (old regime)", () => {
    const r = run(1000000, "below60", "old"); // about ₹40,600 interest
    expect(r.deductionSection).toBe("80TTA");
    expect(r.deduction).toBe(10000);
    expect(r.taxableInterest).toBeCloseTo(r.totalInterest - 10000, 2);
  });

  it("80TTB caps the deduction at ₹50,000 for seniors (old regime)", () => {
    const r = run(2000000, "senior", "old"); // about ₹81,200 interest
    expect(r.deductionSection).toBe("80TTB");
    expect(r.deduction).toBe(50000);
  });

  it("the deduction never exceeds the interest", () => {
    const r = run(50000, "below60", "old");
    expect(r.deduction).toBe(r.totalInterest);
    expect(r.taxableInterest).toBe(0);
  });

  it("no deduction under the new regime", () => {
    const r = run(1000000, "senior", "new");
    expect(r.deductionSection).toBeNull();
    expect(r.deduction).toBe(0);
    expect(r.taxableInterest).toBe(r.totalInterest);
  });

  it("applies the limit once per year over a longer period", () => {
    const r = run(1000000, "below60", "old", 24);
    expect(r.yearlyInterest).toHaveLength(2);
    expect(r.deduction).toBe(20000);
  });

  it("guards against junk input", () => {
    const r = calculateSavingsInterest({
      slabs: [{ from: 0, to: null, rate: NaN }],
      slabStyle: "tiered",
      creditFrequency: "quarterly",
      monthlyBalances: [NaN, -5, Infinity],
      ageGroup: "below60",
      regime: "old",
    });
    expect(r.totalInterest).toBe(0);
    expect(Number.isFinite(r.effectiveAnnualYield)).toBe(true);
  });
});
