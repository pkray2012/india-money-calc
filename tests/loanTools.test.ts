import { describe, expect, it } from "vitest";
import { calculatePrepayment } from "../src/calc/emi.js";
import {
  calculateBalanceTransfer,
  calculateUsedCarLoan,
  fixedEmiSchedule,
  lowestVerifiedRate,
  processingFeeAmount,
} from "../src/calc/loanTools.js";
import type { LoanRateRecord } from "../src/types/rate-records.js";

describe("processing fee", () => {
  it("takes a percentage of the amount", () => {
    expect(processingFeeAmount(1000000, 0.5)).toBe(5000);
  });
  it("applies a rupee cap only when it is lower", () => {
    expect(processingFeeAmount(3000000, 0.5, 10000)).toBe(10000);
    expect(processingFeeAmount(1000000, 0.5, 10000)).toBe(5000);
    expect(processingFeeAmount(1000000, 0.5, 0)).toBe(5000);
  });
  it("guards bad values", () => {
    expect(processingFeeAmount(-1, 1)).toBe(0);
    expect(processingFeeAmount(NaN, NaN)).toBe(0);
  });
});

describe("fixed-EMI schedule", () => {
  it("matches the prepayment engine's simulation", () => {
    const run = fixedEmiSchedule(3000000, 8.5, 31327);
    const ref = calculatePrepayment({
      outstanding: 3000000,
      emi: 31327,
      annualRate: 8.5,
      remainingMonths: 180,
      prepayment: 0,
    });
    expect(run.ok).toBe(true);
    expect(run.months).toBe(ref.baseMonths);
    expect(run.months).toBe(161);
    expect(run.totalInterest).toBeCloseTo(2034030.94, 1);
    expect(run.schedule.at(-1)?.closingBalance).toBe(0);
  });
  it("handles a zero rate", () => {
    const run = fixedEmiSchedule(120000, 0, 10000);
    expect(run.months).toBe(12);
    expect(run.totalInterest).toBe(0);
    expect(run.totalPayment).toBe(120000);
  });
  it("rejects an EMI that does not cover the interest", () => {
    expect(fixedEmiSchedule(1000000, 12, 10000).ok).toBe(false);
    expect(fixedEmiSchedule(0, 12, 10000).ok).toBe(false);
  });
});

describe("balance transfer, new EMI", () => {
  // 10,00,000 left over 12 months; 12% now, 10% with the new lender.
  // EMIs 88,849 and 87,916; interest 66,185.33 vs 54,990.57 (hand-simulated).
  const r = calculateBalanceTransfer({
    outstanding: 1000000,
    currentRate: 12,
    remainingMonths: 12,
    newRate: 10,
    processingFeePercent: 0.5,
    otherCosts: 2000,
  });

  it("works out both EMIs and the interest", () => {
    expect(r.ok).toBe(true);
    expect(r.oldEmi).toBe(88849);
    expect(r.newEmi).toBe(87916);
    expect(r.emiChange).toBe(933);
    expect(r.newMonths).toBe(12);
    expect(r.oldInterest).toBeCloseTo(66185.33, 2);
    expect(r.newInterest).toBeCloseTo(54990.57, 2);
  });

  it("nets the switching costs off the interest saved", () => {
    expect(r.processingFee).toBe(5000);
    expect(r.totalCosts).toBe(7000);
    expect(r.interestSaved).toBeCloseTo(11194.76, 2);
    expect(r.netSaving).toBeCloseTo(4194.76, 2);
  });

  it("finds the break-even month", () => {
    // Cumulative interest saved minus costs: -5,333.33, -3,791.96, -2,378.25, -1,094.59, +56.59 ...
    expect(r.cumulativeNet[0]).toBeCloseTo(-5333.33, 2);
    expect(r.cumulativeNet[4]).toBeCloseTo(56.59, 2);
    expect(r.breakEvenMonth).toBe(5);
    expect(r.cumulativeNet.at(-1)).toBeCloseTo(r.netSaving, 2);
  });

  it("defaults the new tenure to the remaining tenure", () => {
    const withTenure = calculateBalanceTransfer({
      outstanding: 1000000,
      currentRate: 12,
      remainingMonths: 12,
      newRate: 10,
      newMonths: 12,
    });
    expect(withTenure.newEmi).toBe(r.newEmi);
  });

  it("gives no break-even when the costs outweigh the saving", () => {
    const costly = calculateBalanceTransfer({
      outstanding: 1000000,
      currentRate: 12,
      remainingMonths: 12,
      newRate: 10,
      otherCosts: 20000,
    });
    expect(costly.netSaving).toBeLessThan(0);
    expect(costly.breakEvenMonth).toBeNull();
  });

  it("shows a longer tenure can cost more interest even at a lower rate", () => {
    const longer = calculateBalanceTransfer({
      outstanding: 3000000,
      currentRate: 9.5,
      remainingMonths: 120,
      newRate: 8.5,
      newMonths: 240,
    });
    expect(longer.newEmi).toBeLessThan(longer.oldEmi);
    expect(longer.interestSaved).toBeLessThan(0);
    expect(longer.monthsSaved).toBe(-120);
    expect(longer.breakEvenMonth).toBeNull();
  });

  it("break-even is immediate with no costs", () => {
    const free = calculateBalanceTransfer({ outstanding: 1000000, currentRate: 12, remainingMonths: 12, newRate: 10 });
    expect(free.breakEvenMonth).toBe(0);
  });
});

