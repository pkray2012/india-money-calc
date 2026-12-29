import { describe, expect, it } from "vitest";
import {
  MAX_INVESTMENT_YEARS,
  PPF_MAX_ANNUAL,
  calculateCagr,
  calculateFd,
  calculateLumpsum,
  calculatePpf,
  calculateSip,
} from "../src/calc/investment.js";

/**
 * A second, independent implementation of each formula, written in closed form
 * rather than by simulation. The engine simulates month by month so that its
 * tables and its headline figures cannot disagree; these check that the
 * simulation lands where the algebra says it should.
 */
const closedForm = {
  sip: (p: number, annualPct: number, years: number) => {
    const i = annualPct / 12 / 100;
    const n = Math.round(years * 12);
    if (i === 0) return p * n;
    return p * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
  },
  lumpsum: (p: number, annualPct: number, years: number) =>
    p * Math.pow(1 + annualPct / 100, years),
  fd: (p: number, annualPct: number, months: number, n: number) =>
    p * Math.pow(1 + annualPct / 100 / n, (n * months) / 12),
  cagr: (a: number, b: number, years: number) => (Math.pow(b / a, 1 / years) - 1) * 100,
};

/** Every number the engine can hand to the UI must be a real, finite number. */
function assertClean(value: unknown, label: string) {
  expect(typeof value, `${label} is a number`).toBe("number");
  expect(Number.isFinite(value as number), `${label} is finite`).toBe(true);
  expect(Number.isNaN(value as number), `${label} is not NaN`).toBe(false);
}

describe("SIP", () => {
  it("matches the closed-form annuity-due formula", () => {
    for (const [p, r, y] of [
      [5000, 12, 10],
      [1000, 8, 5],
      [25000, 15, 20],
      [500, 6.5, 3],
    ] as const) {
      const got = calculateSip({ monthlyInvestment: p, expectedReturn: r, years: y });
      // Within a rupee: the engine rounds each yearly row, the formula does not.
      expect(Math.abs(got.totalValue - closedForm.sip(p, r, y))).toBeLessThan(1);
    }
  });

  it("invests the instalment every month and reports the total", () => {
    const r = calculateSip({ monthlyInvestment: 5000, expectedReturn: 12, years: 10 });
    expect(r.investedAmount).toBe(5000 * 120);
    expect(r.months).toBe(120);
    expect(r.totalValue).toBeGreaterThan(r.investedAmount);
    expect(r.estimatedReturns).toBe(Math.round((r.totalValue - r.investedAmount) * 100) / 100);
  });

  it("returns exactly the amount invested at 0% return", () => {
    const r = calculateSip({ monthlyInvestment: 2000, expectedReturn: 0, years: 5 });
    expect(r.totalValue).toBe(120000);
    expect(r.estimatedReturns).toBe(0);
  });

  it("the yearly table ends at the headline value", () => {
    const r = calculateSip({ monthlyInvestment: 7500, expectedReturn: 11, years: 12 });
    expect(r.yearly).toHaveLength(12);
    expect(r.yearly.at(-1)!.value).toBe(r.totalValue);
    expect(r.yearly.at(-1)!.investedToDate).toBe(r.investedAmount);
  });

  it("applies an annual step-up at each anniversary", () => {
    const flat = calculateSip({ monthlyInvestment: 5000, expectedReturn: 12, years: 5 });
    const stepped = calculateSip({
      monthlyInvestment: 5000,
      expectedReturn: 12,
      years: 5,
      annualStepUpPercent: 10,
    });
    expect(stepped.investedAmount).toBeGreaterThan(flat.investedAmount);
    expect(stepped.finalInstalment).toBeCloseTo(5000 * Math.pow(1.1, 4), 2);
    // First year's instalment is untouched by the step-up.
    expect(stepped.yearly[0].invested).toBe(60000);
  });

  it("survives zero, negative, NaN and Infinity inputs", () => {
    for (const bad of [
      { monthlyInvestment: 0, expectedReturn: 12, years: 10 },
      { monthlyInvestment: -5000, expectedReturn: 12, years: 10 },
      { monthlyInvestment: 5000, expectedReturn: -8, years: 10 },
      { monthlyInvestment: 5000, expectedReturn: 12, years: 0 },
      { monthlyInvestment: NaN, expectedReturn: 12, years: 10 },
      { monthlyInvestment: 5000, expectedReturn: Infinity, years: 10 },
      { monthlyInvestment: 5000, expectedReturn: 12, years: Infinity },
    ]) {
      const r = calculateSip(bad);
      assertClean(r.totalValue, `totalValue for ${JSON.stringify(bad)}`);
      assertClean(r.investedAmount, "investedAmount");
      assertClean(r.estimatedReturns, "estimatedReturns");
      expect(r.totalValue).toBeGreaterThanOrEqual(0);
      r.yearly.forEach((row) => assertClean(row.value, "yearly value"));
    }
  });

  it("clamps an absurd horizon instead of building an unbounded table", () => {
    const r = calculateSip({ monthlyInvestment: 1000, expectedReturn: 10, years: 100000 });
    expect(r.yearly.length).toBeLessThanOrEqual(MAX_INVESTMENT_YEARS);
    assertClean(r.totalValue, "totalValue");
  });
});

