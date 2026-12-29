import { describe, expect, it } from "vitest";
import { calculateElss, lockedSipValue } from "../src/calc/elss.js";
import { calculateLumpsum, calculateSip } from "../src/calc/investment.js";

describe("calculateElss", () => {
  it("SIP: growth reuses calculateSip, tax saved = min(annual, 1.5L) x slab x 1.04", () => {
    const r = calculateElss({ mode: "sip", amount: 10000, expectedReturn: 12, years: 5, regime: "old", slab: 30 });
    const sip = calculateSip({ monthlyInvestment: 10000, expectedReturn: 12, years: 5 });
    expect(r.maturityValue).toBe(sip.totalValue);
    expect(r.invested).toBe(600000);
    expect(r.deductionPerYear).toBe(120000);
    expect(r.taxSavedPerYear).toBeCloseTo(120000 * 0.3 * 1.04, 2); // 37,440
    expect(r.totalTaxSaved).toBeCloseTo(37440 * 5, 2);
    expect(r.investedAbove80C).toBe(0);
  });

  it("caps the deduction at ₹1,50,000 a year and shares it with other 80C investments", () => {
    const r = calculateElss({ mode: "sip", amount: 20000, expectedReturn: 12, years: 3, regime: "old", slab: 20 });
    expect(r.deductionPerYear).toBe(150000);
    expect(r.taxSavedPerYear).toBe(31200); // 1,50,000 x 20% x 1.04
    expect(r.investedAbove80C).toBe(720000 - 450000);
    const shared = calculateElss({
      mode: "sip",
      amount: 20000,
      expectedReturn: 12,
      years: 3,
      regime: "old",
      slab: 20,
      other80C: 100000,
    });
    expect(shared.room80C).toBe(50000);
    expect(shared.taxSavedPerYear).toBe(10400);
    const full = calculateElss({ mode: "sip", amount: 5000, expectedReturn: 12, years: 3, regime: "old", slab: 5, other80C: 200000 });
    expect(full.totalTaxSaved).toBe(0);
  });

  it("saves nothing under the new regime", () => {
    const r = calculateElss({ mode: "sip", amount: 12500, expectedReturn: 12, years: 10, regime: "new", slab: 30 });
    expect(r.taxSavedPerYear).toBe(0);
    expect(r.totalTaxSaved).toBe(0);
    expect(r.yearly.every((y) => y.deduction === 0 && y.taxSaved === 0)).toBe(true);
  });

  it("lumpsum: deduction only in year 1, growth reuses calculateLumpsum, unlocked after 3 years", () => {
    const r = calculateElss({ mode: "lumpsum", amount: 200000, expectedReturn: 12, years: 3, regime: "old", slab: 30 });
    const lump = calculateLumpsum({ investment: 200000, expectedReturn: 12, years: 3 });
    expect(r.maturityValue).toBe(lump.totalValue);
    expect(r.totalTaxSaved).toBe(46800); // 1,50,000 x 30% x 1.04
    expect(r.yearly.map((y) => y.taxSaved)).toEqual([46800, 0, 0]);
    expect(r.lockedValue).toBe(0);
    expect(r.yearly[0].lockedValue).toBe(r.yearly[0].value);
    expect(r.yearly[2].lockedValue).toBe(0);
  });

  it("SIP lock-in: the last 35 instalments are still locked at the end", () => {
    // At 0% each locked instalment is worth its cost.
    const r = calculateElss({ mode: "sip", amount: 1000, expectedReturn: 0, years: 5, regime: "old", slab: 20 });
    expect(r.lockedValue).toBe(35000);
    expect(r.unlockedValue).toBe(25000);
    expect(r.unlockedCost).toBe(25000);
    expect(r.fullyUnlockedAfterMonths).toBe(59 + 36);
    // After exactly 3 years only the first instalment has unlocked.
    expect(lockedSipValue(1000, 0, 36)).toBe(35000);
    expect(lockedSipValue(1000, 0, 12)).toBe(12000);
    expect(r.yearly[0].lockedValue).toBe(12000);
  });

  it("LTCG: 12.5% plus cess on unlocked gains above ₹1,25,000", () => {
    const r = calculateElss({ mode: "lumpsum", amount: 1000000, expectedReturn: 12, years: 5, regime: "new", slab: 30 });
    const gain = r.maturityValue - 1000000;
    expect(r.ltcgGain).toBeCloseTo(gain, 1);
    expect(r.ltcgTaxable).toBeCloseTo(gain - 125000, 1);
    expect(r.ltcgTax).toBeCloseTo((gain - 125000) * 0.125 * 1.04, 1);
    const small = calculateElss({ mode: "lumpsum", amount: 100000, expectedReturn: 10, years: 3, regime: "old", slab: 5 });
    expect(small.ltcgTax).toBe(0);
  });

  it("yearly rows sum to the totals", () => {
    const r = calculateElss({ mode: "sip", amount: 7000, expectedReturn: 11, years: 8, regime: "old", slab: 20 });
    const invested = r.yearly.reduce((s, y) => s + y.investedInYear, 0);
    const saved = r.yearly.reduce((s, y) => s + y.taxSaved, 0);
    expect(invested).toBeCloseTo(r.invested, 1);
    expect(saved).toBeCloseTo(r.totalTaxSaved, 1);
    expect(r.yearly[r.yearly.length - 1].value).toBe(r.maturityValue);
    expect(r.yearly[r.yearly.length - 1].lockedValue).toBeCloseTo(r.lockedValue, 1);
  });

  it("guards bad and huge input", () => {
    const bad = calculateElss({
      mode: "sip",
      amount: NaN,
      expectedReturn: Infinity,
      years: -3,
      regime: "old",
      slab: 7 as never,
    });
    expect(Number.isFinite(bad.maturityValue)).toBe(true);
    expect(bad.maturityValue).toBe(0);
    const huge = calculateElss({ mode: "lumpsum", amount: 1e9, expectedReturn: 30, years: 40, regime: "old", slab: 30 });
    expect(Number.isFinite(huge.ltcgTax)).toBe(true);
    expect(huge.totalTaxSaved).toBe(46800);
  });
});
