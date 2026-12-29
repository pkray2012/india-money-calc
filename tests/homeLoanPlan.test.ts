import { describe, expect, it } from "vitest";
import { calculateHomeLoanPlan } from "../src/calc/homeLoanPlan.js";
import { calculateLoan, calculatePrepayment } from "../src/calc/emi.js";

const loan = { principal: 5000000, annualRate: 8.5, months: 240 };

describe("Home loan plan", () => {
  it("matches the plain loan when nothing extra is entered", () => {
    const plan = calculateHomeLoanPlan(loan);
    const base = calculateLoan(loan);
    expect(plan.hasPrepayments).toBe(false);
    expect(plan.totalInterest).toBe(base.totalInterest);
    expect(plan.months).toBe(240);
    expect(plan.interestSaved).toBe(0);
    expect(plan.totalCost).toBe(base.totalPayment);
  });

  it("a lump sum in month 1 with reduce-tenure agrees with the prepayment engine", () => {
    const base = calculateLoan(loan);
    // Prepayment engine: prepay today on the balance after the first EMI.
    const afterFirst = base.schedule[0].closingBalance;
    const ref = calculatePrepayment({
      outstanding: afterFirst,
      emi: base.emi,
      annualRate: 8.5,
      remainingMonths: 239,
      prepayment: 500000,
    });
    const plan = calculateHomeLoanPlan({ ...loan, lumpSum: 500000, lumpSumMonth: 1, mode: "tenure" });
    expect(plan.months).toBe(1 + ref.newMonths);
    expect(plan.monthsSaved).toBe(240 - (1 + ref.newMonths));
    expect(plan.totalInterest).toBeCloseTo(base.schedule[0].interestPaid + ref.newInterest, 0);
  });

  it("extra monthly payments shorten the loan and save interest", () => {
    const plan = calculateHomeLoanPlan({ ...loan, extraMonthly: 3000 });
    expect(plan.months).toBeLessThan(240);
    expect(plan.interestSaved).toBeGreaterThan(0);
    expect(plan.totalPrepaid).toBeGreaterThan(0);
    // Every rupee borrowed is repaid exactly once.
    const principalRepaid = plan.schedule.reduce((s, r) => s + r.principalPaid + (r.prepayment ?? 0), 0);
    expect(principalRepaid).toBeCloseTo(5000000, 0);
    expect(plan.schedule[plan.schedule.length - 1].closingBalance).toBe(0);
  });

  it("reduce-EMI keeps the end date and lowers the EMI", () => {
    const plan = calculateHomeLoanPlan({ ...loan, lumpSum: 1000000, lumpSumMonth: 12, mode: "emi" });
    expect(plan.months).toBe(240);
    expect(plan.finalEmi).toBeLessThan(plan.emi);
    expect(plan.interestSaved).toBeGreaterThan(0);
    // Reduce-tenure saves more interest than reduce-EMI for the same prepayment.
    const tenure = calculateHomeLoanPlan({ ...loan, lumpSum: 1000000, lumpSumMonth: 12, mode: "tenure" });
    expect(tenure.interestSaved).toBeGreaterThan(plan.interestSaved);
  });

  it("yearly totals include prepayments", () => {
    const plan = calculateHomeLoanPlan({ ...loan, extraYearly: 50000 });
    const firstYear = plan.yearly[0];
    const months = plan.schedule.slice(0, 12);
    const paid = months.reduce((s, r) => s + r.emi + (r.prepayment ?? 0), 0);
    expect(firstYear.totalPaid).toBeCloseTo(paid, 1);
    expect(months[11].prepayment).toBe(50000);
  });

  it("adds pre-EMI interest on the disbursed amount to the total cost", () => {
    const plan = calculateHomeLoanPlan({ ...loan, preEmiMonths: 24, preEmiDisbursedPercent: 50 });
    // ₹25,00,000 disbursed at 8.5% → ₹17,708.33 a month.
    expect(plan.preEmi.monthlyInterest).toBeCloseTo(17708.33, 2);
    expect(plan.preEmi.totalInterest).toBeCloseTo(17708.33 * 24, 0);
    expect(plan.totalCost).toBeCloseTo(plan.totalPayment + plan.preEmi.totalInterest, 2);
  });

  it("ignores a lump sum month outside the tenure and bad numbers", () => {
    const plan = calculateHomeLoanPlan({ ...loan, lumpSum: 100000, lumpSumMonth: 400, extraMonthly: NaN });
    expect(plan.hasPrepayments).toBe(false);
  });
});
