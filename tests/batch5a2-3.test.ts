import { describe, it, expect } from "vitest";
import { calculateNps } from "../src/calc/nps.js";
import { calculateNpsAnnuity } from "../src/calc/npsAnnuity.js";
import { calculateNpsVsMutualFund } from "../src/calc/npsVsMutualFund.js";
import { calculateRetirement } from "../src/calc/retirement.js";
import { calculatePension } from "../src/calc/pension.js";
import { calculateEpfVsNps } from "../src/calc/epfVsNps.js";
import { calculateTermInsurance } from "../src/calc/termInsurance.js";
import { calculateLifeInsuranceComparison } from "../src/calc/lifeInsurance.js";
import { calculateHealthInsurance } from "../src/calc/healthInsurance.js";
import { calculateHlv } from "../src/calc/hlv.js";
import { calculateInsuranceNeeds } from "../src/calc/insuranceNeeds.js";

describe("Batch 5A-2: Retirement & Pension Engines", () => {
  describe("NPS Engine (PFRDA Rules)", () => {
    it("calculates NPS accumulation and 60% tax-free lumpsum + 40% annuity", () => {
      const result = calculateNps({
        currentAge: 30,
        retirementAge: 60,
        monthlyContribution: 10000,
        expectedReturnRate: 10,
        annuityPercent: 40,
        expectedAnnuityRate: 6.25,
      });

      expect(result.tenureYears).toBe(30);
      expect(result.totalInvested).toBe(3600000);
      expect(result.totalCorpusAtRetirement).toBeGreaterThan(15000000);
      expect(result.annuityPercent).toBe(40);
      expect(result.lumpsumPercent).toBe(60);
      expect(result.isFullWithdrawalAllowed).toBe(false);
      expect(result.isLumpsumTaxFree).toBe(true);
      expect(result.expectedMonthlyPension).toBeGreaterThan(30000);
      expect(result.annualTaxSaving80CCD1B).toBe(15600); // 50k @ 31.2%
    });

    it("permits 100% lumpsum withdrawal if accumulated corpus <= ₹5 Lakhs", () => {
      const result = calculateNps({
        currentAge: 58,
        retirementAge: 60,
        monthlyContribution: 5000,
        expectedReturnRate: 8,
      });

      expect(result.totalCorpusAtRetirement).toBeLessThanOrEqual(500000);
      expect(result.isFullWithdrawalAllowed).toBe(true);
      expect(result.annuityPercent).toBe(0);
      expect(result.lumpsumPercent).toBe(100);
      expect(result.annuityCorpus).toBe(0);
    });
  });

  describe("NPS Annuity Engine", () => {
    it("computes pension across all 3 PFRDA standard ASP options", () => {
      const result = calculateNpsAnnuity({
        annuityCorpus: 5000000,
        payoutFrequency: "monthly",
        taxSlabRatePercent: 20,
      });

      expect(result.annuityCorpus).toBe(5000000);
      expect(result.optionsComparison.length).toBe(3);
      expect(result.grossPensionPerPeriod).toBeGreaterThan(20000);
      expect(result.netPensionPerPeriod).toBeLessThan(result.grossPensionPerPeriod);
    });
  });

  describe("NPS vs Mutual Fund SIP", () => {
    it("compares accumulation, upfront tax benefits, and exit taxation", () => {
      const result = calculateNpsVsMutualFund({
        monthlyInvestment: 10000,
        tenureYears: 20,
        npsExpectedReturn: 10,
        mfExpectedReturn: 12,
        investorTaxSlabPercent: 30,
      });

      expect(result.tenureYears).toBe(20);
      expect(result.nps.taxSavedDuringAccumulation).toBeGreaterThan(0);
      expect(result.mutualFund.liquidCorpusInHand).toBeGreaterThan(0);
      expect(["nps", "mutual_fund"]).toContain(result.netFinancialWinner);
    });
  });

  describe("Retirement Planning Engine", () => {
    it("calculates inflated living expense and required retirement corpus", () => {
      const result = calculateRetirement({
        currentAge: 30,
        retirementAge: 60,
        lifeExpectancy: 85,
        currentMonthlyExpenses: 50000,
        expectedInflationRate: 6,
        preRetirementReturnRate: 11,
        postRetirementReturnRate: 7.5,
        existingSavings: 500000,
      });

      expect(result.yearsToRetirement).toBe(30);
      expect(result.retirementDurationYears).toBe(25);
      expect(result.monthlyExpenseAtRetirement).toBeGreaterThan(250000);
      expect(result.targetRetirementCorpus).toBeGreaterThan(30000000);
      expect(result.requiredMonthlySavingsToday).toBeGreaterThan(5000);
      expect(result.milestones.length).toBeGreaterThan(5);
    });
  });

  describe("Pension Planner Multi-Asset Engine", () => {
    it("allocates across SCSS, POMIS, Annuity, and SWP with sovereign rate caps", () => {
      const result = calculatePension({
        totalCorpus: 10000000, // ₹1 Crore
      });

      expect(result.totalCorpus).toBe(10000000);
      expect(result.streams.length).toBe(4);
      expect(result.totalMonthlyPension).toBeGreaterThan(50000);
      expect(result.weightedYieldPercent).toBeGreaterThan(6.0);
    });
  });

  describe("EPF vs NPS Engine", () => {
    it("compares EPF statutory guarantee with NPS equity compounding", () => {
      const result = calculateEpfVsNps({
        monthlyContribution: 15000,
        investmentTenureYears: 25,
      });

      expect(result.epf.totalMaturityCorpus).toBeGreaterThan(10000000);
      expect(result.nps.totalMaturityCorpus).toBeGreaterThan(result.epf.totalMaturityCorpus);
      expect(result.epf.lumpsumWithdrawalAmount).toBe(result.epf.totalMaturityCorpus);
      expect(result.nps.mandatoryAnnuityAmount).toBeGreaterThan(0);
    });
  });
});

