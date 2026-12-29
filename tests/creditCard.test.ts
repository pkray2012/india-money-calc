import { describe, expect, it } from "vitest";
import {
  budgetToClearIn,
  cashWithdrawalCost,
  creditUtilization,
  forexCost,
  rewardsValue,
  simulateMinimumDue,
  simulatePayoff,
} from "../src/calc/creditCard.js";

const base = { monthlyRate: 3.75, minimumPercent: 5, minimumAmount: 200, newSpendsPerMonth: 0, gstRate: 18 };

describe("minimum due", () => {
  it("charges interest on the balance and GST on the interest", () => {
    const r = simulateMinimumDue({ ...base, balance: 50000, payment: "minimum" });
    expect(r.rows[0].interest).toBeCloseTo(1875, 2);
    expect(r.rows[0].gst).toBeCloseTo(337.5, 2);
    expect(r.clears).toBe(true);
    expect(r.months).toBeGreaterThan(60);
    // Every month the balance falls (no negative amortisation).
    for (let i = 1; i < r.rows.length; i++) expect(r.rows[i].closing).toBeLessThan(r.rows[i - 1].closing + 0.01);
  });

  it("clears faster with a fixed payment above the minimum", () => {
    const min = simulateMinimumDue({ ...base, balance: 50000, payment: "minimum" });
    const fixed = simulateMinimumDue({ ...base, balance: 50000, payment: 5000 });
    expect(fixed.months).toBeLessThan(min.months);
    expect(fixed.totalInterest).toBeLessThan(min.totalInterest);
  });

  it("warns when payments cannot keep up with new spends (never clears)", () => {
    const r = simulateMinimumDue({ ...base, balance: 50000, payment: "minimum", newSpendsPerMonth: 20000 });
    expect(r.clears).toBe(false);
    expect(r.months).toBe(Infinity);
    expect(r.rows.length).toBeLessThan(600);
  });

  it("counts interest on new spends because the interest-free period is lost", () => {
    const r = simulateMinimumDue({ ...base, balance: 50000, payment: 10000, newSpendsPerMonth: 2000 });
    expect(r.interestOnNewSpends).toBeGreaterThan(0);
  });

  it("handles a zero balance and junk input", () => {
    expect(simulateMinimumDue({ ...base, balance: 0, payment: "minimum" }).rows).toHaveLength(0);
    expect(simulateMinimumDue({ ...base, balance: Number.NaN, payment: "minimum" }).clears).toBe(true);
  });
});

describe("payoff of several cards", () => {
  const cards = [
    { name: "A", balance: 40000, annualRate: 42, minimumPayment: 2000 },
    { name: "B", balance: 10000, annualRate: 30, minimumPayment: 500 },
  ];
  it("avalanche never costs more interest than snowball", () => {
    const av = simulatePayoff(cards, 6000, "avalanche", 18);
    const sn = simulatePayoff(cards, 6000, "snowball", 18);
    expect(av.clears && sn.clears).toBe(true);
    expect(av.totalInterest).toBeLessThanOrEqual(sn.totalInterest);
    expect(sn.clearedIn.B).toBeLessThanOrEqual(av.clearedIn.B);
  });

  it("flags a budget below the monthly interest as never clearing", () => {
    const r = simulatePayoff(cards, 1000, "avalanche", 18);
    expect(r.clears).toBe(false);
    expect(r.months).toBe(Infinity);
  });

  it("finds the budget to be debt-free in N months", () => {
    const budget = budgetToClearIn(cards, 12, "avalanche", 18)!;
    expect(simulatePayoff(cards, budget, "avalanche", 18).months).toBeLessThanOrEqual(12);
    expect(simulatePayoff(cards, budget - 1, "avalanche", 18).months).toBeGreaterThan(12);
  });
});

describe("cash withdrawal", () => {
  it("applies the minimum fee, daily interest from day one and GST on both", () => {
    const r = cashWithdrawalCost({ amount: 10000, feePercent: 2.5, minimumFee: 500, monthlyRate: 3.75, days: 30, gstRate: 18 });
    expect(r.fee).toBe(500);
    expect(r.interest).toBeCloseTo(10000 * 0.45 * (30 / 365), 1);
    expect(r.gst).toBeCloseTo((500 + r.interest) * 0.18, 1);
    expect(r.totalCost).toBeCloseTo(r.fee + r.interest + r.gst, 1);
  });
  it("is zero for a zero amount", () => {
    expect(cashWithdrawalCost({ amount: 0, feePercent: 2.5, minimumFee: 500, monthlyRate: 3.75, days: 30, gstRate: 18 }).totalCost).toBe(0);
  });
});

describe("forex markup", () => {
  it("adds markup, DCC and GST on them", () => {
    const r = forexCost({ foreignAmount: 100, exchangeRate: 85, markupPercent: 3.5, dccPercent: 0, gstRate: 18 });
    expect(r.base).toBe(8500);
    expect(r.markup).toBeCloseTo(297.5, 2);
    expect(r.gst).toBeCloseTo(53.55, 2);
    expect(r.total).toBeCloseTo(8851.05, 2);
    expect(r.effectiveRate).toBeCloseTo(88.51, 2);
    expect(r.extraCost).toBeCloseTo(351.05, 2);
  });
});

describe("rewards", () => {
  const categories = [
    { name: "Online", monthlySpend: 10000, pointsPer100: 5, monthlyCap: 0 },
    { name: "Fuel", monthlySpend: 5000, pointsPer100: 0, monthlyCap: 0 },
    { name: "Travel", monthlySpend: 20000, pointsPer100: 10, monthlyCap: 1000 },
  ];
  it("applies caps, waiver and break-even", () => {
    const r = rewardsValue({ categories, pointValue: 0.25, annualFee: 1000, waiverSpend: 300000, gstRate: 18 });
    expect(r.byCategory[2].capped).toBe(true);
    expect(r.yearlyPoints).toBe(500 * 12 + 1000 * 12);
    expect(r.feeWaived).toBe(true);
    expect(r.feeCost).toBe(0);
    expect(r.netValue).toBe(r.yearlyValue);
    const noWaiver = rewardsValue({ categories, pointValue: 0.25, annualFee: 1000, waiverSpend: 0, gstRate: 18 });
    expect(noWaiver.feeCost).toBe(1180);
    expect(noWaiver.breakEvenSpend).toBeGreaterThan(0);
  });
  it("has no break-even when rewards are zero", () => {
    expect(rewardsValue({ categories: [{ name: "x", monthlySpend: 1000, pointsPer100: 0, monthlyCap: 0 }], pointValue: 0.25, annualFee: 500, waiverSpend: 0, gstRate: 18 }).breakEvenSpend).toBeNull();
  });
});

describe("credit utilisation", () => {
  it("works out the payment to get under 30%", () => {
    const r = creditUtilization([{ limit: 100000, balance: 50000 }, { limit: 100000, balance: 10000 }]);
    expect(r.percentUsed).toBe(30);
    expect(r.paymentToTarget).toBe(0);
    expect(creditUtilization([{ limit: 100000, balance: 50000 }]).paymentToTarget).toBe(20000);
  });
});