describe("lumpsum", () => {
  it("matches the closed-form compound formula", () => {
    for (const [p, r, y] of [
      [100000, 12, 10],
      [50000, 8, 5],
      [1000000, 15, 25],
    ] as const) {
      const got = calculateLumpsum({ investment: p, expectedReturn: r, years: y });
      expect(Math.abs(got.totalValue - closedForm.lumpsum(p, r, y))).toBeLessThan(1);
    }
  });

  it("doubles at roughly the rule-of-72 point", () => {
    // 12% for 6 years should be close to, and above, a double.
    const r = calculateLumpsum({ investment: 100000, expectedReturn: 12, years: 6 });
    expect(r.totalValue).toBeGreaterThan(190000);
    expect(r.totalValue).toBeLessThan(210000);
  });

  it("returns the investment unchanged at 0% or 0 years", () => {
    expect(calculateLumpsum({ investment: 100000, expectedReturn: 0, years: 10 }).totalValue).toBe(100000);
    expect(calculateLumpsum({ investment: 100000, expectedReturn: 12, years: 0 }).totalValue).toBe(100000);
  });

  it("handles a fractional horizon and ends the table at the headline value", () => {
    const r = calculateLumpsum({ investment: 100000, expectedReturn: 10, years: 3.5 });
    expect(r.yearly.at(-1)!.value).toBe(r.totalValue);
  });

  it("survives invalid input", () => {
    for (const bad of [
      { investment: NaN, expectedReturn: 12, years: 10 },
      { investment: -1, expectedReturn: 12, years: 10 },
      { investment: 100000, expectedReturn: NaN, years: 10 },
      { investment: 100000, expectedReturn: 12, years: Infinity },
    ]) {
      const r = calculateLumpsum(bad);
      assertClean(r.totalValue, "totalValue");
      assertClean(r.estimatedReturns, "estimatedReturns");
    }
  });
});

describe("FD", () => {
  it("matches the closed-form compound formula at each frequency", () => {
    for (const n of [1, 2, 4, 12] as const) {
      const got = calculateFd({ deposit: 500000, annualRate: 7.25, months: 60, frequency: n });
      expect(Math.abs(got.maturityValue - closedForm.fd(500000, 7.25, 60, n))).toBeLessThan(1);
    }
  });

  it("compounds more often for a higher maturity value", () => {
    const v = ([1, 2, 4, 12] as const).map(
      (n) => calculateFd({ deposit: 100000, annualRate: 7, months: 60, frequency: n }).maturityValue,
    );
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
  });

  it("reports the effective annual yield implied by the compounding", () => {
    const q = calculateFd({ deposit: 100000, annualRate: 8, months: 12, frequency: 4 });
    // 8% compounded quarterly is 8.24% effective.
    expect(q.effectiveAnnualRate).toBeCloseTo(8.24, 2);
    const y = calculateFd({ deposit: 100000, annualRate: 8, months: 12, frequency: 1 });
    expect(y.effectiveAnnualRate).toBeCloseTo(8, 2);
  });

  it("does not compound a payout (non-cumulative) FD", () => {
    const r = calculateFd({ deposit: 100000, annualRate: 7, months: 36, frequency: 4, payout: true });
    expect(r.maturityValue).toBe(100000);
    expect(r.interestEarned).toBeCloseTo(21000, 0);
    expect(r.payoutPerPeriod).toBeCloseTo(21000 / 12, 0);
  });

  it("earns nothing at 0% and nothing over 0 months", () => {
    expect(calculateFd({ deposit: 100000, annualRate: 0, months: 60, frequency: 4 }).interestEarned).toBe(0);
    expect(calculateFd({ deposit: 100000, annualRate: 7, months: 0, frequency: 4 }).interestEarned).toBe(0);
  });

  it("falls back to quarterly for an unknown frequency and survives invalid input", () => {
    const odd = calculateFd({
      deposit: 100000,
      annualRate: 7,
      months: 12,
      frequency: 7 as unknown as 4,
    });
    expect(odd.frequency).toBe(4);
    for (const bad of [
      { deposit: NaN, annualRate: 7, months: 12, frequency: 4 as const },
      { deposit: 100000, annualRate: Infinity, months: 12, frequency: 4 as const },
      { deposit: 100000, annualRate: 7, months: -5, frequency: 4 as const },
      { deposit: 100000, annualRate: 7, months: 1e9, frequency: 4 as const },
    ]) {
      const r = calculateFd(bad);
      assertClean(r.maturityValue, "maturityValue");
      assertClean(r.interestEarned, "interestEarned");
      assertClean(r.effectiveAnnualRate, "effectiveAnnualRate");
      expect(r.yearly.length).toBeLessThanOrEqual(MAX_INVESTMENT_YEARS + 1);
    }
  });
});

