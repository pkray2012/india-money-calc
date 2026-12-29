import { describe, expect, it } from "vitest";
import {
  calculateEducationLoan,
  moratoriumInterest,
  section80eSaving,
} from "../src/calc/educationLoan.js";
import { calculateLoan } from "../src/calc/emi.js";
import { PM_VIDYALAXMI, SECTION_80E } from "../src/rules/education-loan-rules.js";

const base = { principal: 1000000, annualRate: 12, courseMonths: 24, graceMonths: 12, repaymentMonths: 120 };

describe("moratorium interest", () => {
  it("simple interest is P x r x m", () => {
    // 10 lakh at 12% = 1% a month, 36 months = 3,60,000
    expect(moratoriumInterest(1000000, 12, 36, "simple")).toBe(360000);
    expect(moratoriumInterest(1000000, 12, 36, "paid")).toBe(360000);
  });

  it("compounding monthly costs more than simple interest", () => {
    const c = moratoriumInterest(1000000, 12, 36, "compound");
    expect(c).toBeCloseTo(1000000 * (Math.pow(1.01, 36) - 1), 1);
    expect(c).toBeGreaterThan(360000);
  });

  it("the grace period is added to the course length", () => {
    const r = calculateEducationLoan({ ...base, mode: "simple" });
    expect(r.moratoriumMonths).toBe(36);
    const noGrace = calculateEducationLoan({ ...base, graceMonths: 0, mode: "simple" });
    expect(noGrace.moratoriumMonths).toBe(24);
    expect(noGrace.moratoriumInterest).toBe(240000);
  });

  it("zero rate, zero amount or zero months give no interest", () => {
    expect(moratoriumInterest(1000000, 0, 36, "compound")).toBe(0);
    expect(moratoriumInterest(0, 12, 36, "simple")).toBe(0);
    expect(moratoriumInterest(1000000, 12, 0, "simple")).toBe(0);
  });
});

describe("EMI after the moratorium", () => {
  it("simple: EMI is on principal + capitalised interest", () => {
    const r = calculateEducationLoan({ ...base, mode: "simple" });
    expect(r.principalAtRepayment).toBe(1360000);
    expect(r.emi).toBe(calculateLoan({ principal: 1360000, annualRate: 12, months: 120 }).emi);
    expect(r.totalInterest).toBeCloseTo(r.moratoriumInterest + r.repaymentInterest, 2);
    expect(r.totalPayment).toBeCloseTo(r.loan.totalPayment, 2);
  });

  it("paid: the loan does not grow and the moratorium payments are counted", () => {
    const r = calculateEducationLoan({ ...base, mode: "paid" });
    expect(r.principalAtRepayment).toBe(1000000);
    expect(r.moratoriumMonthlyPayment).toBe(10000);
    expect(r.moratoriumInterest).toBe(360000);
    expect(r.totalPayment).toBeCloseTo(360000 + r.loan.totalPayment, 2);
  });

  it("orders the EMIs: paid < simple < compound", () => {
    const paid = calculateEducationLoan({ ...base, mode: "paid" }).emi;
    const simple = calculateEducationLoan({ ...base, mode: "simple" }).emi;
    const compound = calculateEducationLoan({ ...base, mode: "compound" }).emi;
    expect(paid).toBeLessThan(simple);
    expect(simple).toBeLessThan(compound);
  });

  it("interest paid by year: nothing during an unpaid moratorium, monthly interest when paid", () => {
    const simple = calculateEducationLoan({ ...base, mode: "simple" });
    expect(simple.interestPaidByYear.slice(0, 3)).toEqual([0, 0, 0]);
    expect(simple.interestPaidByYear[3]).toBeGreaterThan(0);
    expect(simple.interestPaidByYear).toHaveLength(13);
    const paid = calculateEducationLoan({ ...base, mode: "paid" });
    expect(paid.interestPaidByYear[0]).toBe(120000);
    const sum = paid.interestPaidByYear.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(paid.totalInterest, 0);
  });
});

describe("Section 80E window", () => {
  it("counts 8 years from the first year interest is paid", () => {
    const years = [0, 0, 0, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100];
    const r = section80eSaving(years, 30, 0.04, 8);
    expect(r.firstClaimYear).toBe(4);
    const claimed = r.rows.filter((x) => x.claimable).map((x) => x.year);
    expect(claimed).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
    expect(r.totalDeduction).toBe(800);
    expect(r.interestOutsideWindow).toBe(200);
    expect(r.totalTaxSaved).toBe(8 * Math.round(100 * 0.3 * 1.04));
  });

  it("starts the window in year 1 when interest is paid while studying", () => {
    const paid = calculateEducationLoan({ ...base, mode: "paid" });
    const r = section80eSaving(paid.interestPaidByYear, 30, 0.04, 8);
    expect(r.firstClaimYear).toBe(1);
    expect(r.rows.filter((x) => x.claimable)).toHaveLength(8);
  });

  it("no limit claims every year; no interest claims nothing", () => {
    const years = [0, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50];
    expect(section80eSaving(years, 20, 0.04, null).totalDeduction).toBe(500);
    const none = section80eSaving([0, 0], 30, 0.04, 8);
    expect(none.firstClaimYear).toBe(0);
    expect(none.totalTaxSaved).toBe(0);
  });

  it("the rules file keeps the unverified 8-year limit flagged, and 80E old-regime only with no cap", () => {
    expect(SECTION_80E.claimYears).toBe(8);
    expect(SECTION_80E.claimYearsVerified).toBe(false);
    expect(SECTION_80E.oldRegimeOnly).toBe(true);
    expect(SECTION_80E.rupeeCap).toBeNull();
    for (const url of Object.values(SECTION_80E.sources)) expect(url).toMatch(/^https:\/\/www\.incometax\.gov\.in\//);
  });

  it("PM-Vidyalaxmi figures cite pib.gov.in", () => {
    expect(PM_VIDYALAXMI.subventionPercent).toBe(3);
    expect(PM_VIDYALAXMI.subventionLoanCap).toBe(1000000);
    expect(PM_VIDYALAXMI.subventionIncomeCap).toBe(800000);
    const { portal, ...pib } = PM_VIDYALAXMI.sources;
    expect(portal).toBe("https://pmvidyalaxmi.co.in");
    for (const url of Object.values(pib)) expect(url).toMatch(/^https:\/\/www\.pib\.gov\.in\//);
  });
});
