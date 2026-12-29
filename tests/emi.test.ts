import { describe, expect, it } from "vitest";
import {
  calculateAffordability,
  calculateCreditCardEmi,
  calculateEMI,
  calculateLoan,
  calculatePrepayment,
  calculateWithDownPayment,
  calculateZeroCostEmi,
  compareTenures,
  emiExact,
  MAX_SCHEDULE_MONTHS,
  principalFromEMI,
} from "../src/calc/emi.js";

const finite = (n: number) => Number.isFinite(n);

describe("EMI formula", () => {
  it("matches a hand-computed reducing-balance EMI", () => {
    // 10,00,000 at 9% for 120 months -> 12,667.58
    expect(emiExact({ principal: 1000000, annualRate: 9, months: 120 })).toBeCloseTo(12667.58, 2);
    expect(calculateEMI({ principal: 1000000, annualRate: 9, months: 120 })).toBe(12668);
  });

  it("matches a second independent reference case", () => {
    // 5,00,000 at 12% for 60 months -> 11,122.22
    expect(emiExact({ principal: 500000, annualRate: 12, months: 60 })).toBeCloseTo(11122.22, 2);
  });

  it("handles 0% interest as principal / tenure", () => {
    expect(calculateEMI({ principal: 120000, annualRate: 0, months: 12 })).toBe(10000);
    const loan = calculateLoan({ principal: 120000, annualRate: 0, months: 12 });
    expect(loan.totalInterest).toBe(0);
    expect(loan.totalPayment).toBe(120000);
    expect(loan.schedule).toHaveLength(12);
  });

  it("handles a very high interest rate without breaking", () => {
    const loan = calculateLoan({ principal: 100000, annualRate: 60, months: 24 });
    expect(loan.emi).toBeGreaterThan(0);
    expect(finite(loan.emi)).toBe(true);
    expect(loan.totalInterest).toBeGreaterThan(0);
    expect(loan.schedule.at(-1)?.closingBalance).toBe(0);
  });

  it("handles a one-month tenure", () => {
    const loan = calculateLoan({ principal: 50000, annualRate: 12, months: 1 });
    expect(loan.schedule).toHaveLength(1);
    expect(loan.schedule[0].principalPaid).toBe(50000);
    expect(loan.totalInterest).toBeCloseTo(500, 2);
  });

  it("handles a 30-year tenure", () => {
    const loan = calculateLoan({ principal: 5000000, annualRate: 8.5, months: 360 });
    expect(loan.schedule).toHaveLength(360);
    expect(loan.schedule.at(-1)?.closingBalance).toBe(0);
    expect(loan.totalInterest).toBeGreaterThan(loan.principal * 0.5);
  });

  it("handles very small amounts", () => {
    const loan = calculateLoan({ principal: 500, annualRate: 18, months: 3 });
    expect(loan.emi).toBeGreaterThan(0);
    expect(loan.schedule.at(-1)?.closingBalance).toBe(0);
    expect(finite(loan.totalPayment)).toBe(true);
  });

  it("handles very large amounts", () => {
    const loan = calculateLoan({ principal: 1000000000, annualRate: 7.5, months: 240 });
    expect(finite(loan.emi)).toBe(true);
    expect(loan.schedule.at(-1)?.closingBalance).toBe(0);
  });

  it("returns zero for invalid input instead of NaN", () => {
    for (const input of [
      { principal: 0, annualRate: 10, months: 12 },
      { principal: -100, annualRate: 10, months: 12 },
      { principal: 100000, annualRate: 10, months: 0 },
      { principal: NaN, annualRate: 10, months: 12 },
      { principal: 100000, annualRate: NaN, months: 12 },
      { principal: Infinity, annualRate: 10, months: 12 },
    ]) {
      const emi = calculateEMI(input);
      expect(finite(emi)).toBe(true);
      expect(emi).toBe(0);
    }
  });
});

