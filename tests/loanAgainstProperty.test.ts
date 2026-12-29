import { describe, expect, it } from "vitest";
import { estimateLapLoan } from "../src/calc/loanAgainstProperty.js";

describe("LAP loan-to-value helper", () => {
  it("applies the LTV to the property value", () => {
    const r = estimateLapLoan({ propertyValue: 10000000, ltvPercent: 60 });
    expect(r.maxLoan).toBe(6000000);
    expect(r.margin).toBe(4000000);
    expect(r.maxLoan + r.margin).toBe(r.propertyValue);
  });

  it("clamps LTV and guards bad values", () => {
    expect(estimateLapLoan({ propertyValue: 5000000, ltvPercent: 150 }).maxLoan).toBe(5000000);
    expect(estimateLapLoan({ propertyValue: -1, ltvPercent: 60 }).maxLoan).toBe(0);
    expect(estimateLapLoan({ propertyValue: NaN, ltvPercent: NaN }).maxLoan).toBe(0);
    expect(estimateLapLoan({ propertyValue: 1e12, ltvPercent: 0 }).maxLoan).toBe(0);
  });
});
