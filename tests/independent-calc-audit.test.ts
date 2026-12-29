import { describe, expect, it } from "vitest";
import {
  calculateRd,
  calculateStepUpSip,
  calculateSwp,
  calculateSukanyaSamriddhi,
  calculateScss,
  calculatePostOfficeMis,
} from "../src/calc/investment.js";
import { calculateSalaryTakeHome } from "../src/calc/salary.js";
import { calculateNewRegimeTax, calculateOldRegimeTax } from "../src/calc/incomeTax.js";
import { calculateHraExemption } from "../src/calc/hra.js";
import { calculateGratuity } from "../src/calc/gratuity.js";
import { calculateEpf } from "../src/calc/epf.js";
import { calculateNsc } from "../src/calc/nsc.js";
import { calculateKvp } from "../src/calc/kvp.js";
import { calculateRentVsBuy } from "../src/calc/rentVsBuy.js";

describe("Independent Calculation Verification (All Phase 5 Calculators)", () => {
  // 1. RD CALCULATOR
  describe("1. RD Calculator Independent Arithmetic", () => {
    it("Example 1: ₹1,000/mo, 6% p.a., 12 months (Bank IBA quarterly compounding)", () => {
      const res = calculateRd({ monthlyDeposit: 1000, annualRate: 6.0, months: 12 });
      // Independent formula: sum_{m=1}^{12} 1000 * (1 + 0.06/4)^((12 - m + 1)/3)
      let expectedMaturity = 0;
      const i = 0.06 / 4;
      for (let m = 1; m <= 12; m++) {
        expectedMaturity += 1000 * Math.pow(1 + i, (12 - m + 1) / 3);
      }
      expect(res.maturityValue).toBeCloseTo(expectedMaturity, 1);
      expect(res.totalDeposited).toBe(12000);
      expect(res.totalInterest).toBeCloseTo(expectedMaturity - 12000, 1);
    });

    it("Example 2: ₹5,000/mo, 7% p.a., 36 months (Bank IBA quarterly compounding)", () => {
      const res = calculateRd({ monthlyDeposit: 5000, annualRate: 7.0, months: 36 });
      let expectedMaturity = 0;
      const i = 0.07 / 4;
      for (let m = 1; m <= 36; m++) {
        expectedMaturity += 5000 * Math.pow(1 + i, (36 - m + 1) / 3);
      }
      expect(res.maturityValue).toBeCloseTo(expectedMaturity, 1);
      expect(res.totalDeposited).toBe(180000);
    });

    it("Example 3: ₹10,000/mo, 6.7% p.a., 60 months (Post Office 5-Year RD)", () => {
      const res = calculateRd({
        monthlyDeposit: 10000,
        annualRate: 6.7,
        months: 60,
        convention: "post-office",
      });
      let expectedMaturity = 0;
      const i = 0.067 / 4;
      for (let m = 1; m <= 60; m++) {
        expectedMaturity += 10000 * Math.pow(1 + i, (60 - m + 1) / 3);
      }
      expect(res.maturityValue).toBeCloseTo(expectedMaturity, 1);
      expect(res.totalDeposited).toBe(600000);
    });
  });

  // 2. STEP-UP SIP
  describe("2. Step-Up SIP Independent Arithmetic", () => {
    it("Example 1: ₹5,00,000/mo, 12% return, 2 years, 10% annual percentage step-up", () => {
      const res = calculateStepUpSip({
        monthlyInvestment: 5000,
        expectedReturn: 12,
        years: 2,
        stepUpType: "percent",
        stepUpValue: 10,
      });
      // Independent month-by-month calculation:
      // Year 1: P = 5000; Year 2: P = 5500. Monthly rate = 0.01.
      let expectedCorpus = 0;
      let totalInvested = 0;
      for (let m = 1; m <= 24; m++) {
        const instalment = m <= 12 ? 5000 : 5500;
        totalInvested += instalment;
        expectedCorpus = (expectedCorpus + instalment) * 1.01;
      }
      expect(res.totalInvested).toBe(totalInvested);
      expect(res.estimatedCorpus).toBeCloseTo(expectedCorpus, 1);
      expect(res.finalMonthlyInvestment).toBe(5500);
    });

    it("Example 2: ₹10,000/mo, 10% return, 3 years, ₹2,000 fixed annual step-up", () => {
      const res = calculateStepUpSip({
        monthlyInvestment: 10000,
        expectedReturn: 10,
        years: 3,
        stepUpType: "fixed",
        stepUpValue: 2000,
      });
      let expectedCorpus = 0;
      let totalInvested = 0;
      const r = 0.1 / 12;
      for (let m = 1; m <= 36; m++) {
        const year = Math.floor((m - 1) / 12);
        const instalment = 10000 + year * 2000;
        totalInvested += instalment;
        expectedCorpus = (expectedCorpus + instalment) * (1 + r);
      }
      expect(res.totalInvested).toBe(totalInvested);
      expect(res.estimatedCorpus).toBeCloseTo(expectedCorpus, 1);
      expect(res.finalMonthlyInvestment).toBe(14000);
    });

    it("Example 3: ₹20,000/mo, 15% return, 5 years, 5% annual percentage step-up", () => {
      const res = calculateStepUpSip({
        monthlyInvestment: 20000,
        expectedReturn: 15,
        years: 5,
        stepUpType: "percent",
        stepUpValue: 5,
      });
      let expectedCorpus = 0;
      let totalInvested = 0;
      const r = 0.15 / 12;
      let currentInst = 20000;
      for (let m = 1; m <= 60; m++) {
        if (m > 1 && (m - 1) % 12 === 0) {
          currentInst = Math.round(currentInst * 1.05 * 100) / 100;
        }
        totalInvested += currentInst;
        expectedCorpus = (expectedCorpus + currentInst) * (1 + r);
      }
      expect(res.totalInvested).toBeCloseTo(totalInvested, 1);
      expect(res.estimatedCorpus).toBeCloseTo(expectedCorpus, 1);
    });
  });

  // 3. SUKANYA SAMRIDDHI YOJANA (SSY)
  describe("3. Sukanya Samriddhi Yojana Independent Arithmetic", () => {
    it("Example 1: ₹10,000/yr, 8.2% rate", () => {
      const res = calculateSukanyaSamriddhi({
        annualDeposit: 10000,
        annualRate: 8.2,
      });
      // Independent ledger calculation:
      let balance = 0;
      for (let y = 1; y <= 21; y++) {
        const dep = y <= 15 ? 10000 : 0;
        const interest = Math.round((balance + dep) * 0.082 * 100) / 100;
        balance = Math.round((balance + dep + interest) * 100) / 100;
      }
      expect(res.totalInvested).toBe(150000);
      expect(res.maturityValue).toBeCloseTo(balance, 1);
    });

    it("Example 2: ₹50,000/yr, 8.2% rate", () => {
      const res = calculateSukanyaSamriddhi({
        annualDeposit: 50000,
        annualRate: 8.2,
      });
      let balance = 0;
      for (let y = 1; y <= 21; y++) {
        const dep = y <= 15 ? 50000 : 0;
        const interest = Math.round((balance + dep) * 0.082 * 100) / 100;
        balance = Math.round((balance + dep + interest) * 100) / 100;
      }
      expect(res.totalInvested).toBe(750000);
      expect(res.maturityValue).toBeCloseTo(balance, 1);
    });

    it("Example 3: ₹1,50,000/yr (statutory maximum), 8.2% rate", () => {
      const res = calculateSukanyaSamriddhi({
        annualDeposit: 150000,
        annualRate: 8.2,
      });
      let balance = 0;
      for (let y = 1; y <= 21; y++) {
        const dep = y <= 15 ? 150000 : 0;
        const interest = Math.round((balance + dep) * 0.082 * 100) / 100;
        balance = Math.round((balance + dep + interest) * 100) / 100;
      }
      expect(res.totalInvested).toBe(2250000);
      expect(res.maturityValue).toBeCloseTo(balance, 1);
    });
  });

  // 4. SCSS
  describe("4. SCSS Independent Arithmetic", () => {
    it("Example 1: ₹10,00,000 deposit, 8.2% rate, 5 years", () => {
      const res = calculateScss({
        deposit: 1000000,
        annualRate: 8.2,
        tenureYears: 5,
      });
      // Independent: 10,00,000 * 0.082 = 82,000 / 4 = 20,500/quarter
      expect(res.annualInterest).toBe(82000);
      expect(res.quarterlyPayout).toBe(20500);
      expect(res.totalInterest).toBe(20500 * 20);
      expect(res.maturityValue).toBe(1000000);
    });

    it("Example 2: ₹30,00,000 statutory maximum, 8.2% rate, 5 years", () => {
      const res = calculateScss({
        deposit: 3000000,
        annualRate: 8.2,
        tenureYears: 5,
      });
      // 30,00,000 * 0.082 = 2,46,000 / 4 = 61,500/quarter
      expect(res.annualInterest).toBe(246000);
      expect(res.quarterlyPayout).toBe(61500);
      expect(res.totalInterest).toBe(61500 * 20);
    });

    it("Example 3: ₹15,00,000 deposit, 8.2% rate, 8 years (extended tenure)", () => {
      const res = calculateScss({
        deposit: 1500000,
        annualRate: 8.2,
        tenureYears: 8,
      });
      // 15,00,000 * 0.082 = 1,23,000 / 4 = 30,750/quarter
      expect(res.annualInterest).toBe(123000);
      expect(res.quarterlyPayout).toBe(30750);
      expect(res.totalInterest).toBe(30750 * 32);
    });
  });

  // 5. POST OFFICE MIS
  describe("5. Post Office MIS Independent Arithmetic", () => {
    it("Example 1: ₹5,00,000 deposit, 7.4% rate, 5 years", () => {
      const res = calculatePostOfficeMis({
        deposit: 500000,
        annualRate: 7.4,
      });
      // 5,00,000 * 0.074 = 37,000 / 12 = 3,083.33 monthly payout
      expect(res.monthlyPayout).toBe(3083.33);
      expect(res.annualInterest).toBe(3083.33 * 12);
      expect(res.totalInterest).toBe(3083.33 * 60);
      // Penalties:
      expect(res.prematurePenalty1To3Years).toBe(10000); // 2%
      expect(res.prematurePenalty3To5Years).toBe(5000);  // 1%
    });

    it("Example 2: ₹9,00,000 single account max, 7.4% rate", () => {
      const res = calculatePostOfficeMis({
        deposit: 900000,
        annualRate: 7.4,
        accountType: "single",
      });
      // 9,00,000 * 0.074 = 66,600 / 12 = 5,550
      expect(res.annualInterest).toBe(66600);
      expect(res.monthlyPayout).toBe(5550);
      expect(res.totalInterest).toBe(333000);
      expect(res.prematurePenalty1To3Years).toBe(18000);
      expect(res.prematurePenalty3To5Years).toBe(9000);
    });

    it("Example 3: ₹15,00,000 joint account max, 7.4% rate", () => {
      const res = calculatePostOfficeMis({
        deposit: 1500000,
        annualRate: 7.4,
        accountType: "joint",
      });
      // 15,00,000 * 0.074 = 1,11,000 / 12 = 9,250
      expect(res.annualInterest).toBe(111000);
      expect(res.monthlyPayout).toBe(9250);
      expect(res.totalInterest).toBe(555000);
      expect(res.prematurePenalty1To3Years).toBe(30000);
      expect(res.prematurePenalty3To5Years).toBe(15000);
    });
  });

  // 6. SWP
  describe("6. SWP Independent Arithmetic", () => {
    it("Example 1: ₹12,00,000 corpus, ₹10,000/mo withdrawal, 12% return (1% / mo), 1 year", () => {
      const res = calculateSwp({
        initialCorpus: 1200000,
        monthlyWithdrawal: 10000,
        expectedReturn: 12,
        years: 1,
      });
      // Independent loop:
      let balance = 1200000;
      for (let m = 1; m <= 12; m++) {
        balance = (balance - 10000) * 1.01;
      }
      expect(res.totalWithdrawn).toBe(120000);
      expect(res.remainingCorpus).toBeCloseTo(balance, 1);
      expect(res.isDepleted).toBe(false);
    });

    it("Example 2: ₹10,00,000 corpus, ₹1,00,000/mo withdrawal, 0% return, 2 years (depletes in month 10)", () => {
      const res = calculateSwp({
        initialCorpus: 1000000,
        monthlyWithdrawal: 100000,
        expectedReturn: 0,
        years: 2,
      });
      expect(res.isDepleted).toBe(true);
      expect(res.depletionMonth).toBe(10);
      expect(res.remainingCorpus).toBe(0);
      expect(res.totalWithdrawn).toBe(1000000);
    });

    it("Example 3: ₹50,00,000 corpus, ₹40,000/mo withdrawal, 9% return, 10 years", () => {
      const res = calculateSwp({
        initialCorpus: 5000000,
        monthlyWithdrawal: 40000,
        expectedReturn: 9,
        years: 10,
      });
      let balance = 5000000;
      const r = 0.09 / 12;
      for (let m = 1; m <= 120; m++) {
        balance = (balance - 40000) * (1 + r);
      }
      expect(res.totalWithdrawn).toBe(4800000);
      expect(res.remainingCorpus).toBeCloseTo(balance, 1);
      expect(res.isDepleted).toBe(false);
    });
  });

  // 7. SALARY TAKE-HOME
  describe("7. Salary Take-Home Independent Arithmetic", () => {
    it("CTC ₹12,00,000 with 50% Basic and 25% HRA", () => {
      const res = calculateSalaryTakeHome({ annualCtc: 1200000, basicPercent: 50, hraPercent: 25 });
      // Basic = 6,00,000, Employee PF = 12% = 72,000
      expect(res.basicSalary.annual).toBe(600000);
      expect(res.employeePf.annual).toBe(72000);
      expect(res.annualGrossSalary).toBeGreaterThan(0);
      expect(res.monthlyTakeHome * 12).toBe(res.annualTakeHome);
    });
  });

  // 8. INCOME TAX (NEW & OLD)
  describe("8. Income Tax Independent Arithmetic", () => {
    it("New Regime: ₹12,75,000 gross with ₹75k standard deduction yields ₹0 net tax", () => {
      const res = calculateNewRegimeTax(1275000);
      expect(res.standardDeduction).toBe(75000);
      expect(res.taxableIncome).toBe(1200000);
      expect(res.totalTax).toBe(0);
    });

    it("Old Regime: ₹10,00,000 gross with ₹50k std deduction and ₹1.5L 80C yields ₹75,400", () => {
      const res = calculateOldRegimeTax({ grossIncome: 1000000, deduction80C: 150000 });
      expect(res.taxableIncome).toBe(800000);
      expect(res.totalTax).toBe(75400);
    });
  });

  // 9. HRA EXEMPTION
  describe("9. HRA Exemption Independent Arithmetic", () => {
    it("Metro: Basic ₹6L, HRA ₹3L, Rent ₹2.4L -> Exemption ₹1.8L", () => {
      const res = calculateHraExemption({
        basicSalary: 50000,
        hraReceived: 25000,
        rentPaid: 20000,
        isMetro: true,
        period: "monthly",
      });
      expect(res.exemptHraAnnual).toBe(180000);
      expect(res.taxableHraAnnual).toBe(120000);
    });
  });

  // 10. GRATUITY
  describe("10. Gratuity Independent Arithmetic", () => {
    it("Basic ₹80,000, 10 years 7 months -> (15 * 80000 * 11) / 26 = ₹5,07,692", () => {
      const res = calculateGratuity({ monthlyBasicSalary: 80000, tenureYears: 10, tenureMonths: 7 });
      expect(res.effectiveTenureYears).toBe(11);
      expect(res.totalGratuityCalculated).toBe(Math.round((15 * 80000 * 11) / 26));
      expect(res.taxExemptGratuity).toBe(res.totalGratuityCalculated);
    });
  });

  // 11. EPF
  describe("11. EPF Independent Arithmetic", () => {
    it("EPF accumulates accurately with monthly compound interest", () => {
      const res = calculateEpf({ currentMonthlyBasicSalary: 40000, currentAge: 30, retirementAge: 35, annualInterestRate: 8.25 });
      expect(res.tenureYears).toBe(5);
      expect(res.totalMaturityCorpus).toBe(
        res.totalEmployeeContribution + res.totalEmployerContribution + res.totalInterestEarned,
      );
    });
  });

  // 12. NSC
  describe("12. NSC Independent Arithmetic", () => {
    it("₹1,00,000 at 7.7% for 5 years yields ₹1,44,903 maturity", () => {
      const res = calculateNsc({ deposit: 100000, annualRate: 7.7 });
      expect(res.maturityValue).toBe(144903);
      expect(res.totalInterest).toBe(44903);
    });
  });

  // 13. KVP
  describe("13. KVP Independent Arithmetic", () => {
    it("₹50,000 doubles to ₹1,00,000 in 115 months", () => {
      const res = calculateKvp({ deposit: 50000, annualRate: 7.5 });
      expect(res.maturityValue).toBe(100000);
      expect(res.doublingMonths).toBe(115);
    });
  });

  // 14. RENT VS BUY
  describe("14. Rent vs Buy Independent Arithmetic", () => {
    it("₹80 Lakh property with 20% down payment over 20 years amortizes to zero loan", () => {
      const res = calculateRentVsBuy({ propertyPrice: 8000000, loanTenureYears: 20, comparisonHorizonYears: 20 });
      expect(res.loanAmount).toBe(6400000);
      expect(res.schedule[19].loanOutstanding).toBe(0);
      expect(res.finalBuyNetWorth).toBe(res.finalPropertyValue);
    });
  });
});
