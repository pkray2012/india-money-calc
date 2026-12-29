import { describe, expect, it } from "vitest";
import { calculateRentVsBuy } from "../src/calc/rentVsBuy.js";

describe("Batch 4: Rent vs Buy Decision Engine", () => {
  it("accurately simulates 20-year wealth progression for buying vs renting in India", () => {
    const res = calculateRentVsBuy({
      propertyPrice: 8000000,
      downPaymentPercent: 20,
      registrationPercent: 6,
      homeLoanRate: 8.5,
      loanTenureYears: 20,
      propertyAppreciationRate: 5,
      annualMaintenancePercent: 1,
      initialMonthlyRent: 25000,
      annualRentEscalationPercent: 7,
      investmentReturnRate: 12,
      comparisonHorizonYears: 20,
    });

    expect(res.propertyPrice).toBe(8000000);
    expect(res.downPayment).toBe(1600000);
    expect(res.registrationCost).toBe(480000);
    expect(res.totalUpfrontBuyCost).toBe(2080000);
    expect(res.loanAmount).toBe(6400000);
    expect(res.monthlyEmi).toBeGreaterThan(50000);
    expect(res.schedule.length).toBe(20);

    // After 20 years, loan outstanding should be 0
    const finalYear = res.schedule[19];
    expect(finalYear.loanOutstanding).toBe(0);
    expect(finalYear.buyNetWorth).toBe(finalYear.propertyValue);

    // Final property value check: 80L * 1.05^20 ≈ 2,12,26,380
    expect(finalYear.propertyValue).toBe(Math.round(8000000 * 1.05 ** 20));

    // Both net worth values must be positive and non-zero
    expect(res.finalBuyNetWorth).toBeGreaterThan(0);
    expect(res.finalRentNetWorth).toBeGreaterThan(0);
    expect(res.betterOption).toMatch(/^(buy|rent)$/);
    expect(res.netWorthDifference).toBe(Math.abs(res.finalBuyNetWorth - res.finalRentNetWorth));
  });

  it("favors buying when property appreciation is high and rent escalation is aggressive", () => {
    const res = calculateRentVsBuy({
      propertyPrice: 5000000,
      downPaymentPercent: 20,
      homeLoanRate: 7.5,
      propertyAppreciationRate: 9, // high appreciation
      initialMonthlyRent: 30000,
      annualRentEscalationPercent: 10, // high rent escalation
      investmentReturnRate: 8,
      comparisonHorizonYears: 15,
    });

    expect(res.betterOption).toBe("buy");
    expect(res.finalBuyNetWorth).toBeGreaterThan(res.finalRentNetWorth);
  });
});
