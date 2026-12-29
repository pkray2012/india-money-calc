import { describe, expect, it } from "vitest";
import {
  MUDRA_CATEGORIES,
  calculateMudraLoan,
  categoryForAmount,
  clampToCategory,
  isWithinCategory,
} from "../src/calc/mudra.js";
import { calculateLoan } from "../src/calc/emi.js";

describe("Mudra category limits", () => {
  it("places boundary amounts in the right category", () => {
    expect(categoryForAmount(50000)?.id).toBe("shishu");
    expect(categoryForAmount(50001)?.id).toBe("kishor");
    expect(categoryForAmount(500000)?.id).toBe("kishor");
    expect(categoryForAmount(500001)?.id).toBe("tarun");
    expect(categoryForAmount(1000000)?.id).toBe("tarun");
    expect(categoryForAmount(1000001)?.id).toBe("tarunplus");
    expect(categoryForAmount(2000000)?.id).toBe("tarunplus");
    expect(categoryForAmount(2000001)).toBeNull();
    expect(categoryForAmount(0)).toBeNull();
    expect(categoryForAmount(NaN)).toBeNull();
  });

  it("categories are contiguous up to 20 lakh", () => {
    for (let i = 1; i < MUDRA_CATEGORIES.length; i++) {
      expect(MUDRA_CATEGORIES[i].min).toBe(MUDRA_CATEGORIES[i - 1].max + 1);
    }
    expect(MUDRA_CATEGORIES[MUDRA_CATEGORIES.length - 1].max).toBe(2000000);
  });

  it("clamps amounts into the category", () => {
    expect(clampToCategory(80000, "shishu")).toBe(50000);
    expect(clampToCategory(10000, "kishor")).toBe(50001);
    expect(clampToCategory(5000000, "tarunplus")).toBe(2000000);
    expect(clampToCategory(Infinity, "tarun")).toBe(500001);
    expect(isWithinCategory(300000, "kishor")).toBe(true);
    expect(isWithinCategory(300000, "tarun")).toBe(false);
  });
});

describe("Mudra loan EMI", () => {
  it("matches the EMI engine for an in-range amount", () => {
    const r = calculateMudraLoan({ category: "kishor", amount: 300000, annualRate: 10, months: 36 });
    const ref = calculateLoan({ principal: 300000, annualRate: 10, months: 36 });
    expect(r.emi).toBe(ref.emi);
    expect(r.emi).toBe(9680); // 3,00,000 at 10% for 36 months
    expect(r.totalInterest).toBe(ref.totalInterest);
    expect(r.amountInRange).toBe(true);
  });

  it("schedule totals add up", () => {
    const r = calculateMudraLoan({ category: "tarun", amount: 800000, annualRate: 11, months: 60 });
    const sumPrincipal = r.schedule.reduce((s, row) => s + row.principalPaid, 0);
    const sumInterest = r.schedule.reduce((s, row) => s + row.interestPaid, 0);
    expect(sumPrincipal).toBeCloseTo(800000, 1);
    expect(sumInterest).toBeCloseTo(r.totalInterest, 1);
    expect(r.totalPayment).toBeCloseTo(800000 + r.totalInterest, 1);
  });

  it("handles 0% and a 1-month tenure", () => {
    const zero = calculateMudraLoan({ category: "shishu", amount: 48000, annualRate: 0, months: 12 });
    expect(zero.emi).toBe(4000);
    expect(zero.totalInterest).toBe(0);
    const one = calculateMudraLoan({ category: "shishu", amount: 50000, annualRate: 12, months: 1 });
    expect(one.totalPayment).toBe(50500);
  });

  it("clamps an out-of-range amount and says so", () => {
    const r = calculateMudraLoan({ category: "shishu", amount: 90000, annualRate: 10, months: 12 });
    expect(r.principal).toBe(50000);
    expect(r.amountInRange).toBe(false);
    const neg = calculateMudraLoan({ category: "kishor", amount: 100000, annualRate: -3, months: 12 });
    expect(neg.annualRate).toBe(0);
  });
});
