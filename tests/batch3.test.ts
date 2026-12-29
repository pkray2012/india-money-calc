import { describe, expect, it } from "vitest";
import { calculateNsc } from "../src/calc/nsc.js";
import { calculateKvp } from "../src/calc/kvp.js";
import { comparePostOfficeSchemes } from "../src/calc/postOfficeComparison.js";

describe("Batch 3: Government Savings Expansion Engines", () => {
  describe("National Savings Certificate (NSC)", () => {
    it("matches the official Indian Post Office compounding formula on ₹1,00,000 deposit", () => {
      const res = calculateNsc({ deposit: 100000, annualRate: 7.7 });
      expect(res.deposit).toBe(100000);
      expect(res.annualRate).toBe(7.7);
      expect(res.tenureYears).toBe(5);
      expect(res.yearlySchedule.length).toBe(5);

      // Year 1: 7,700 interest -> closing 107,700
      expect(res.yearlySchedule[0].interestAccrued).toBe(7700);
      expect(res.yearlySchedule[0].closingBalance).toBe(107700);
      expect(res.yearlySchedule[0].isDeemedReinvested80C).toBe(true);

      // Maturity value at 7.7% is ₹1,44,903
      expect(res.maturityValue).toBe(144903);
      expect(res.totalInterest).toBe(44903);

      // Reinvested interest for Years 1-4 qualifies for 80C
      expect(res.reinvestedInterest80C).toBe(
        res.yearlySchedule[0].interestAccrued +
          res.yearlySchedule[1].interestAccrued +
          res.yearlySchedule[2].interestAccrued +
          res.yearlySchedule[3].interestAccrued,
      );

      // Year 5 interest is taxable
      expect(res.finalYearTaxableInterest).toBe(res.yearlySchedule[4].interestAccrued);
      expect(res.reinvestedInterest80C + res.finalYearTaxableInterest).toBe(res.totalInterest);
    });
  });

  describe("Kisan Vikas Patra (KVP)", () => {
    it("guarantees exact 2x doubling of invested capital in 115 months", () => {
      const deposit = 50000;
      const res = calculateKvp({ deposit, annualRate: 7.5 });
      expect(res.deposit).toBe(deposit);
      expect(res.maturityValue).toBe(100000); // 2x
      expect(res.totalInterest).toBe(50000);
      expect(res.doublingMonths).toBe(115);
      expect(res.lockInMonths).toBe(30);

      // Premature redemption schedule
      expect(res.prematureSchedule.length).toBe(15);
      // At 30 months (2.5 yrs): ₹1,154 per ₹1,000 -> ₹57,700
      expect(res.prematureSchedule[0].monthsCompleted).toBe(30);
      expect(res.prematureSchedule[0].totalRedemptionValue).toBe(57700);
      // At 115 months: ₹2,000 per ₹1,000 -> ₹1,00,000
      expect(res.prematureSchedule.at(-1)?.totalRedemptionValue).toBe(100000);
    });
  });

  describe("Post Office Schemes Comparison", () => {
    it("evaluates all core government small savings schemes with statutory caps", () => {
      const res = comparePostOfficeSchemes(500000);
      expect(res.schemes.length).toBeGreaterThanOrEqual(7);

      // Highest rate scheme must be SSY or SCSS at 8.2%
      expect(res.highestRateScheme.rate).toBe(8.2);

      // POMIS should pay monthly income
      const pomis = res.schemes.find((s) => s.id === "pomis");
      expect(pomis).toBeDefined();
      expect(pomis?.payoutFrequency).toBe("monthly");
      expect(pomis?.periodicPayout).toBeGreaterThan(0);

      // PPF should be capped at ₹1,50,000
      const ppf = res.schemes.find((s) => s.id === "ppf");
      expect(ppf?.depositCapped).toBe(true);
      expect(ppf?.effectiveDeposit).toBe(150000);

      // NSC should have no upper limit
      const nsc = res.schemes.find((s) => s.id === "nsc");
      expect(nsc?.effectiveDeposit).toBe(500000);
      expect(nsc?.depositCapped).toBe(false);
    });
  });
});