describe("PPF", () => {
  it("credits interest once a year, not month by month", () => {
    // 12 x 12,500 at 7.1%, deposited on or before the 5th.
    const r = calculatePpf({
      deposit: 12500,
      annualRate: 7.1,
      years: 1,
      frequency: "monthly",
      onOrBeforeFifth: true,
    });
    // Month m carries a balance of m x 12,500, so the year's interest is
    // 12,500 x (1+2+...+12) x 7.1/1200 = 12,500 x 78 x 0.0059166...
    const expected = 12500 * 78 * (7.1 / 12 / 100);
    expect(r.totalInterest).toBeCloseTo(expected, 1);
    expect(r.maturityValue).toBeCloseTo(150000 + expected, 1);
  });

  it("pays less when deposits land after the 5th", () => {
    const early = calculatePpf({ deposit: 12500, annualRate: 7.1, years: 15, frequency: "monthly", onOrBeforeFifth: true });
    const late = calculatePpf({ deposit: 12500, annualRate: 7.1, years: 15, frequency: "monthly", onOrBeforeFifth: false });
    expect(early.maturityValue).toBeGreaterThan(late.maturityValue);
    expect(early.totalDeposited).toBe(late.totalDeposited);
  });

  it("a yearly deposit made early beats the same amount spread monthly", () => {
    const yearly = calculatePpf({ deposit: 150000, annualRate: 7.1, years: 15, frequency: "yearly" });
    const monthly = calculatePpf({ deposit: 12500, annualRate: 7.1, years: 15, frequency: "monthly" });
    expect(yearly.maturityValue).toBeGreaterThan(monthly.maturityValue);
    expect(yearly.totalDeposited).toBe(monthly.totalDeposited);
  });

  it("caps the deposit at the statutory annual maximum", () => {
    const r = calculatePpf({ deposit: 50000, annualRate: 7.1, years: 15, frequency: "monthly" });
    expect(r.annualDeposit).toBe(PPF_MAX_ANNUAL);
    expect(r.cappedToMaximum).toBe(true);
    expect(r.totalDeposited).toBe(PPF_MAX_ANNUAL * 15);
  });

  it("flags a deposit below the statutory annual minimum", () => {
    const r = calculatePpf({ deposit: 20, annualRate: 7.1, years: 15, frequency: "monthly" });
    expect(r.belowMinimum).toBe(true);
  });

  it("reconciles: deposits plus interest equals the maturity value", () => {
    for (const years of [1, 5, 15, 20, 25]) {
      const r = calculatePpf({ deposit: 12500, annualRate: 7.1, years, frequency: "monthly" });
      expect(r.maturityValue).toBeCloseTo(r.totalDeposited + r.totalInterest, 0);
      expect(r.yearly).toHaveLength(years);
      expect(r.yearly.at(-1)!.closingBalance).toBe(r.maturityValue);
      // Each year's closing balance is its opening plus deposits plus interest.
      for (const row of r.yearly) {
        expect(row.closingBalance).toBeCloseTo(row.openingBalance + row.deposited + row.interest, 0);
      }
    }
  });

  it("earns nothing at 0% but still records the deposits", () => {
    const r = calculatePpf({ deposit: 12500, annualRate: 0, years: 15, frequency: "monthly" });
    expect(r.totalInterest).toBe(0);
    expect(r.maturityValue).toBe(150000 * 15);
  });

  it("survives invalid input", () => {
    for (const bad of [
      { deposit: NaN, annualRate: 7.1, years: 15, frequency: "monthly" as const },
      { deposit: 12500, annualRate: NaN, years: 15, frequency: "monthly" as const },
      { deposit: 12500, annualRate: 7.1, years: 0, frequency: "monthly" as const },
      { deposit: 12500, annualRate: 7.1, years: Infinity, frequency: "monthly" as const },
      { deposit: -100, annualRate: 7.1, years: 15, frequency: "yearly" as const },
    ]) {
      const r = calculatePpf(bad);
      assertClean(r.maturityValue, "maturityValue");
      assertClean(r.totalInterest, "totalInterest");
      expect(r.yearly.length).toBeGreaterThan(0);
      expect(r.yearly.length).toBeLessThanOrEqual(MAX_INVESTMENT_YEARS);
      r.yearly.forEach((row) => assertClean(row.closingBalance, "closing balance"));
    }
  });
});

