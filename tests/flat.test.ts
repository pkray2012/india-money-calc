import { describe, expect, it } from "vitest";
import {
  calculateFlatRate,
  compareFlatVsReducing,
  equivalentReducingRate,
} from "../src/calc/flat.js";
import { calculateAffordability, calculateLoan, emiExact } from "../src/calc/emi.js";

describe("flat rate", () => {
  it("charges interest on the full principal for the whole tenure", () => {
    // 1,00,000 at 10% flat for 3 years = 30,000 interest, 1,30,000 repaid.
    const r = calculateFlatRate({ principal: 100000, flatRate: 10, months: 36 });
    expect(r.totalInterest).toBe(30000);
    expect(r.totalPayment).toBe(130000);
    expect(r.emi).toBe(Math.round(130000 / 36));
  });

  it("handles 0% flat", () => {
    const r = calculateFlatRate({ principal: 60000, flatRate: 0, months: 12 });
    expect(r.totalInterest).toBe(0);
    expect(r.emi).toBe(5000);
    expect(r.equivalentReducingRate).toBe(0);
  });

  it("returns zeroes for invalid input", () => {
    for (const input of [
      { principal: 0, flatRate: 10, months: 12 },
      { principal: 100000, flatRate: 10, months: 0 },
      { principal: NaN, flatRate: 10, months: 12 },
      { principal: 100000, flatRate: 10, months: Infinity },
    ]) {
      const r = calculateFlatRate(input);
      expect(Number.isFinite(r.emi)).toBe(true);
      expect(Number.isFinite(r.totalInterest)).toBe(true);
    }
  });

  it("caps an absurd tenure", () => {
    const r = calculateFlatRate({ principal: 100000, flatRate: 10, months: 50_000_000 });
    expect(r.months).toBeLessThanOrEqual(600);
  });
});

describe("equivalent reducing rate", () => {
  it("recovers the rate that produces a given EMI", () => {
    // Build an EMI from a known reducing rate, then solve back for it.
    const emi = emiExact({ principal: 500000, annualRate: 12, months: 60 });
    expect(equivalentReducingRate(500000, emi, 60)).toBeCloseTo(12, 1);
  });

  it("is always higher than the flat rate it came from", () => {
    for (const flatRate of [5, 8, 10, 12, 15]) {
      for (const months of [12, 24, 36, 60]) {
        const r = calculateFlatRate({ principal: 300000, flatRate, months });
        expect(r.equivalentReducingRate).toBeGreaterThan(flatRate);
      }
    }
  });

  it("roughly doubles the quoted rate on a long flat loan", () => {
    // The standard rule of thumb: a flat rate is worth nearly twice as much
    // in reducing-balance terms over a multi-year tenure.
    const r = calculateFlatRate({ principal: 500000, flatRate: 10, months: 60 });
    expect(r.equivalentReducingRate).toBeGreaterThan(17);
    expect(r.equivalentReducingRate).toBeLessThan(19);
  });

  it("returns 0 when the EMI implies no interest", () => {
    expect(equivalentReducingRate(100000, 100000 / 12, 12)).toBe(0);
    expect(equivalentReducingRate(0, 1000, 12)).toBe(0);
  });
});

describe("flat vs reducing comparison", () => {
  it("shows the flat structure costing more at the same quoted rate", () => {
    const r = compareFlatVsReducing({
      principal: 500000,
      flatRate: 10,
      reducingRate: 10,
      months: 60,
    });
    expect(r.flat.totalPayment).toBeGreaterThan(r.reducing.totalPayment);
    expect(r.extraCost).toBeGreaterThan(0);
    expect(r.extraCost).toBeCloseTo(r.flat.totalPayment - r.reducing.totalPayment, 2);
  });

  it("can favour the flat quote when its rate is low enough", () => {
    const r = compareFlatVsReducing({
      principal: 500000,
      flatRate: 5,
      reducingRate: 12,
      months: 60,
    });
    expect(r.extraCost).toBeLessThan(0);
  });
});

/**
 * Phase 3: the two decision calculators answer a question rather than emit a
 * number, so these check the relationships a reader is being asked to trust,
 * not just individual values.
 */