describe("balance transfer, same EMI", () => {
  it("keeps the old EMI and shortens the loan", () => {
    // 30,00,000 over 180 months: 9.5% -> EMI 31,327. At 8.5% that EMI clears it in 161 months.
    const r = calculateBalanceTransfer({
      outstanding: 3000000,
      currentRate: 9.5,
      remainingMonths: 180,
      newRate: 8.5,
      mode: "tenure",
    });
    expect(r.ok).toBe(true);
    expect(r.oldEmi).toBe(31327);
    expect(r.newEmi).toBe(31327);
    expect(r.newMonths).toBe(161);
    expect(r.monthsSaved).toBe(19);
    expect(r.oldInterest).toBeCloseTo(2638757.14, 1);
    expect(r.newInterest).toBeCloseTo(2034030.94, 1);
    expect(r.interestSaved).toBeCloseTo(604726.2, 1);
  });

  it("refuses when the old EMI cannot cover interest at a much higher rate", () => {
    const r = calculateBalanceTransfer({
      outstanding: 3000000,
      currentRate: 6,
      remainingMonths: 360,
      newRate: 12,
      mode: "tenure",
    });
    expect(r.ok).toBe(false);
    expect(r.error).toBeTruthy();
  });
});

describe("balance transfer guards", () => {
  it("returns an error for zero amount or zero months", () => {
    expect(calculateBalanceTransfer({ outstanding: 0, currentRate: 9, remainingMonths: 120, newRate: 8 }).ok).toBe(false);
    expect(calculateBalanceTransfer({ outstanding: 100000, currentRate: 9, remainingMonths: 0, newRate: 8 }).ok).toBe(false);
  });
  it("handles a zero new rate", () => {
    const r = calculateBalanceTransfer({ outstanding: 120000, currentRate: 12, remainingMonths: 12, newRate: 0 });
    expect(r.newEmi).toBe(10000);
    expect(r.newInterest).toBe(0);
  });
  it("adds the foreclosure charge to the costs", () => {
    const r = calculateBalanceTransfer({
      outstanding: 1000000,
      currentRate: 12,
      remainingMonths: 12,
      newRate: 10,
      foreclosureCharge: 3000,
      processingFeePercent: 1,
      processingFeeCap: 4000,
    });
    expect(r.processingFee).toBe(4000);
    expect(r.totalCosts).toBe(7000);
  });
});

describe("used car loan", () => {
  it("finances price minus down payment", () => {
    // 6,00,000 car, 1,50,000 down, 12% for 48 months: EMI on 4,50,000 = 11,850.23 -> 11,850
    const r = calculateUsedCarLoan({ carPrice: 600000, carAgeYears: 3, downPayment: 150000, annualRate: 12, months: 48 });
    expect(r.financedAmount).toBe(450000);
    expect(r.emi).toBe(11850);
    expect(r.fundedPercent).toBe(75);
    expect(r.carAgeAtEnd).toBe(7);
    expect(r.schedule).toHaveLength(48);
    expect(r.schedule.at(-1)?.closingBalance).toBe(0);
    expect(r.totalCost).toBeCloseTo(150000 + r.totalPayment, 2);
  });
  it("handles odd tenures, zero rate and bad inputs", () => {
    expect(calculateUsedCarLoan({ carPrice: 480000, carAgeYears: 2, downPayment: 0, annualRate: 0, months: 30 }).carAgeAtEnd).toBe(4.5);
    expect(calculateUsedCarLoan({ carPrice: 480000, carAgeYears: 0, downPayment: 0, annualRate: 0, months: 48 }).emi).toBe(10000);
    const bad = calculateUsedCarLoan({ carPrice: 0, carAgeYears: NaN, downPayment: 0, annualRate: 10, months: 12 });
    expect(bad.emi).toBe(0);
    expect(bad.fundedPercent).toBe(0);
    expect(bad.carAgeYears).toBe(0);
  });
  it("caps the down payment at the price", () => {
    const r = calculateUsedCarLoan({ carPrice: 300000, carAgeYears: 1, downPayment: 500000, annualRate: 10, months: 12 });
    expect(r.financedAmount).toBe(0);
    expect(r.emi).toBe(0);
  });
});

describe("lowest verified rate", () => {
  const base: LoanRateRecord = {
    slug: "a",
    name: "A Bank",
    shortName: "A",
    type: "private",
    product: "used-car-loan",
    startingRate: 11,
    maxRate: null,
    sourceUrl: "https://example.com/a",
    effectiveFrom: null,
    lastVerified: "2026-10-21",
  };

  it("picks the lowest card rate and skips realised-range records and other products", () => {
    const records: LoanRateRecord[] = [
      base,
      { ...base, slug: "b", name: "B Bank", startingRate: 10 },
      { ...base, slug: "c", name: "C Bank", startingRate: 8, realisedPeriod: "Q1 2026" },
      { ...base, slug: "d", name: "D Bank", startingRate: 7, product: "car-loan" },
    ];
    expect(lowestVerifiedRate(records, "used-car-loan")?.slug).toBe("b");
  });

  it("returns null when there are no records", () => {
    expect(lowestVerifiedRate([], "used-car-loan")).toBeNull();
  });

});
