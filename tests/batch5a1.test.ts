import { describe, it, expect } from "vitest";
import { calculateCapitalGains } from "../src/calc/capitalGains.js";
import { calculateTds } from "../src/calc/tds.js";
import { calculateSalaryTds } from "../src/calc/salaryTds.js";
import { calculateAdvanceTax } from "../src/calc/advanceTax.js";
import { calculatePresumptiveTax } from "../src/calc/presumptiveTax.js";

describe("Batch 5A-1: Tax & High-Intent Finance Engines", () => {
  describe("Capital Gains Engine (Finance (No. 2) Act 2024)", () => {
    it("calculates Equity LTCG correctly with ₹1,25,000 statutory exemption and 12.5% rate", () => {
      // Purchase ₹5,00,000, Sale ₹8,00,000 held for 24 months (LTCG)
      // Gain = ₹3,00,000. Exemption = ₹1,25,000. Taxable gain = ₹1,75,000.
      // Tax at 12.5% = ₹21,875. 4% cess = ₹875. Total = ₹22,750.
      const result = calculateCapitalGains({
        assetType: "equity",
        purchasePrice: 500000,
        salePrice: 800000,
        holdingPeriodMonths: 24,
      });

      expect(result.gainType).toBe("LTCG");
      expect(result.grossGain).toBe(300000);
      expect(result.exemptionDeducted).toBe(125000);
      expect(result.taxableGain).toBe(175000);
      expect(result.statutoryRatePercent).toBe(12.5);
      expect(result.taxBeforeCess).toBe(21875);
      expect(result.cess).toBe(875);
      expect(result.totalTax).toBe(22750);
    });

    it("calculates Equity STCG at flat 20% under Section 111A", () => {
      // Purchase ₹2,00,000, Sale ₹3,00,000 held for 6 months (STCG)
      // Gain = ₹1,00,000. Tax at 20% = ₹20,000. 4% cess = ₹800. Total = ₹20,800.
      const result = calculateCapitalGains({
        assetType: "equity",
        purchasePrice: 200000,
        salePrice: 300000,
        holdingPeriodMonths: 6,
      });

      expect(result.gainType).toBe("STCG");
      expect(result.grossGain).toBe(100000);
      expect(result.statutoryRatePercent).toBe(20);
      expect(result.taxBeforeCess).toBe(20000);
      expect(result.cess).toBe(800);
      expect(result.totalTax).toBe(20800);
    });

    it("calculates Real Estate LTCG at 12.5% without indexation", () => {
      // Purchase ₹40,00,000, Sale ₹60,00,000 held for 36 months (LTCG)
      // Transfer expense ₹50,000. Net gain = ₹19,50,000.
      // Tax at 12.5% = ₹2,43,750. Cess = ₹9,750. Total = ₹2,53,500.
      const result = calculateCapitalGains({
        assetType: "realEstate",
        purchasePrice: 4000000,
        salePrice: 6000000,
        holdingPeriodMonths: 36,
        transferExpenses: 50000,
      });

      expect(result.gainType).toBe("LTCG");
      expect(result.netGain).toBe(1950000);
      expect(result.statutoryRatePercent).toBe(12.5);
      expect(result.taxBeforeCess).toBe(243750);
      expect(result.cess).toBe(9750);
      expect(result.totalTax).toBe(253500);
    });

    it("handles zero gains or capital loss gracefully", () => {
      const result = calculateCapitalGains({
        assetType: "equity",
        purchasePrice: 500000,
        salePrice: 400000,
        holdingPeriodMonths: 18,
      });

      expect(result.grossGain).toBe(-100000);
      expect(result.netGain).toBe(0);
      expect(result.taxableGain).toBe(0);
      expect(result.totalTax).toBe(0);
    });
  });

  describe("TDS Engine (Sections 194A, 194C, 194J, 194I, 194H)", () => {
    it("deducts 10% TDS under Section 194J for professional fees when > ₹50,000", () => {
      const result = calculateTds({
        section: "194J_PROFESSIONAL",
        paymentAmount: 60000,
        hasPan: true,
      });

      expect(result.isThresholdExceeded).toBe(true);
      expect(result.tdsRate).toBe(10);
      expect(result.tdsAmount).toBe(6000);
      expect(result.netPayableAmount).toBe(54000);
      expect(result.isNoPanPenaltyApplied).toBe(false);
    });

    it("exempts TDS under Section 194J when payment is within ₹50,000 threshold", () => {
      const result = calculateTds({
        section: "194J_PROFESSIONAL",
        paymentAmount: 25000,
        hasPan: true,
      });

      expect(result.isThresholdExceeded).toBe(false);
      expect(result.tdsRate).toBe(0);
      expect(result.tdsAmount).toBe(0);
      expect(result.netPayableAmount).toBe(25000);
    });

    it("applies Section 206AA penalty rate (20%) when PAN is not provided", () => {
      const result = calculateTds({
        section: "194C_INDIVIDUAL",
        paymentAmount: 80000,
        hasPan: false,
      });

      expect(result.tdsRate).toBe(20);
      expect(result.tdsAmount).toBe(16000);
      expect(result.netPayableAmount).toBe(64000);
      expect(result.isNoPanPenaltyApplied).toBe(true);
    });

    it("applies Section 194H revised 2% rate for brokerage", () => {
      const result = calculateTds({
        section: "194H",
        paymentAmount: 40000,
        hasPan: true,
      });

      expect(result.tdsRate).toBe(2);
      expect(result.tdsAmount).toBe(800);
      expect(result.netPayableAmount).toBe(39200);
    });

    it("respects senior citizen ₹1,00,000 threshold under Section 194A", () => {
      const regular = calculateTds({
        section: "194A",
        paymentAmount: 75000,
        isSeniorCitizen: false,
      });
      expect(regular.isThresholdExceeded).toBe(true);
      expect(regular.tdsAmount).toBe(7500);

      const senior = calculateTds({
        section: "194A",
        paymentAmount: 75000,
        isSeniorCitizen: true,
      });
      expect(senior.isThresholdExceeded).toBe(false);
      expect(senior.tdsAmount).toBe(0);
    });
  });

  describe("TDS thresholds (Finance Act 2025)", () => {
    it("does not deduct at exactly the threshold, only above it", () => {
      expect(calculateTds({ section: "194A", paymentAmount: 50000 }).tdsAmount).toBe(0);
      expect(calculateTds({ section: "194A", paymentAmount: 50001 }).isThresholdExceeded).toBe(true);
    });

    it("tests 194-I rent per month, not per year", () => {
      const month = calculateTds({ section: "194I_RENT_BUILDING", paymentAmount: 45000, totalAnnualPayment: 540000 });
      expect(month.isThresholdExceeded).toBe(false);
      const high = calculateTds({ section: "194I_RENT_BUILDING", paymentAmount: 60000 });
      expect(high.tdsAmount).toBe(6000);
    });

    it("uses ₹20,000 for 194H commission", () => {
      expect(calculateTds({ section: "194H", paymentAmount: 18000 }).tdsAmount).toBe(0);
    });
  });

  describe("Salary TDS Engine (Section 192)", () => {
    it("computes monthly salary TDS under New Regime with ₹75k standard deduction", () => {
      // Annual gross = ₹12,00,000.
      // Standard deduction = ₹75,000. Taxable = ₹11,25,000.
      // 0-3L: 0
      // 3-7L (4L @ 5%): ₹20,000
      // 7-10L (3L @ 10%): ₹30,000
      // 10-11.25L (1.25L @ 15%): ₹18,750
      // Tax before cess = ₹68,750. Cess (4%) = ₹2,750. Total tax = ₹71,500.
      // Under Budget 2025 (AY 2026-27):
      // Gross 12L - 75k std deduction = 11.25L taxable <= 12L threshold.
      // Full Section 87A rebate applies -> Net Tax = ₹0, Monthly TDS = ₹0.
      const result = calculateSalaryTds({
        annualGrossSalary: 1200000,
        regime: "new",
        monthsRemaining: 12,
      });

      expect(result.annualGrossSalary).toBe(1200000);
      expect(result.activeRegimeBreakdown.standardDeduction).toBe(75000);
      expect(result.activeRegimeBreakdown.taxableIncome).toBe(1125000);
      expect(result.activeRegimeBreakdown.totalTax).toBe(0);
      expect(result.monthlyTdsDeduction).toBe(0);
      expect(result.monthlyNetTakeHome).toBe(100000);
    });

    it("evaluates Old Regime deductions and recommends optimal regime", () => {
      // With ₹15L gross and heavy deductions (1.5L 80C, 50k 80D, 2L 24b, 1.8L HRA)
      const result = calculateSalaryTds({
        annualGrossSalary: 1500000,
        regime: "auto",
        deduction80C: 150000,
        deduction80D: 50000,
        homeLoanInterest24b: 200000,
        hraExemption: 180000,
      });

      expect(["new", "old"]).toContain(result.recommendedRegime);
      expect(result.taxSavingsWithOptimalRegime).toBeGreaterThanOrEqual(0);
    });
  });

  describe("Advance Tax Engine (Sections 208, 209, 211, 234C, 234B)", () => {
    it("exempts senior citizens without business income under Section 207(2)", () => {
      const result = calculateAdvanceTax({
        estimatedGrossTaxLiability: 50000,
        tdsTcsCredit: 5000,
        isSeniorCitizenWithoutBusiness: true,
      });

      expect(result.isAdvanceTaxApplicable).toBe(false);
      expect(result.isExemptSeniorCitizen).toBe(true);
      expect(result.totalAdvanceTaxDue).toBe(0);
    });

    it("exempts taxpayers with net liability under ₹10,000 threshold", () => {
      const result = calculateAdvanceTax({
        estimatedGrossTaxLiability: 25000,
        tdsTcsCredit: 18000,
      });

      expect(result.isAdvanceTaxApplicable).toBe(false);
      expect(result.netTaxLiability).toBe(7000);
    });

    it("calculates 4 statutory installments accurately and computes 234C interest on shortfall", () => {
      // Net tax = ₹1,00,000.
      // Inst 1 (15%): ₹15,000. Target safe: ₹12,000. Paid: ₹5,000. Shortfall: ₹10,000. 234C (1% * 3m): ₹300.
      // Inst 2 (45%): ₹45,000. Target safe: ₹36,000. Paid: ₹10,000 (total ₹15k). Shortfall: ₹30,000. 234C (1% * 3m): ₹900.
      const result = calculateAdvanceTax({
        estimatedGrossTaxLiability: 120000,
        tdsTcsCredit: 20000, // Net tax = 100,000
        paidInstallment1: 5000,
        paidInstallment2: 10000,
        paidInstallment3: 60000,
        paidInstallment4: 25000, // Total paid = 100,000
      });

      expect(result.isAdvanceTaxApplicable).toBe(true);
      expect(result.netTaxLiability).toBe(100000);
      expect(result.installments.length).toBe(4);
      expect(result.installments[0].cumulativeTargetAmount).toBe(15000);
      expect(result.installments[1].cumulativeTargetAmount).toBe(45000);
      expect(result.installments[2].cumulativeTargetAmount).toBe(75000);
      expect(result.installments[3].cumulativeTargetAmount).toBe(100000);
      expect(result.totalInterest234C).toBeGreaterThan(0);
      expect(result.isInterest234BApplicable).toBe(false); // 100% paid
    });

    it("handles Presumptive 44AD/44ADA single installment by 15th March", () => {
      const result = calculateAdvanceTax({
        estimatedGrossTaxLiability: 50000,
        tdsTcsCredit: 0,
        isPresumptiveScheme: true,
        paidInstallment4: 50000,
      });

      expect(result.isPresumptiveScheme).toBe(true);
      expect(result.installments.length).toBe(1);
      expect(result.installments[0].dueDate).toBe("15th March");
      expect(result.installments[0].installmentDueAmount).toBe(50000);
      expect(result.totalInterest234C).toBe(0);
    });
  });

  describe("Presumptive Taxation Engine (Section 44AD & 44ADA)", () => {
    it("calculates Section 44ADA professional deemed profit at 50%", () => {
      // Gross ₹30,00,000. Deemed profit = ₹15,00,000.
      const result = calculatePresumptiveTax({
        schemeType: "44ADA_PROFESSIONAL",
        grossReceipts: 3000000,
        digitalReceiptsPercentage: 100,
      });

      expect(result.isEligibleForPresumptive).toBe(true);
      expect(result.statutoryLimit).toBe(7500000); // 75L enhanced limit for 100% digital
      expect(result.presumptiveTaxableIncome).toBe(1500000);
      expect(result.deemedProfitRate).toBe(50);
      expect(result.presumptiveMinimumTax).toBeGreaterThan(0);
      expect(result.complianceBenefits.length).toBeGreaterThan(0);
    });

    it("calculates Section 44AD business deemed profit (6% digital / 8% cash)", () => {
      // ₹1 Crore turnover: 80% digital (₹80L @ 6% = 4.8L), 20% cash (₹20L @ 8% = 1.6L). Total = 6.4L
      const result = calculatePresumptiveTax({
        schemeType: "44AD_BUSINESS",
        grossReceipts: 10000000,
        digitalReceiptsPercentage: 80,
      });

      expect(result.isEligibleForPresumptive).toBe(true);
      expect(result.presumptiveTaxableIncome).toBe(640000);
      expect(result.deemedProfitRate).toBe(6.4);
    });

    it("flags ineligibility when turnover exceeds statutory threshold", () => {
      const result = calculatePresumptiveTax({
        schemeType: "44ADA_PROFESSIONAL",
        grossReceipts: 8000000, // > 75L
        digitalReceiptsPercentage: 100,
      });

      expect(result.isEligibleForPresumptive).toBe(false);
      expect(result.ineligibilityReason).toBeDefined();
    });
  });
});