describe("amortization schedule", () => {
  const loan = calculateLoan({ principal: 1000000, annualRate: 9, months: 120 });

  it("clears the balance exactly", () => {
    expect(loan.schedule.at(-1)?.closingBalance).toBe(0);
  });

  it("principal repaid equals the loan amount", () => {
    const totalPrincipal = loan.schedule.reduce((sum, r) => sum + r.principalPaid, 0);
    expect(totalPrincipal).toBeCloseTo(loan.principal, 2);
  });

  it("headline totals match the schedule (displayed == computed)", () => {
    const scheduleInterest = loan.schedule.reduce((sum, r) => sum + r.interestPaid, 0);
    const schedulePayment = loan.schedule.reduce((sum, r) => sum + r.emi, 0);
    expect(scheduleInterest).toBeCloseTo(loan.totalInterest, 1);
    expect(schedulePayment).toBeCloseTo(loan.totalPayment, 1);
    expect(loan.totalPayment).toBeCloseTo(loan.principal + loan.totalInterest, 1);
  });

  it("every row is finite and non-negative", () => {
    for (const row of loan.schedule) {
      for (const value of Object.values(row)) {
        expect(finite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("groups into 12-month blocks", () => {
    expect(loan.yearly).toHaveLength(10);
    expect(loan.yearly.at(-1)?.closingBalance).toBe(0);
  });

  it("interest falls and principal rises over time", () => {
    expect(loan.schedule[0].interestPaid).toBeGreaterThan(loan.schedule.at(-1)!.interestPaid);
    expect(loan.schedule[0].principalPaid).toBeLessThan(loan.schedule.at(-1)!.principalPaid);
  });
});

describe("down payment", () => {
  it("finances price minus down payment and exchange value", () => {
    const result = calculateWithDownPayment({
      price: 100000,
      downPayment: 20000,
      exchangeValue: 10000,
      annualRate: 14,
      months: 12,
    });
    expect(result.financedAmount).toBe(70000);
    expect(result.totalCost).toBeCloseTo(result.downPayment + result.totalPayment, 2);
  });

  it("caps a down payment larger than the price", () => {
    const result = calculateWithDownPayment({
      price: 50000,
      downPayment: 90000,
      annualRate: 12,
      months: 12,
    });
    expect(result.downPayment).toBe(50000);
    expect(result.financedAmount).toBe(0);
    expect(result.emi).toBe(0);
  });

  it("adds a processing fee to the total cost only", () => {
    const withFee = calculateWithDownPayment({
      price: 100000,
      downPayment: 0,
      annualRate: 12,
      months: 12,
      processingFee: 999,
    });
    const withoutFee = calculateWithDownPayment({
      price: 100000,
      downPayment: 0,
      annualRate: 12,
      months: 12,
    });
    expect(withFee.totalCost - withoutFee.totalCost).toBeCloseTo(999, 2);
    expect(withFee.emi).toBe(withoutFee.emi);
  });
});

describe("tenure comparison", () => {
  const rows = compareTenures({ principal: 80000, annualRate: 15 }, [12, 18, 24, 36]);

  it("returns one row per tenure", () => {
    expect(rows.map((r) => r.months)).toEqual([12, 18, 24, 36]);
  });

  it("longer tenure means smaller EMI and more interest", () => {
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].emi).toBeLessThan(rows[i - 1].emi);
      expect(rows[i].totalInterest).toBeGreaterThan(rows[i - 1].totalInterest);
    }
  });
});

describe("prepayment", () => {
  const base = { outstanding: 2000000, emi: 25000, annualRate: 9, remainingMonths: 120 };

  it("shortens the loan and saves interest", () => {
    const result = calculatePrepayment({ ...base, prepayment: 200000 });
    expect(result.ok).toBe(true);
    expect(result.newMonths).toBeLessThan(result.baseMonths);
    expect(result.interestSaved).toBeGreaterThan(0);
    expect(result.monthsSaved).toBeGreaterThan(0);
  });

  it("changes nothing when the prepayment is zero", () => {
    const result = calculatePrepayment({ ...base, prepayment: 0 });
    expect(result.newMonths).toBe(result.baseMonths);
    expect(result.interestSaved).toBe(0);
  });

  it("offers a lower EMI over the same tenure", () => {
    const result = calculatePrepayment({ ...base, prepayment: 200000 });
    expect(result.reducedEmi).toBeLessThan(base.emi);
    expect(result.reducedEmiInterestSaved).toBeGreaterThan(0);
  });

  it("rejects an EMI below one month's interest", () => {
    const result = calculatePrepayment({ ...base, emi: 100, prepayment: 0 });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("never loops forever", () => {
    const result = calculatePrepayment({
      outstanding: 10000000,
      emi: 75001,
      annualRate: 9,
      remainingMonths: 240,
      prepayment: 0,
    });
    expect(result.baseMonths).toBeLessThanOrEqual(1200);
    expect(finite(result.baseInterest)).toBe(true);
  });
});

describe("affordability", () => {
  it("derives an EMI budget from income and existing EMIs", () => {
    const result = calculateAffordability({
      monthlyIncome: 100000,
      existingEmis: 10000,
      annualRate: 10,
      months: 60,
      foirPercent: 50,
    });
    expect(result.emiBudget).toBe(50000);
    expect(result.affordableEmi).toBe(40000);
    expect(result.loanAmount).toBeGreaterThan(0);
  });

  it("returns zero when existing EMIs use up the budget", () => {
    const result = calculateAffordability({
      monthlyIncome: 50000,
      existingEmis: 40000,
      annualRate: 10,
      months: 60,
    });
    expect(result.affordableEmi).toBe(0);
    expect(result.loanAmount).toBe(0);
  });

  it("inverts the EMI formula consistently", () => {
    const principal = principalFromEMI(11122.22, 12, 60);
    expect(principal).toBeCloseTo(500000, 0);
  });

  it("inverts correctly at 0% interest", () => {
    expect(principalFromEMI(1000, 0, 12)).toBe(12000);
  });
});

describe("credit card EMI", () => {
  it("adds processing fee and GST on top of interest", () => {
    const result = calculateCreditCardEmi({
      amount: 60000,
      annualRate: 16,
      months: 12,
      processingFee: 499,
      gstPercent: 18,
    });
    expect(result.gstAmount).toBeCloseTo((result.totalInterest + 499) * 0.18, 1);
    expect(result.totalCost).toBeCloseTo(result.totalPayment + 499 + result.gstAmount, 1);
    expect(result.totalCost).toBeGreaterThan(60000);
  });
});

describe("zero cost EMI", () => {
  it("splits the financed amount evenly with no interest", () => {
    const result = calculateZeroCostEmi({ price: 60000, downPayment: 0, months: 12 });
    expect(result.emi).toBe(5000);
    expect(result.finalInstalment).toBe(5000);
    expect(result.hasFinalAdjustment).toBe(false);
    expect(result.totalInstalments).toBe(60000);
    expect(result.extraOverPrice).toBe(0);
  });

  it("carries the rounding remainder into the final instalment", () => {
    // 50,000 over 6 months does not divide evenly: 8,333 x 6 = 49,998.
    const result = calculateZeroCostEmi({ price: 50000, downPayment: 0, months: 6 });
    expect(result.emi).toBe(8333);
    expect(result.finalInstalment).toBe(8335);
    expect(result.hasFinalAdjustment).toBe(true);
    expect(result.emi * 5 + result.finalInstalment).toBe(50000);
    expect(result.totalInstalments).toBe(result.financedAmount);
  });

  it("instalments always reconcile with the financed amount", () => {
    for (const price of [50000, 45999, 12345, 99999, 1, 7]) {
      for (const months of [1, 3, 6, 9, 12, 18, 24]) {
        const r = calculateZeroCostEmi({ price, downPayment: 0, months });
        const summed = r.emi * (months - 1) + r.finalInstalment;
        expect(summed).toBeCloseTo(r.financedAmount, 2);
        expect(r.totalInstalments).toBeCloseTo(r.financedAmount, 2);
        expect(r.finalInstalment).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("counts fees and a forgone discount as real cost", () => {
    const result = calculateZeroCostEmi({
      price: 60000,
      downPayment: 10000,
      months: 6,
      processingFee: 199,
      forgoneDiscount: 3000,
    });
    expect(result.financedAmount).toBe(50000);
    expect(result.effectiveCost).toBe(63199);
    expect(result.extraOverPrice).toBe(3199);
  });
});

describe("schedule safety ceiling", () => {
  it("caps an absurd tenure instead of building an unbounded schedule", () => {
    const started = Date.now();
    const loan = calculateLoan({ principal: 1000000, annualRate: 9, months: 120_000_000 });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(loan.schedule.length).toBeLessThanOrEqual(MAX_SCHEDULE_MONTHS);
    expect(loan.monthsCapped).toBe(true);
    expect(finite(loan.totalInterest)).toBe(true);
  });

  it("terminates for a non-finite tenure", () => {
    const started = Date.now();
    const loan = calculateLoan({ principal: 100000, annualRate: 10, months: Infinity });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(loan.schedule).toHaveLength(0);
    expect(loan.emi).toBe(0);
    expect(finite(loan.totalPayment)).toBe(true);
  });

  it("does not flag a normal tenure as capped", () => {
    expect(calculateLoan({ principal: 5000000, annualRate: 8.5, months: 360 }).monthsCapped).toBe(false);
  });

  it("keeps every figure finite for non-finite money inputs", () => {
    for (const input of [
      { principal: Infinity, annualRate: 9, months: 120 },
      { principal: 100000, annualRate: Infinity, months: 120 },
      { principal: NaN, annualRate: NaN, months: NaN },
    ]) {
      const loan = calculateLoan(input);
      expect(finite(loan.emi)).toBe(true);
      expect(finite(loan.totalInterest)).toBe(true);
      expect(finite(loan.totalPayment)).toBe(true);
    }
  });
});
