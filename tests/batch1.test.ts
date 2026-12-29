import { describe, expect, it } from "vitest";
import {
  calculateRd,
  calculateStepUpSip,
  calculateSwp,
  calculateSukanyaSamriddhi,
  calculateScss,
  calculatePostOfficeMis,
} from "../src/calc/investment.js";

describe("Recurring Deposit (RD) Engine", () => {
  it("calculates standard 12-month Bank RD correctly under IBA quarterly compounding", () => {
    // ₹5,000/mo for 12 months at 7% p.a.
    const res = calculateRd({
      monthlyDeposit: 5000,
      annualRate: 7.0,
      months: 12,
    });
    expect(res.totalDeposited).toBe(60000);
    // Compounded quarterly: maturity should be ~₹62,317
    expect(res.maturityValue).toBeGreaterThan(62200);
    expect(res.maturityValue).toBeLessThan(62400);
    expect(res.totalInterest).toBeCloseTo(res.maturityValue - 60000, 2);
    expect(res.yearly.length).toBe(1);
    expect(res.tdsThresholdExceeded).toBe(false);
  });

  it("handles Post Office RD fixed 60-month convention", () => {
    const res = calculateRd({
      monthlyDeposit: 1000,
      annualRate: 6.7,
      months: 12, // requested 12, but post office convention locks to 60
      convention: "post-office",
    });
    expect(res.months).toBe(60);
    expect(res.totalDeposited).toBe(60000);
    expect(res.maturityValue).toBeGreaterThan(70000);
    expect(res.yearly.length).toBe(5);
  });

  it("flags Section 194A TDS threshold correctly for general vs senior citizens", () => {
    // Large deposit generating > ₹50,000 interest per year
    const resGeneral = calculateRd({
      monthlyDeposit: 60000,
      annualRate: 7.5,
      months: 24,
      isSeniorCitizen: false,
    });
    expect(resGeneral.tdsThreshold).toBe(50000);
    expect(resGeneral.tdsThresholdExceeded).toBe(true);

    const resSenior = calculateRd({
      monthlyDeposit: 60000,
      annualRate: 7.5,
      months: 24,
      isSeniorCitizen: true,
    });
    expect(resSenior.tdsThreshold).toBe(100000);
  });

  it("handles edge cases: zero interest, negative values, 0 deposit", () => {
    const zeroRate = calculateRd({ monthlyDeposit: 5000, annualRate: 0, months: 12 });
    expect(zeroRate.totalInterest).toBe(0);
    expect(zeroRate.maturityValue).toBe(60000);

    const zeroDeposit = calculateRd({ monthlyDeposit: 0, annualRate: 7, months: 12 });
    expect(zeroDeposit.maturityValue).toBe(0);
  });
});

describe("Step-Up SIP Engine", () => {
  it("calculates percentage step-up SIP accurately", () => {
    // ₹10,000/mo, 10% annual step-up, 12% return, 5 years
    const res = calculateStepUpSip({
      monthlyInvestment: 10000,
      expectedReturn: 12,
      years: 5,
      stepUpType: "percent",
      stepUpValue: 10,
    });
    // Month 1-12: 10000
    // Month 13-24: 11000
    // Month 25-36: 12100
    // Month 37-48: 13310
    // Month 49-60: 14641
    const expectedInvested = (10000 + 11000 + 12100 + 13310 + 14641) * 12;
    expect(res.totalInvested).toBe(expectedInvested);
    expect(res.estimatedCorpus).toBeGreaterThan(res.totalInvested);
    expect(res.estimatedGain).toBeCloseTo(res.estimatedCorpus - res.totalInvested, 2);
    expect(res.yearly.length).toBe(5);
    expect(res.finalMonthlyInvestment).toBe(14641);
  });

  it("calculates fixed rupee step-up SIP accurately", () => {
    // ₹5,000/mo, ₹1,000 fixed increase every year, 10% return, 3 years
    const res = calculateStepUpSip({
      monthlyInvestment: 5000,
      expectedReturn: 10,
      years: 3,
      stepUpType: "fixed",
      stepUpValue: 1000,
    });
    // Y1: 5000 * 12 = 60000
    // Y2: 6000 * 12 = 72000
    // Y3: 7000 * 12 = 84000
    expect(res.totalInvested).toBe(60000 + 72000 + 84000);
    expect(res.finalMonthlyInvestment).toBe(7000);
    expect(res.estimatedCorpus).toBeGreaterThan(res.totalInvested);
  });

  it("handles 0% step-up (matching flat SIP)", () => {
    const res = calculateStepUpSip({
      monthlyInvestment: 5000,
      expectedReturn: 12,
      years: 3,
      stepUpType: "percent",
      stepUpValue: 0,
    });
    expect(res.totalInvested).toBe(5000 * 36);
    expect(res.finalMonthlyInvestment).toBe(5000);
  });

  it("handles zero or invalid inputs safely", () => {
    const res = calculateStepUpSip({
      monthlyInvestment: 0,
      expectedReturn: 12,
      years: 5,
      stepUpType: "percent",
      stepUpValue: 10,
    });
    expect(res.totalInvested).toBe(0);
    expect(res.estimatedCorpus).toBe(0);
  });
});

