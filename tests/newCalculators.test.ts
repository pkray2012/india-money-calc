import { describe, it, expect } from "vitest";
import {
  calculateDa,
  calculateEpsPension,
  calculateEighthCpc,
  calculateLeaveEncashment,
  calculateApy,
  calculatePostOfficeRd,
  calculatePostOfficeFd,
  calculateGst,
  calculateGoldPrice,
  calculateFutureInflation,
  calculateCpiHistorical,
  calculateCiiIndexedCost,
} from "../src/calc/newCalculators.js";

describe("New Calculators Mathematical Verification", () => {
  it("DA Calculator: correctly computes 60% DA and arrears", () => {
    const result = calculateDa({ basicPay: 50000, currentDaPct: 60, revisedDaPct: 63, arrearsMonths: 3 });
    expect(result.currentMonthlyDa).toBe(30000);
    expect(result.revisedMonthlyDa).toBe(31500);
    expect(result.monthlyIncrease).toBe(1500);
    expect(result.totalArrears).toBe(4500);
    expect(result.currentMonthlyGross).toBe(80000);
  });

  it("EPS Pension Calculator: adheres to the statutory ₹25,000 cap (from 17 Sep 2026) and 2-year bonus", () => {
    // 25 years service (qualifies for 2 bonus years -> 27 years)
    const result = calculateEpsPension({
      pensionableSalary: 30000, // Capped at ₹25,000
      pensionableServiceYears: 25,
      retirementAge: 58,
    });
    expect(result.bonusYears).toBe(2);
    expect(result.effectiveServiceYears).toBe(27);
    expect(result.effectiveSalary).toBe(25000);
    // (25000 * 27) / 70 = 9642.86
    expect(result.finalMonthlyPension).toBe(9642.86);
  });

  it("EPS Pension Calculator: ₹15,000 average (service before Sep 2026) gives the old figure", () => {
    const result = calculateEpsPension({ pensionableSalary: 15000, pensionableServiceYears: 25, retirementAge: 58 });
    // (15000 * 27) / 70 = 5785.71
    expect(result.finalMonthlyPension).toBe(5785.71);
  });

  it("EPS Pension Calculator: respects minimum ₹1,000 pension floor", () => {
    const result = calculateEpsPension({
      pensionableSalary: 5000,
      pensionableServiceYears: 10,
      retirementAge: 58,
    });
    // (5000 * 10) / 70 = 714.29 -> Floor is 1000
    expect(result.finalMonthlyPension).toBe(1000);
    expect(result.isMinimumPensionApplied).toBe(true);
  });

  it("8th Pay Commission: computes fitment factor scenarios accurately", () => {
    const result = calculateEighthCpc({ basicPay7th: 44900, fitmentFactor: 2.28 });
    // 44900 * 2.28 = 102372 -> rounds to 102400
    expect(result.revisedBasic8th).toBe(102400);
    expect(result.currentDaAmount).toBe(Math.round(44900 * 0.63 * 100) / 100);
    expect(result.monthlyIncrease).toBeGreaterThan(0);
  });

  it("Leave Encashment: applies Sec 10(10AA) 25 Lakh cap and govt exemption", () => {
    // Central Govt: 100% exempt
    const govt = calculateLeaveEncashment({
      monthlyBasicPlusDa: 80000,
      completedYearsOfService: 20,
      earnedLeaveDaysBalance: 240,
      employmentType: "central_govt",
    });
    expect(govt.isFullyExempt).toBe(true);
    expect(govt.taxableAmount).toBe(0);

    // Private employee exceeding 25L cap
    const privateHigh = calculateLeaveEncashment({
      monthlyBasicPlusDa: 400000,
      completedYearsOfService: 25,
      earnedLeaveDaysBalance: 300,
      employmentType: "private_psu",
    });
    expect(privateHigh.statutoryLimit).toBe(2500000);
    expect(privateHigh.taxExemptAmount).toBeLessThanOrEqual(2500000);
    expect(privateHigh.taxableAmount).toBeGreaterThan(0);
  });

  it("Atal Pension Yojana: maps accurately to PFRDA master schedule", () => {
    const res18 = calculateApy({ entryAge: 18, targetMonthlyPension: 5000 });
    expect(res18.monthlyContribution).toBe(210);
    expect(res18.nomineeReturnCorpus).toBe(850000);
    expect(res18.yearsOfContribution).toBe(42);

    const res40 = calculateApy({ entryAge: 40, targetMonthlyPension: 5000 });
    expect(res40.monthlyContribution).toBe(1454);
    expect(res40.yearsOfContribution).toBe(20);
  });

  it("Post Office RD: calculates 5-year quarterly compounding", () => {
    const rd = calculatePostOfficeRd({ monthlyDeposit: 5000, annualInterestRate: 6.7 });
    expect(rd.totalDeposited).toBe(300000);
    expect(rd.maturityAmount).toBeGreaterThan(350000);
    expect(rd.totalInterestEarned).toBeGreaterThan(50000);
  });

  it("Post Office Time Deposit: calculates correctly and sets 80C badge", () => {
    const td5 = calculatePostOfficeFd({ depositAmount: 100000, tenureYears: 5 });
    expect(td5.is80cEligible).toBe(true);
    expect(td5.annualInterestRate).toBe(7.5);
    // 7.5% calculated quarterly, paid annually: 7,713.59 a year, not compounded across years.
    expect(td5.annualInterest).toBeCloseTo(7713.59, 2);
    expect(td5.totalInterestEarned).toBeCloseTo(38567.95, 2);
    expect(td5.maturityAmount).toBeCloseTo(138567.95, 2);

    const td1 = calculatePostOfficeFd({ depositAmount: 100000, tenureYears: 1 });
    expect(td1.is80cEligible).toBe(false);
    expect(td1.annualInterestRate).toBe(6.9);
  });

  it("GST Calculator: handles inclusive and exclusive modes", () => {
    const excl = calculateGst({ amount: 10000, gstRatePct: 18, mode: "exclusive", supplyType: "intra_state" });
    expect(excl.gstAmount).toBe(1800);
    expect(excl.totalGrossAmount).toBe(11800);
    expect(excl.cgstAmount).toBe(900);
    expect(excl.sgstAmount).toBe(900);

    const incl = calculateGst({ amount: 11800, gstRatePct: 18, mode: "inclusive" });
    expect(incl.netAmount).toBe(10000);
    expect(incl.gstAmount).toBe(1800);

    // GST 2.0 40% luxury slab
    const lux = calculateGst({ amount: 100000, gstRatePct: 40, mode: "exclusive", supplyType: "inter_state" });
    expect(lux.gstAmount).toBe(40000);
    expect(lux.totalGrossAmount).toBe(140000);
    expect(lux.igstAmount).toBe(40000);
  });

  it("Gold Price Calculator: calculates 22K with 3% GST and BIS hallmarking", () => {
    const gold = calculateGoldPrice({
      weightGrams: 10,
      purityKarat: 22,
      rate24kPer10Grams: 75000,
      makingChargeType: "percent",
      makingChargeValue: 10,
      includeHallmarking: true,
    });
    expect(gold.effectiveRatePerGram).toBe(6870); // 7500 * 91.6%
    expect(gold.goldValue).toBe(68700);
    expect(gold.makingCharges).toBe(6870);
    expect(gold.subtotalBeforeTax).toBe(75570);
    expect(gold.gstAmount).toBe(2267.1); // 3% of 75570
    expect(gold.hallmarkingFee).toBe(53.1);
    expect(gold.finalInvoicePrice).toBe(77890.2);
  });

  it("Inflation Calculator: projects future costs and historical indices", () => {
    const future = calculateFutureInflation({ currentAmount: 100000, yearsInFuture: 10, annualInflationPct: 6 });
    expect(future.futureCost).toBeGreaterThan(170000);
    expect(future.ruleOf72YearsToHalve).toBe(12);

    const hist = calculateCpiHistorical(10000, 2013, 2024);
    expect(hist).toBeGreaterThan(10000);

    const cii = calculateCiiIndexedCost(100000, "2001-02", "2024-25");
    expect(cii).toBe(363000); // 100000 * 363 / 100
  });
});