describe("CAGR", () => {
  it("matches the closed-form formula", () => {
    for (const [a, b, y] of [
      [100000, 200000, 5],
      [50000, 45000, 3],
      [250000, 1000000, 10],
    ] as const) {
      const got = calculateCagr({ initialValue: a, finalValue: b, years: y });
      expect(got.cagr).toBeCloseTo(closedForm.cagr(a, b, y), 1);
    }
  });

  it("returns a known value: doubling in 5 years is about 14.87%", () => {
    const r = calculateCagr({ initialValue: 100000, finalValue: 200000, years: 5 });
    expect(r.cagr).toBeCloseTo(14.87, 1);
    expect(r.absoluteGrowth).toBe(100);
    expect(r.totalGain).toBe(100000);
  });

  it("goes negative when the value fell", () => {
    const r = calculateCagr({ initialValue: 100000, finalValue: 80000, years: 4 });
    expect(r.cagr).toBeLessThan(0);
    expect(r.totalGain).toBe(-20000);
    expect(r.ok).toBe(true);
  });

  it("is zero when nothing changed", () => {
    const r = calculateCagr({ initialValue: 100000, finalValue: 100000, years: 7 });
    expect(r.cagr).toBe(0);
  });

  it("refuses rather than returning Infinity or NaN", () => {
    const zeroStart = calculateCagr({ initialValue: 0, finalValue: 100000, years: 5 });
    expect(zeroStart.ok).toBe(false);
    expect(zeroStart.cagr).toBe(0);
    expect(zeroStart.reason).toBeTruthy();

    const zeroYears = calculateCagr({ initialValue: 100000, finalValue: 200000, years: 0 });
    expect(zeroYears.ok).toBe(false);
    expect(zeroYears.cagr).toBe(0);

    const total = calculateCagr({ initialValue: 100000, finalValue: 0, years: 5 });
    expect(total.ok).toBe(true);
    expect(total.cagr).toBe(-100);
  });

  it("survives invalid input", () => {
    for (const bad of [
      { initialValue: NaN, finalValue: 100000, years: 5 },
      { initialValue: 100000, finalValue: NaN, years: 5 },
      { initialValue: 100000, finalValue: 200000, years: NaN },
      { initialValue: Infinity, finalValue: 200000, years: 5 },
      { initialValue: 100000, finalValue: Infinity, years: 5 },
    ]) {
      const r = calculateCagr(bad);
      assertClean(r.cagr, "cagr");
      assertClean(r.absoluteGrowth, "absoluteGrowth");
      assertClean(r.totalGain, "totalGain");
      r.yearly.forEach((row) => assertClean(row.value, "projected value"));
    }
  });

  it("projects a path that lands on the final value", () => {
    const r = calculateCagr({ initialValue: 100000, finalValue: 250000, years: 8 });
    expect(r.yearly).toHaveLength(8);
    expect(r.yearly.at(-1)!.value).toBe(250000);
    expect(r.yearly[3].value).toBeCloseTo(100000 * Math.pow(2.5, 0.5), 0);
  });
});