describe("Systematic Withdrawal Plan (SWP) Engine", () => {
  it("simulates sustainable SWP where growth exceeds withdrawal", () => {
    // ₹1 Crore corpus, ₹50,000/mo withdrawal (6L/yr = 6%), 10% return, 10 years
    const res = calculateSwp({
      initialCorpus: 10000000,
      monthlyWithdrawal: 50000,
      expectedReturn: 10,
      years: 10,
    });
    expect(res.isDepleted).toBe(false);
    expect(res.totalWithdrawn).toBe(50000 * 120);
    expect(res.remainingCorpus).toBeGreaterThan(10000000); // Grew despite withdrawals
    expect(res.yearly.length).toBe(10);
  });

  it("accurately detects capital depletion when withdrawals exceed compounding", () => {
    // ₹10 Lakh corpus, ₹50,000/mo withdrawal (6L/yr), only 6% return, 5 years
    const res = calculateSwp({
      initialCorpus: 1000000,
      monthlyWithdrawal: 50000,
      expectedReturn: 6,
      years: 5,
    });
    expect(res.isDepleted).toBe(true);
    expect(res.depletionMonth).toBeDefined();
    expect(res.depletionMonth).toBeGreaterThan(12);
    expect(res.depletionMonth).toBeLessThan(36);
    expect(res.remainingCorpus).toBe(0);
  });

  it("handles annual step-up in withdrawal amount for inflation", () => {
    const res = calculateSwp({
      initialCorpus: 5000000,
      monthlyWithdrawal: 25000,
      expectedReturn: 8,
      years: 5,
      annualStepUpPercent: 10,
    });
    expect(res.finalMonthlyWithdrawal).toBeGreaterThan(25000);
    expect(res.totalWithdrawn).toBeGreaterThan(25000 * 60);
  });
});

describe("Sukanya Samriddhi Yojana (SSY) Engine", () => {
  it("calculates exact 15-year deposit and 21-year maturity rules", () => {
    // ₹1,50,000 max deposit/year, 8.2% rate
    const res = calculateSukanyaSamriddhi({
      annualDeposit: 150000,
      annualRate: 8.2,
      girlAgeAtOpening: 1,
    });
    expect(res.depositPeriodYears).toBe(15);
    expect(res.maturityPeriodYears).toBe(21);
    expect(res.totalInvested).toBe(150000 * 15); // ₹22,50,000
    expect(res.maturityValue).toBeGreaterThan(6500000); // ~₹69+ Lakhs
    expect(res.totalInterest).toBe(res.maturityValue - 2250000);
    expect(res.yearly.length).toBe(21);

    // Verify deposits stop after year 15:
    expect(res.yearly[14].depositedThisYear).toBe(150000);
    expect(res.yearly[15].depositedThisYear).toBe(0);
    expect(res.yearly[20].depositedThisYear).toBe(0);

    // Verify girl age tracking:
    expect(res.girlAgeAtOpening).toBe(1);
    expect(res.girlAgeAtMaturity).toBe(22);
    expect(res.yearly[16].note).toContain("partial withdrawal"); // age 18
  });

  it("handles custom rates and minimum deposit (₹250)", () => {
    const res = calculateSukanyaSamriddhi({
      annualDeposit: 250,
      annualRate: 8.0,
      girlAgeAtOpening: 5,
    });
    expect(res.totalInvested).toBe(250 * 15);
    expect(res.maturityValue).toBeGreaterThan(3750);
  });
});

describe("Senior Citizen Savings Scheme (SCSS) Engine", () => {
  it("calculates statutory quarterly payouts on ₹30 Lakh maximum deposit", () => {
    // ₹30 Lakh, 8.2%, 5 years
    const res = calculateScss({
      deposit: 3000000,
      annualRate: 8.2,
      tenureYears: 5,
    });
    // 30,00,000 * 8.2% = 2,46,000 per year / 4 = 61,500 per quarter
    expect(res.quarterlyPayout).toBe(61500);
    expect(res.annualInterest).toBe(246000);
    expect(res.totalInterest).toBe(246000 * 5); // 12,30,000
    expect(res.maturityValue).toBe(3000000);
    expect(res.isTdsApplicable).toBe(true); // > 50,000
    expect(res.schedule.length).toBe(20); // 5 * 4 quarters
    expect(res.schedule[0].payoutDateLabel).toContain("1 Apr");
  });

  it("handles 8-year extension tenure correctly", () => {
    const res = calculateScss({
      deposit: 1000000,
      annualRate: 8.2,
      tenureYears: 8,
    });
    expect(res.schedule.length).toBe(32); // 8 * 4
    expect(res.totalInterest).toBe(res.annualInterest * 8);
  });
});

describe("Post Office Monthly Income Scheme (POMIS) Engine", () => {
  it("calculates exact monthly payouts for single account limit (₹9 Lakh)", () => {
    // ₹9 Lakh, 7.4%, 5 years
    const res = calculatePostOfficeMis({
      deposit: 900000,
      annualRate: 7.4,
      accountType: "single",
    });
    // 9,00,000 * 7.4% = 66,600 / 12 = 5,550/mo
    expect(res.monthlyPayout).toBe(5550);
    expect(res.annualInterest).toBe(66600);
    expect(res.totalInterest).toBe(66600 * 5); // 3,33,000
    expect(res.maturityValue).toBe(900000);
    expect(res.yearly.length).toBe(5);

    // Premature penalty check:
    expect(res.prematurePenalty1To3Years).toBe(18000); // 2% of 9L
    expect(res.prematurePenalty3To5Years).toBe(9000);  // 1% of 9L
    expect(res.yearly[0].refundIfPrematureClosed).toBe(882000);
    expect(res.yearly[3].refundIfPrematureClosed).toBe(891000);
    expect(res.yearly[4].refundIfPrematureClosed).toBe(900000);
  });

  it("calculates exact monthly payouts for joint account limit (₹15 Lakh)", () => {
    const res = calculatePostOfficeMis({
      deposit: 1500000,
      annualRate: 7.4,
      accountType: "joint",
    });
    // 15,00,000 * 7.4% = 1,11,000 / 12 = 9,250/mo
    expect(res.monthlyPayout).toBe(9250);
    expect(res.annualInterest).toBe(111000);
    expect(res.totalInterest).toBe(555000);
  });
});
