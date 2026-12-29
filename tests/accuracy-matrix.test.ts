import { describe, expect, it } from "vitest";

// 1. EMI & Loans
import {
  calculateLoan,
  calculateCreditCardEmi,
} from "../src/calc/emi.js";

// 2. Investment
import {
  calculateSip,
  calculatePpf,
} from "../src/calc/investment.js";
import { calculateSukanyaSamriddhi, calculateScss, calculatePostOfficeMis } from "../src/calc/governmentSchemes.js";

// 3. Tax
import { calculateNewRegimeTax } from "../src/calc/incomeTax.js";
import { calculateCapitalGains } from "../src/calc/capitalGains.js";

// 4. General Math
import { calculateSimpleInterest, calculateCompoundInterest } from "../src/calc/interest.js";
import { calculatePercentages } from "../src/calc/general.js";

describe("70-Calculator Comprehensive Mathematical Accuracy Matrix", () => {
  // 1. EMI & LOANS
  it("EMI engine: normal, boundary, and edge cases", () => {
    // Normal: 10L at 8.5% for 120 months
    const norm = calculateLoan({ principal: 1000000, annualRate: 8.5, months: 120 });
    expect(norm.emi).toBe(12399);
    expect(Math.round(norm.totalPayment)).toBe(1487799);
    expect(Math.round(norm.totalInterest)).toBe(487799);

    // Boundary: 1 month tenure
    const singleMonth = calculateLoan({ principal: 12000, annualRate: 12, months: 1 });
    expect(singleMonth.emi).toBe(12120); // 12000 + 1% interest = 12120
    expect(singleMonth.totalInterest).toBe(120);

    // Edge: 0% interest
    const zeroRate = calculateLoan({ principal: 60000, annualRate: 0, months: 6 });
    expect(zeroRate.emi).toBe(10000);
    expect(zeroRate.totalInterest).toBe(0);
  });

  it("Credit card EMI: adds processing fee and 18% GST on interest", () => {
    const res = calculateCreditCardEmi({ amount: 50000, annualRate: 16, months: 6, processingFee: 500, gstPercent: 18 });
    expect(res.emi).toBeGreaterThan(0);
    expect(res.processingFee).toBe(500);
    expect(res.gstPercent).toBe(18);
    expect(res.gstAmount).toBe(Math.round(((res.totalInterest + 500) * 18) / 100 * 100) / 100);
    expect(res.totalCost).toBe(Math.round((res.totalPayment + res.processingFee + res.gstAmount) * 100) / 100);
  });

  // 2. INVESTMENTS
  it("SIP engine: compounding and annuity due formula", () => {
    // ₹10,000/mo at 12% for 10 years (120 months)
    const sip = calculateSip({ monthlyInvestment: 10000, expectedReturn: 12, years: 10 });
    expect(sip.investedAmount).toBe(1200000);
    expect(Math.round(sip.totalValue)).toBe(2323391);
    expect(Math.round(sip.estimatedReturns)).toBe(1123391);
  });

  it("PPF engine: 7.1% compounded annually with 15-year statutory lock-in", () => {
    const ppf = calculatePpf({ deposit: 150000, annualRate: 7.1, years: 15, frequency: "yearly" });
    expect(ppf.totalDeposited).toBe(2250000);
    expect(ppf.maturityValue).toBeGreaterThan(4000000);
  });

  it("SSY engine: 8.2% quarterly compounding, 15y deposit, 21y maturity", () => {
    const ssy = calculateSukanyaSamriddhi({ annualDeposit: 100000 });
    expect(ssy.totalInvested).toBe(1500000);
    expect(ssy.maturityValue).toBeGreaterThan(4500000);
  });

  it("SCSS & POMIS: quarterly and monthly payouts adhering to sovereign limits", () => {
    // SCSS: max 30L at 8.2%
    const scss = calculateScss({ deposit: 3000000 });
    expect(scss.quarterlyPayout).toBe(61500); // 30L * 8.2% / 4
    expect(scss.totalInterest).toBe(1230000); // 5 years x 2,46,000

    // POMIS: 9L single limit at 7.4%
    const pomis = calculatePostOfficeMis({ deposit: 900000 });
    expect(pomis.monthlyPayout).toBe(5550); // 9L * 7.4% / 12
  });

  // 3. TAX SUITE
  it("Income Tax AY 2026-27: verifies exact Section 87A rebate and marginal relief", () => {
    // Under 12L taxable -> Zero tax
    const t12L = calculateNewRegimeTax(1275000);
    expect(t12L.totalTax).toBe(0);

    // Marginal relief boundary: ₹12,00,001 taxable
    const tMarginal = calculateNewRegimeTax(1200001 + 75000);
    expect(tMarginal.taxAfterRebate).toBe(1);

    // Surcharge at 60L (10% surcharge)
    const t60L = calculateNewRegimeTax(6075000);
    expect(t60L.surcharge).toBeGreaterThan(0);
  });

  it("Capital Gains: 12.5% LTCG with ₹1.25L exemption and 20% STCG", () => {
    // Equity LTCG: 5L gain -> (5L - 1.25L) * 12.5% = 3.75L * 0.125 = 46,875 + 4% cess = 48,750
    const ltcg = calculateCapitalGains({ assetType: "equity", purchasePrice: 500000, salePrice: 1000000, holdingPeriodMonths: 24 });
    expect(ltcg.taxableGain).toBe(375000);
    expect(ltcg.taxBeforeCess).toBe(46875);
    expect(ltcg.totalTax).toBe(48750);

    // Equity STCG: 2L gain @ 20% = 40,000 + 4% cess = 41,600
    const stcg = calculateCapitalGains({ assetType: "equity", purchasePrice: 500000, salePrice: 700000, holdingPeriodMonths: 6 });
    expect(stcg.taxBeforeCess).toBe(40000);
    expect(stcg.totalTax).toBe(41600);
  });

  // 4. GENERAL MATH
  it("General math: simple interest, compound interest, percentages", () => {
    const si = calculateSimpleInterest({ principal: 100000, annualRate: 10, years: 3 });
    expect(si.interest).toBe(30000);
    expect(si.total).toBe(130000);

    const ci = calculateCompoundInterest({ principal: 100000, annualRate: 10, years: 3, frequency: 1 });
    expect(ci.interest).toBe(33100);

    const pct = calculatePercentages(25, 100);
    expect(pct.percentOf).toBe(25);
    expect(pct.isWhatPercentOf).toBe(25);
  });
});
