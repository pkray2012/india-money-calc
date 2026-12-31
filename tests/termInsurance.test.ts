import { describe, expect, it } from "vitest";
import { calculateTermInsurance } from "../src/calc/termInsurance.js";

const base = {
  gender: "male" as const,
  isSmoker: false,
};

describe("term insurance calculator", () => {
  // Worked example: ₹10 lakh income × the age-40 15x tier = ₹1.5 crore cover.
  it("uses the 36–45 age multiplier tier", () => {
    const result = calculateTermInsurance({ ...base, age: 40, annualIncome: 1_000_000 });

    expect(result.recommendedIncomeMultiplier).toBe(15);
    expect(result.recommendedSumAssured).toBe(15_000_000);
  });

  // Worked example: income is raised to ₹3 lakh, then ₹3 lakh × 10 = ₹30 lakh.
  it("applies the minimum annual income before calculating cover", () => {
    const result = calculateTermInsurance({ ...base, age: 50, annualIncome: 200_000 });

    expect(result.annualIncome).toBe(300_000);
    expect(result.recommendedIncomeMultiplier).toBe(10);
    expect(result.recommendedSumAssured).toBe(3_000_000);
  });

  // Worked example: ₹3 lakh × 5 = ₹15 lakh, raised to the ₹25 lakh minimum cover.
  it("applies the minimum recommended cover", () => {
    const result = calculateTermInsurance({ ...base, age: 60, annualIncome: 300_000 });

    expect(result.recommendedIncomeMultiplier).toBe(5);
    expect(result.recommendedSumAssured).toBe(2_500_000);
  });

  // Worked example: ₹12,34,567 × 20 = ₹2,46,91,340, rounded to ₹2,45,00,000.
  it("rounds recommended cover to the nearest ₹5 lakh", () => {
    const result = calculateTermInsurance({ ...base, age: 30, annualIncome: 1_234_567 });

    expect(result.recommendedSumAssured).toBe(24_500_000);
  });

  it("raises a custom sum assured below the ₹10 lakh minimum", () => {
    const result = calculateTermInsurance({
      ...base,
      age: 30,
      annualIncome: 1_000_000,
      customSumAssured: 500_000,
    });

    expect(result.selectedSumAssured).toBe(1_000_000);
  });

  it("clamps age and coverage end limits", () => {
    const result = calculateTermInsurance({
      ...base,
      age: 70,
      annualIncome: 1_000_000,
      coverageUptoAge: 100,
    });

    expect(result.age).toBe(65);
    expect(result.coverageUptoAge).toBe(85);
  });

  it("keeps every age-tier boundary inclusive", () => {
    const rows = [
      [35, 20],
      [36, 15],
      [45, 15],
      [46, 10],
      [55, 10],
      [56, 5],
    ] as const;

    for (const [age, multiplier] of rows) {
      expect(calculateTermInsurance({ ...base, age, annualIncome: 1_000_000 }).recommendedIncomeMultiplier).toBe(
        multiplier,
      );
    }
  });

  it("treats non-finite inputs as missing values", () => {
    const result = calculateTermInsurance({
      ...base,
      age: Number.NaN,
      annualIncome: Number.POSITIVE_INFINITY,
      coverageUptoAge: Number.NaN,
      existingLoansLiabilities: Number.POSITIVE_INFINITY,
      existingLifeCover: Number.NaN,
      customSumAssured: Number.POSITIVE_INFINITY,
    });

    expect(result.age).toBe(18);
    expect(result.annualIncome).toBe(300_000);
    expect(result.coverageUptoAge).toBe(65);
    expect(result.existingLoans).toBe(0);
    expect(result.existingLifeCover).toBe(0);
    expect(result.recommendedSumAssured).toBe(6_000_000);
    expect(result.selectedSumAssured).toBe(6_000_000);
    for (const value of Object.values(result)) {
      if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
    }
    expect(result.recommendationNotes.join(" ")).not.toContain("NaN");
  });
});
