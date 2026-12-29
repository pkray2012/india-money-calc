import { describe, expect, it } from "vitest";
import {
  calculateDebtPayoff,
  simulateStrategy,
  targetOrder,
  MAX_PAYOFF_MONTHS,
  type Debt,
} from "../src/calc/debtPayoff.js";
import { calculateLoan, round2 } from "../src/calc/emi.js";

const defaults: Debt[] = [
  { name: "Credit card", balance: 80000, annualRate: 36, minPayment: 4000 },
  { name: "Personal loan", balance: 300000, annualRate: 14, minPayment: 10250 },
  { name: "Consumer durable loan", balance: 45000, annualRate: 15, minPayment: 4100 },
];

describe("debt payoff engine", () => {
  it("orders targets correctly for each strategy", () => {
    expect(targetOrder(defaults, "avalanche")).toEqual([0, 2, 1]);
    expect(targetOrder(defaults, "snowball")).toEqual([2, 0, 1]);
  });

  it("both strategies pay every debt to zero", () => {
    const r = calculateDebtPayoff({ debts: defaults, extraMonthly: 5000 });
    for (const s of [r.avalanche, r.snowball, r.minimumsOnly]) {
      expect(s.debtFree).toBe(true);
      expect(s.payoffOrder.every((d) => d.paidOffMonth !== null)).toBe(true);
      expect(s.yearlyBalance[s.yearlyBalance.length - 1].balance).toBe(0);
      expect(s.months).toBe(Math.max(...s.payoffOrder.map((d) => d.paidOffMonth ?? 0)));
    }
  });

  it("avalanche interest is never more than snowball interest", () => {
    const cases: [Debt[], number][] = [
      [defaults, 0],
      [defaults, 5000],
      [defaults, 50000],
      [
        [
          { name: "A", balance: 200000, annualRate: 42, minPayment: 10000 },
          { name: "B", balance: 20000, annualRate: 10, minPayment: 1000 },
        ],
        3000,
      ],
    ];
    for (const [debts, extra] of cases) {
      const r = calculateDebtPayoff({ debts, extraMonthly: extra });
      expect(r.avalanche.totalInterest).toBeLessThanOrEqual(r.snowball.totalInterest);
    }
  });

  it("totals are consistent: paid = balances + interest, and equal the per-debt sums", () => {
    const r = calculateDebtPayoff({ debts: defaults, extraMonthly: 5000 });
    for (const s of [r.avalanche, r.snowball]) {
      expect(round2(s.totalPaid)).toBeCloseTo(r.totalDebt + s.totalInterest, 1);
      const sumInterest = s.payoffOrder.reduce((a, d) => a + d.interestPaid, 0);
      const sumPaid = s.payoffOrder.reduce((a, d) => a + d.totalPaid, 0);
      expect(sumInterest).toBeCloseTo(s.totalInterest, 1);
      expect(sumPaid).toBeCloseTo(s.totalPaid, 1);
      for (const d of s.payoffOrder) {
        expect(d.totalPaid).toBeCloseTo(d.startingBalance + d.interestPaid, 1);
      }
    }
  });

  it("an extra amount clears debt sooner and saves interest", () => {
    const r = calculateDebtPayoff({ debts: defaults, extraMonthly: 5000 });
    expect(r.avalanche.months).toBeLessThan(r.minimumsOnly.months);
    expect(r.avalanche.totalInterest).toBeLessThan(r.minimumsOnly.totalInterest);
  });

  it("one debt with its EMI matches the EMI engine", () => {
    const loan = calculateLoan({ principal: 100000, annualRate: 12, months: 12 });
    const s = simulateStrategy(
      [{ name: "Loan", balance: 100000, annualRate: 12, minPayment: loan.emi }],
      0,
      "avalanche",
    );
    expect(s.months).toBe(12);
    expect(s.totalInterest).toBeCloseTo(loan.totalInterest, 0);
  });

  it("0% debts take balance / payment months with no interest", () => {
    const s = simulateStrategy([{ name: "No-cost EMI", balance: 12000, annualRate: 0, minPayment: 1000 }], 0, "snowball");
    expect(s.months).toBe(12);
    expect(s.totalInterest).toBe(0);
    expect(s.totalPaid).toBe(12000);
  });

  it("flags a minimum that does not cover interest, and reports never finishing", () => {
    // 36% on 1,00,000 is 3,000 a month of interest.
    const debts = [{ name: "Card", balance: 100000, annualRate: 36, minPayment: 2500 }];
    const r = calculateDebtPayoff({ debts, extraMonthly: 0 });
    expect(r.minBelowInterest).toHaveLength(1);
    expect(r.minBelowInterest[0].monthlyInterest).toBe(3000);
    expect(r.avalanche.debtFree).toBe(false);
    expect(r.avalanche.months).toBe(MAX_PAYOFF_MONTHS);
    // An extra amount can rescue it.
    const fixed = calculateDebtPayoff({ debts, extraMonthly: 2000 });
    expect(fixed.avalanche.debtFree).toBe(true);
  });

  it("guards against junk input and huge values", () => {
    const r = calculateDebtPayoff({
      debts: [
        { name: "", balance: NaN, annualRate: -5, minPayment: Infinity },
        { name: "Big", balance: 1e9, annualRate: 12, minPayment: 2e7 },
      ],
      extraMonthly: -100,
    });
    expect(r.totalDebt).toBe(1e9);
    expect(r.avalanche.debtFree).toBe(true);
    expect(Number.isFinite(r.avalanche.totalInterest)).toBe(true);
    expect(r.avalanche.payoffOrder.find((d) => d.index === 0)?.name).toBe("Debt 1");
  });

  it("returns an immediate result for an empty list", () => {
    const r = calculateDebtPayoff({ debts: [], extraMonthly: 1000 });
    expect(r.avalanche.months).toBe(0);
    expect(r.avalanche.debtFree).toBe(true);
  });
});
