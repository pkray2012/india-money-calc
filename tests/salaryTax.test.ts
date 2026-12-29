import { describe, expect, it } from "vitest";
import {
  calculateNewRegimeTax,
  calculateOldRegimeTax,
  compareIncomeTax,
} from "../src/calc/incomeTax.js";
import { calculateSalaryTakeHome } from "../src/calc/salary.js";
import { calculateHraExemption } from "../src/calc/hra.js";
import { calculateGratuity } from "../src/calc/gratuity.js";
import { calculateEpf } from "../src/calc/epf.js";

describe("Batch 2: Salary & Tax Suite Engines", () => {
  describe("Income Tax Engine (New vs Old Regimes)", () => {
    it("gives zero tax under New Regime for gross income <= ₹12,75,000 with standard deduction", () => {
      // Gross 12.75L - 75k std deduction = 12L taxable <= 12L.
      // Slabs: 0-4L (0), 4-8L (5% on 4L = 20,000), 8-12L (10% on 4L = 40,000). Full rebate of 60,000 -> 0 tax.
      const res = calculateNewRegimeTax(1275000);
      expect(res.standardDeduction).toBe(75000);
      expect(res.taxableIncome).toBe(1200000);
      expect(res.taxBeforeRebate).toBe(60000);
      expect(res.rebate87A).toBe(60000);
      expect(res.totalTax).toBe(0);
    });

    it("verifies user mandatory salary benchmark tests: 12.75L -> 0, 10L -> 0, 16L -> correct tax incl. 4% cess", () => {
      // 1. ₹12,75,000 salary -> ₹0 tax (New Regime)
      const res1275 = calculateNewRegimeTax(1275000);
      expect(res1275.standardDeduction).toBe(75000);
      expect(res1275.taxableIncome).toBe(1200000);
      expect(res1275.rebate87A).toBe(60000);
      expect(res1275.totalTax).toBe(0);

      // 2. ₹10,00,000 salary -> ₹0 tax (New Regime)
      const res1000 = calculateNewRegimeTax(1000000);
      expect(res1000.standardDeduction).toBe(75000);
      expect(res1000.taxableIncome).toBe(925000);
      expect(res1000.taxBeforeRebate).toBe(32500); // 20,000 (4-8L) + 12,500 (8-9.25L)
      expect(res1000.rebate87A).toBe(32500);
      expect(res1000.totalTax).toBe(0);

      // 3. ₹16,00,000 salary -> ₹1,13,100 tax incl. 4% cess
      const res1600 = calculateNewRegimeTax(1600000);
      expect(res1600.standardDeduction).toBe(75000);
      expect(res1600.taxableIncome).toBe(1525000);
      expect(res1600.taxBeforeRebate).toBe(108750); // 20k (4-8L) + 40k (8-12L) + 48.75k (12-15.25L @ 15%)
      expect(res1600.rebate87A).toBe(0);
      expect(res1600.cess).toBe(4350); // 4% of 1,08,750
      expect(res1600.totalTax).toBe(113100);
    });

    it("verifies all required New Regime Section 87A test cases", () => {
      // For taxable income testing, pass (taxable + 75000) as gross, so taxableIncome equals target
      // 1. Taxable income ₹5,00,000: Tax before rebate = 5% of 1L = 5,000. Rebate = 5,000 -> Tax = 0
      const res5L = calculateNewRegimeTax(500000 + 75000);
      expect(res5L.taxableIncome).toBe(500000);
      expect(res5L.taxBeforeRebate).toBe(5000);
      expect(res5L.rebate87A).toBe(5000);
      expect(res5L.totalTax).toBe(0);

      // 2. Taxable income ₹7,00,000: Tax before rebate = 5% of 3L = 15,000. Rebate = 15,000 -> Tax = 0
      const res7L = calculateNewRegimeTax(700000 + 75000);
      expect(res7L.taxableIncome).toBe(700000);
      expect(res7L.taxBeforeRebate).toBe(15000);
      expect(res7L.rebate87A).toBe(15000);
      expect(res7L.totalTax).toBe(0);

      // 3. Taxable income ₹10,00,000: 4L@5% (20k) + 2L@10% (20k) = 40k. Rebate = 40k -> Tax = 0
      const res10L = calculateNewRegimeTax(1000000 + 75000);
      expect(res10L.taxableIncome).toBe(1000000);
      expect(res10L.taxBeforeRebate).toBe(40000);
      expect(res10L.rebate87A).toBe(40000);
      expect(res10L.totalTax).toBe(0);

      // 4. Taxable income ₹11,00,000: 4L@5% (20k) + 3L@10% (30k) = 50k. Rebate = 50k -> Tax = 0
      const res11L = calculateNewRegimeTax(1100000 + 75000);
      expect(res11L.taxableIncome).toBe(1100000);
      expect(res11L.taxBeforeRebate).toBe(50000);
      expect(res11L.rebate87A).toBe(50000);
      expect(res11L.totalTax).toBe(0);

      // 5. Taxable income ₹12,00,000: 4L@5% (20k) + 4L@10% (40k) = 60k. Rebate = 60k -> Tax = 0
      const res12L = calculateNewRegimeTax(1200000 + 75000);
      expect(res12L.taxableIncome).toBe(1200000);
      expect(res12L.taxBeforeRebate).toBe(60000);
      expect(res12L.rebate87A).toBe(60000);
      expect(res12L.totalTax).toBe(0);

      // 6. Taxable income ₹12,00,001 (Marginal relief boundary):
      // Tax cannot exceed excess income (₹1)
      const res12L1 = calculateNewRegimeTax(1200001 + 75000);
      expect(res12L1.taxableIncome).toBe(1200001);
      expect(res12L1.taxAfterRebate).toBe(1);
      expect(res12L1.totalTax).toBe(1); // 1 + 0 cess

      // 7. Taxable income ₹12,25,000:
      // Slab tax = 63,750, excess over 12L = 25,000. Marginal relief caps tax at 25,000 + 4% cess = 26,000
      const res1225L = calculateNewRegimeTax(1225000 + 75000);
      expect(res1225L.taxableIncome).toBe(1225000);
      expect(res1225L.taxBeforeRebate).toBe(63750);
      expect(res1225L.taxAfterRebate).toBe(25000);
      expect(res1225L.cess).toBe(1000);
      expect(res1225L.totalTax).toBe(26000);

      // 8. Taxable income ₹12,50,000:
      // Slab tax = 67,500, excess over 12L = 50,000. Marginal relief caps tax at 50,000 + 4% cess = 52,000
      const res1250L = calculateNewRegimeTax(1250000 + 75000);
      expect(res1250L.taxableIncome).toBe(1250000);
      expect(res1250L.taxBeforeRebate).toBe(67500);
      expect(res1250L.taxAfterRebate).toBe(50000);
      expect(res1250L.cess).toBe(2000);
      expect(res1250L.totalTax).toBe(52000);

      // 9. Taxable income ₹12,75,000:
      // Slab tax = 71,250, excess over 12L = 75,000. Slab tax <= excess, so marginal relief ends.
      // Cess = 4% of 71,250 = 2,850. Total tax = 74,100
      const res1275L = calculateNewRegimeTax(1275000 + 75000);
      expect(res1275L.taxableIncome).toBe(1275000);
      expect(res1275L.taxBeforeRebate).toBe(71250);
      expect(res1275L.rebate87A).toBe(0);
      expect(res1275L.cess).toBe(2850);
      expect(res1275L.totalTax).toBe(74100);

      // 10. Taxable income ₹12,75,001:
      const res1275L1 = calculateNewRegimeTax(1275001 + 75000);
      expect(res1275L1.taxableIncome).toBe(1275001);
      expect(res1275L1.taxBeforeRebate).toBe(71250);
      expect(res1275L1.rebate87A).toBe(0);
      expect(res1275L1.cess).toBe(2850);
      expect(res1275L1.totalTax).toBe(74100);

      // 11. Taxable income ₹13,00,000: 20k + 40k + 15k = 75k. No marginal relief. Cess 3,000 -> 78,000
      const res13L = calculateNewRegimeTax(1300000 + 75000);
      expect(res13L.taxableIncome).toBe(1300000);
      expect(res13L.taxBeforeRebate).toBe(75000);
      expect(res13L.rebate87A).toBe(0);
      expect(res13L.cess).toBe(3000);
      expect(res13L.totalTax).toBe(78000);
    });

    it("verifies all required Old Regime Section 87A test cases", () => {
      // 1. Taxable income ₹3,00,000: 5% of 50k = 2,500. Rebate = 2,500 -> 0 tax
      const res3L = calculateOldRegimeTax({ grossIncome: 300000 + 50000 });
      expect(res3L.taxableIncome).toBe(300000);
      expect(res3L.taxBeforeRebate).toBe(2500);
      expect(res3L.rebate87A).toBe(2500);
      expect(res3L.totalTax).toBe(0);

      // 2. Taxable income ₹5,00,000: 5% of 2.5L = 12,500. Rebate = 12,500 -> 0 tax
      const res5L = calculateOldRegimeTax({ grossIncome: 500000 + 50000 });
      expect(res5L.taxableIncome).toBe(500000);
      expect(res5L.taxBeforeRebate).toBe(12500);
      expect(res5L.rebate87A).toBe(12500);
      expect(res5L.totalTax).toBe(0);

      // 3. Taxable income ₹5,00,001: Exceeds ₹5,00,000, no rebate. Tax = 12,500 + 500 cess = 13,000
      const res5L1 = calculateOldRegimeTax({ grossIncome: 500001 + 50000 });
      expect(res5L1.taxableIncome).toBe(500001);
      expect(res5L1.rebate87A).toBe(0);
      expect(res5L1.totalTax).toBe(13000);

      // 4. Taxable income ₹7,50,000: 12,500 + 20% of 2.5L (50k) = 62,500 + 2,500 cess = 65,000
      const res75L = calculateOldRegimeTax({ grossIncome: 750000 + 50000 });
      expect(res75L.taxableIncome).toBe(750000);
      expect(res75L.totalTax).toBe(65000);

      // 5. Taxable income ₹10,00,000: 12,500 + 20% of 5L (100k) = 1,12,500 + 4,500 cess = 1,17,000
      const res10L = calculateOldRegimeTax({ grossIncome: 1000000 + 50000 });
      expect(res10L.taxableIncome).toBe(1000000);
      expect(res10L.totalTax).toBe(117000);
    });

    it("accurately calculates New Regime tax on ₹15,00,000", () => {
      // Gross 15L - 75k std deduction = 14,25,000.
      // 0-4L: 0
      // 4-8L (4L @ 5%): 20,000
      // 8-12L (4L @ 10%): 40,000
      // 12-14.25L (2.25L @ 15%): 33,750
      // Total tax before cess: 93,750
      // 4% cess: 3,750
      // Total tax: 97,500
      const res = calculateNewRegimeTax(1500000);
      expect(res.standardDeduction).toBe(75000);
      expect(res.taxableIncome).toBe(1425000);
      expect(res.taxBeforeRebate).toBe(93750);
      expect(res.cess).toBe(3750);
      expect(res.totalTax).toBe(97500);
      expect(res.monthlyTax).toBe(Math.round(97500 / 12));
    });

    it("accurately calculates Old Regime tax with 80C and standard deduction", () => {
      // Gross 10L - 50k std deduction - 1.5L 80C = 8,00,000 taxable.
      // 0-2.5L: 0
      // 2.5-5L (2.5L @ 5%): 12,500
      // 5-8L (3L @ 20%): 60,000
      // Tax: 72,500 + 4% cess (2,900) = 75,400.
      const res = calculateOldRegimeTax({
        grossIncome: 1000000,
        deduction80C: 150000,
      });
      expect(res.standardDeduction).toBe(50000);
      expect(res.itemizedDeductions).toBe(150000);
      expect(res.taxableIncome).toBe(800000);
      expect(res.taxBeforeRebate).toBe(72500);
      expect(res.cess).toBe(2900);
      expect(res.totalTax).toBe(75400);
    });

    it("correctly compares and recommends the optimal regime", () => {
      // Without massive deductions, New Regime is usually better.
      const comp = compareIncomeTax({ grossIncome: 1200000 });
      expect(comp.recommendedRegime).toBe("new");
      expect(comp.taxDifference).toBeGreaterThan(0);
    });
  });

  describe("Salary Take-Home Engine", () => {
    it("breaks down CTC into monthly in-hand and deductions accurately", () => {
      const ctc = 1200000;
      const res = calculateSalaryTakeHome({
        annualCtc: ctc,
        basicPercent: 50,
        hraPercent: 25,
        deductPf: true,
        includeEmployerPfInCtc: true,
      });

      expect(res.annualCtc).toBe(ctc);
      expect(res.basicSalary.annual).toBe(600000);
      expect(res.hra.annual).toBe(300000);
      expect(res.employeePf.annual).toBe(72000); // 12% of 6,00,000
      expect(res.employerPf.annual).toBe(72000);
      expect(res.monthlyGrossSalary).toBeGreaterThan(0);
      expect(res.monthlyTakeHome).toBeGreaterThan(0);
      expect(res.monthlyTakeHome * 12).toBe(res.annualTakeHome);
      expect(res.takeHomePercent).toBeGreaterThan(50);
      expect(res.takeHomePercent).toBeLessThan(100);
    });
  });

  describe("HRA Exemption Engine (Rule 2A)", () => {
    it("determines the exact limiting statutory limb for metro city", () => {
      const res = calculateHraExemption({
        basicSalary: 50000,
        hraReceived: 25000,
        rentPaid: 20000,
        isMetro: true,
        period: "monthly",
      });

      // Annual: Basic = 600,000; HRA = 300,000; Rent = 240,000
      // 1. HRA: 300,000
      // 2. Rent - 10% basic: 240,000 - 60,000 = 180,000 (limiting)
      // 3. 50% basic: 300,000
      // Exemption = 180,000/yr = 15,000/mo.
      // Taxable = 300,000 - 180,000 = 120,000/yr = 10,000/mo.
      expect(res.exemptHraAnnual).toBe(180000);
      expect(res.exemptHraMonthly).toBe(15000);
      expect(res.taxableHraAnnual).toBe(120000);
      expect(res.taxableHraMonthly).toBe(10000);
      expect(res.rentMinusTenPercentBasic.isLimitingFactor).toBe(true);
      expect(res.actualHra.isLimitingFactor).toBe(false);
    });

    it("gives 0 exemption if rent is less than 10% of basic salary", () => {
      const res = calculateHraExemption({
        basicSalary: 60000,
        hraReceived: 20000,
        rentPaid: 5000, // 5k < 6k (10% of 60k)
        isMetro: false,
        period: "monthly",
      });
      expect(res.exemptHraAnnual).toBe(0);
      expect(res.taxableHraAnnual).toBe(res.annualHraReceived);
    });
  });

  describe("Gratuity Engine (Payment of Gratuity Act 1972)", () => {
    it("applies statutory formula and rounds up when partial months > 6", () => {
      // 10 years 7 months -> rounded up to 11 years for covered employees
      // Formula: (15 * 80000 * 11) / 26 = 507,692
      const res = calculateGratuity({
        monthlyBasicSalary: 80000,
        tenureYears: 10,
        tenureMonths: 7,
        isCoveredUnderAct: true,
      });

      expect(res.effectiveTenureYears).toBe(11);
      expect(res.totalGratuityCalculated).toBe(Math.round((15 * 80000 * 11) / 26));
      expect(res.taxExemptGratuity).toBe(res.totalGratuityCalculated);
      expect(res.taxableGratuity).toBe(0);
      expect(res.isEligible).toBe(true);
    });

    it("caps tax exemption at ₹20 Lakhs statutory limit under Section 10(10)", () => {
      // High basic 2,00,000 and 30 years service:
      // (15 * 200000 * 30) / 26 = 34,61,538
      const res = calculateGratuity({
        monthlyBasicSalary: 200000,
        tenureYears: 30,
        tenureMonths: 0,
      });

      expect(res.totalGratuityCalculated).toBe(3461538);
      expect(res.taxExemptGratuity).toBe(2000000);
      expect(res.taxableGratuity).toBe(1461538);
    });

    it("marks service under 5 years as ineligible for statutory gratuity", () => {
      const res = calculateGratuity({
        monthlyBasicSalary: 50000,
        tenureYears: 3,
        tenureMonths: 2,
      });
      expect(res.isEligible).toBe(false);
    });
  });

  describe("EPF Engine (Employees' Provident Fund)", () => {
    it("accurately projects EPF corpus with monthly interest compounding", () => {
      const res = calculateEpf({
        currentMonthlyBasicSalary: 40000,
        currentAge: 25,
        retirementAge: 35, // 10 years
        annualSalaryIncrementPercent: 0,
        annualInterestRate: 8.25,
      });

      expect(res.tenureYears).toBe(10);
      expect(res.schedule.length).toBe(10);
      expect(res.totalEmployeeContribution).toBeGreaterThan(0);
      expect(res.totalEmployerContribution).toBeGreaterThan(0);
      expect(res.totalInterestEarned).toBeGreaterThan(0);
      expect(res.totalMaturityCorpus).toBe(
        res.totalEmployeeContribution + res.totalEmployerContribution + res.totalInterestEarned,
      );
    });
  });
});