describe("Batch 5A-3: Insurance Engines", () => {
  describe("Term Insurance Engine", () => {
    it("computes recommended cover based on age multiplier and debts", () => {
      const result = calculateTermInsurance({
        age: 30,
        gender: "male",
        isSmoker: false,
        annualIncome: 1200000,
        existingLoansLiabilities: 3000000,
        existingLifeCover: 1000000,
      });

      // Age 30 multiplier = 20x. Base = 2.4 Cr. + 30L debt - 10L existing = 2.6 Cr
      expect(result.recommendedIncomeMultiplier).toBe(20);
      expect(result.recommendedSumAssured).toBe(26000000);
      expect(result).not.toHaveProperty("estimatedAnnualPremium");
    });
  });

  describe("Life Insurance BTID (Term + SIP vs Endowment)", () => {
    it("proves mathematical superiority of Term + SIP over traditional endowment", () => {
      const result = calculateLifeInsuranceComparison({
        age: 30,
        annualBudgetOrPremium: 100000,
        tenureYears: 25,
      });

      expect(result.termPlusSip.lifeCoverAmount).toBeGreaterThan(result.endowmentPlan.lifeCoverAmount);
      expect(result.termPlusSip.maturityCorpusAtEnd).toBeGreaterThan(result.endowmentPlan.maturityCorpusAtEnd);
      expect(result.maturityWealthDifference).toBeGreaterThan(3000000);
    });
  });

  describe("Health Insurance Engine", () => {
    it("recommends base floater + super top-up and calculates Section 80D savings", () => {
      const result = calculateHealthInsurance({
        eldestMemberAge: 32,
        hasSpouse: true,
        childrenCount: 1,
        dependentParentsCount: 2,
        parentsAge: 62,
        cityTier: "tier1",
        quotedPremium: 30000,
        quotedParentsPremium: 60000,
      });

      expect(result.recommendedBaseFloaterCover).toBe(1000000);
      expect(result.recommendedSuperTopUpCover).toBe(2500000);
      expect(result.plans.length).toBe(3); // Base + Super Top-up + Parents standalone
      // ₹25,000 for the family (below 60) + ₹50,000 for senior parents
      expect(result.total80dDeductionEligible).toBe(75000);
      expect(result.annualTaxSavings).toBeGreaterThan(0);
    });
  });

  describe("Human Life Value (HLV) Engine", () => {
    it("computes present value of future economic earnings", () => {
      const result = calculateHlv({
        currentAge: 32,
        retirementAge: 60,
        annualIncome: 1500000,
        outstandingLiabilities: 2500000,
        existingInvestmentsAndLifeCover: 1000000,
      });

      expect(result.earningYearsRemaining).toBe(28);
      expect(result.presentValueOfFutureEarnings).toBeGreaterThan(15000000);
      expect(result.recommendedLifeCover).toBeGreaterThan(15000000);
      expect(result.yearlyProjections.length).toBeGreaterThan(5);
    });
  });

  describe("Insurance Needs Analysis Engine", () => {
    it("computes living expenses corpus, debts, goals, and net gap", () => {
      const result = calculateInsuranceNeeds({
        monthlyLivingExpenses: 60000,
        yearsOfSupportNeeded: 20,
        homeLoanOutstanding: 4000000,
        childrenEducationGoal: 2000000,
        existingLiquidAssets: 1500000,
        existingLifeCover: 2500000,
      });

      expect(result.livingExpensesCorpusNeeded).toBeGreaterThan(8000000);
      expect(result.grossFinancialProtectionNeeded).toBeGreaterThan(14000000);
      expect(result.netLifeInsuranceGap).toBeGreaterThan(0);
      expect(result.adequacyStatus).toBe("under_insured");
      expect(result.recommendedLifeCover).toBeGreaterThan(10000000);
    });
  });
});