describe("eligibility, as a decision", () => {
  it("eligible loan scales with the FOIR the lender applies", () => {
    const at = (foir: number) =>
      calculateAffordability({
        monthlyIncome: 100000,
        existingEmis: 10000,
        annualRate: 8.5,
        months: 240,
        foirPercent: foir,
      }).loanAmount;
    expect(at(40)).toBeLessThan(at(50));
    expect(at(50)).toBeLessThan(at(60));
  });

  it("existing EMIs come straight off the budget", () => {
    const clean = calculateAffordability({
      monthlyIncome: 100000,
      existingEmis: 0,
      annualRate: 8.5,
      months: 240,
      foirPercent: 50,
    });
    const loaded = calculateAffordability({
      monthlyIncome: 100000,
      existingEmis: 20000,
      annualRate: 8.5,
      months: 240,
      foirPercent: 50,
    });
    expect(clean.emiBudget).toBe(loaded.emiBudget);
    expect(clean.affordableEmi - loaded.affordableEmi).toBe(20000);
  });

  it("reports no headroom rather than a negative loan when EMIs exceed the budget", () => {
    const r = calculateAffordability({
      monthlyIncome: 50000,
      existingEmis: 40000,
      annualRate: 12,
      months: 60,
      foirPercent: 50,
    });
    expect(r.affordableEmi).toBe(0);
    expect(r.loanAmount).toBe(0);
    expect(Number.isFinite(r.loanAmount)).toBe(true);
  });

  it("the eligible loan, put back through the EMI formula, returns the EMI it was built from", () => {
    for (const [income, existing, rate, months] of [
      [100000, 10000, 8.5, 240],
      [60000, 0, 14, 48],
      [250000, 45000, 9.5, 84],
    ] as const) {
      const r = calculateAffordability({
        monthlyIncome: income,
        existingEmis: existing,
        annualRate: rate,
        months,
        foirPercent: 50,
      });
      const back = calculateLoan({ principal: r.loanAmount, annualRate: rate, months });
      // Within a rupee of rounding: the eligible loan really does cost that EMI.
      expect(Math.abs(back.emi - r.affordableEmi)).toBeLessThanOrEqual(1);
    }
  });

  it("survives invalid input without producing NaN", () => {
    for (const bad of [
      { monthlyIncome: NaN, existingEmis: 0, annualRate: 8.5, months: 240, foirPercent: 50 },
      { monthlyIncome: 100000, existingEmis: Infinity, annualRate: 8.5, months: 240, foirPercent: 50 },
      { monthlyIncome: 100000, existingEmis: 0, annualRate: 8.5, months: 0, foirPercent: 50 },
      { monthlyIncome: 100000, existingEmis: 0, annualRate: 8.5, months: 240, foirPercent: 0 },
    ]) {
      const r = calculateAffordability(bad);
      expect(Number.isFinite(r.loanAmount)).toBe(true);
      expect(Number.isFinite(r.affordableEmi)).toBe(true);
      expect(Number.isFinite(r.emiBudget)).toBe(true);
      expect(r.loanAmount).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("flat vs reducing, as a decision", () => {
  it("a flat rate always costs more than the same number quoted as reducing", () => {
    for (const [p, rate, months] of [
      [100000, 10, 24],
      [500000, 7.5, 60],
      [250000, 12, 36],
      [1000000, 9, 84],
    ] as const) {
      const r = compareFlatVsReducing({
        principal: p,
        flatRate: rate,
        reducingRate: rate,
        months,
      });
      expect(r.extraCost).toBeGreaterThan(0);
      expect(r.flat.totalInterest).toBeGreaterThan(r.reducing.totalInterest);
      // And the flat quote's true reducing-balance rate is higher than the
      // number on the brochure. That is the whole point of the page.
      expect(r.flat.equivalentReducingRate).toBeGreaterThan(rate);
    }
  });

  it("the rupee cost of a flat rate grows with tenure", () => {
    const extra = (months: number) =>
      compareFlatVsReducing({ principal: 500000, flatRate: 10, reducingRate: 10, months }).extraCost;
    let previous = 0;
    for (const months of [6, 12, 24, 36, 48, 60, 84, 120]) {
      const cost = extra(months);
      expect(cost).toBeGreaterThan(previous);
      previous = cost;
    }
  });

  it("the equivalent reducing rate is NOT monotonic in tenure - it peaks and falls", () => {
    // Worth pinning down, because the intuitive claim ("the longer the loan,
    // the worse a flat rate looks as a rate") is false. A flat quote converts
    // to roughly 1.7x to 1.8x in reducing-balance terms across retail tenures,
    // peaking around two years and easing off after. What keeps growing is the
    // rupee cost, checked above.
    const eq = (months: number) =>
      compareFlatVsReducing({ principal: 500000, flatRate: 10, reducingRate: 10, months })
        .flat.equivalentReducingRate;
    const peak = eq(24);
    expect(peak).toBeGreaterThan(eq(6));
    expect(peak).toBeGreaterThan(eq(12));
    expect(peak).toBeGreaterThan(eq(60));
    expect(peak).toBeGreaterThan(eq(120));
    for (const months of [6, 12, 24, 36, 48, 60, 84, 120]) {
      const ratio = eq(months) / 10;
      expect(ratio).toBeGreaterThan(1.5);
      expect(ratio).toBeLessThan(1.9);
    }
  });

  it("the two structures meet when the reducing rate equals the flat equivalent", () => {
    const first = compareFlatVsReducing({
      principal: 300000,
      flatRate: 11,
      reducingRate: 11,
      months: 48,
    });
    const matched = compareFlatVsReducing({
      principal: 300000,
      flatRate: 11,
      reducingRate: first.flat.equivalentReducingRate,
      months: 48,
    });
    expect(Math.abs(matched.flat.emi - matched.reducing.emi)).toBeLessThanOrEqual(1);
    expect(Math.abs(matched.extraCost)).toBeLessThanOrEqual(48);
  });

  it("stays finite on nonsense input", () => {
    for (const bad of [
      { principal: NaN, flatRate: 10, reducingRate: 10, months: 24 },
      { principal: 100000, flatRate: Infinity, reducingRate: 10, months: 24 },
      { principal: 100000, flatRate: 10, reducingRate: 10, months: 0 },
      { principal: 100000, flatRate: 10, reducingRate: 10, months: 1e9 },
    ]) {
      const r = compareFlatVsReducing(bad);
      for (const v of [
        r.extraCost,
        r.flat.emi,
        r.flat.totalInterest,
        r.flat.equivalentReducingRate,
        r.reducing.emi,
        r.reducing.totalInterest,
      ]) {
        expect(Number.isFinite(v)).toBe(true);
        expect(Number.isNaN(v)).toBe(false);
      }
    }
  });
});
