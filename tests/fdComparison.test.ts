import { describe, expect, it } from "vitest";
import { compareBankFds } from "../src/calc/fdComparison.js";
import type { FdTenureRecord } from "../src/types/rate-records.js";

// Mocked rates, so the tests do not change when banks do.
const rec = (slug: string, rates: [number, number, number | null][]): FdTenureRecord => ({
  slug,
  name: `${slug} Bank`,
  shortName: slug,
  type: "private",
  rates: rates.map(([tenureYears, general, senior]) => ({ tenureYears, general, senior, bucket: "" })),
  taxSaver5y: null,
  specials: [],
  sourceUrl: "https://example.bank.in",
  effectiveFrom: null,
  lastVerified: "2026-10-21",
});
const RECORDS = [
  rec("sbi", [[1, 6.25, 6.75], [3, 6.3, 6.8], [5, 6.05, 7.05]]),
  rec("x", [[1, 7.0, 7.5], [3, 7.1, 7.6], [5, 6.5, null]]),
  rec("y", [[1, 6.6, 7.1], [3, 6.9, 7.4], [5, 6.75, 7.25]]),
];

describe("Fixed Deposit Comparison Engine", () => {
  it("compares major banks for 3-year tenure correctly", () => {
    // ₹5,00,000 for 3 years
    const res = compareBankFds({
      deposit: 500000,
      tenureYears: 3,
      isSeniorCitizen: false,
      records: RECORDS,
    });

    expect(res.principal).toBe(500000);
    expect(res.tenureYears).toBe(3);
    expect(res.comparisons.length).toBe(RECORDS.length);
    expect(res.bestBank).toBeDefined();
    expect(res.lowestBank).toBeDefined();

    // Verify descending order
    for (let i = 0; i < res.comparisons.length - 1; i++) {
      expect(res.comparisons[i].maturityValue).toBeGreaterThanOrEqual(
        res.comparisons[i + 1].maturityValue,
      );
    }

    // Verify quarterly compounding calculation on best bank
    const best = res.bestBank!;
    const expected = Math.round(500000 * Math.pow(1 + best.applicableRate / 400, 12) * 100) / 100;
    expect(best.maturityValue).toBeCloseTo(expected, 1);
    expect(best.totalInterest).toBeCloseTo(best.maturityValue - 500000, 1);
  });

  it("applies senior citizen preferential rates accurately", () => {
    const regular = compareBankFds({ deposit: 1000000, tenureYears: 5, isSeniorCitizen: false, records: RECORDS });
    const senior = compareBankFds({ deposit: 1000000, tenureYears: 5, isSeniorCitizen: true, records: RECORDS });

    // Senior citizen maturity must be strictly greater than or equal to regular
    expect(senior.bestBank!.maturityValue).toBeGreaterThan(regular.bestBank!.maturityValue);

    // A bank with no printed senior rate is left out of the senior view
    expect(senior.comparisons.find((c) => c.bankId === "x")).toBeUndefined();

    // Verify senior rate application on SBI (mocked: regular 6.05% vs senior 7.05% at 5 yrs)
    const sbiReg = regular.comparisons.find((c) => c.bankId === "sbi")!;
    const sbiSen = senior.comparisons.find((c) => c.bankId === "sbi")!;
    expect(sbiReg.applicableRate).toBe(6.05);
    expect(sbiSen.applicableRate).toBe(7.05);
    expect(sbiSen.totalInterest).toBeGreaterThan(sbiReg.totalInterest);
  });

  it("calculates accurate interest spreads between highest and lowest rates", () => {
    const res = compareBankFds({ deposit: 500000, tenureYears: 1, records: RECORDS });
    expect(res.maxInterestDifference).toBe(
      Math.round((res.bestBank!.totalInterest - res.lowestBank!.totalInterest) * 100) / 100,
    );
    expect(res.maxInterestDifference).toBeGreaterThanOrEqual(0);
  });

  it("handles edge cases: zero deposit, invalid tenure", () => {
    const zero = compareBankFds({ deposit: 0, tenureYears: 3, records: RECORDS });
    expect(zero.principal).toBe(0);
    expect(zero.comparisons.length).toBe(0);
    expect(zero.bestBank).toBeNull();

    // Invalid tenure defaults safely to 3 years
    const invalidTenure = compareBankFds({ deposit: 100000, tenureYears: 99, records: RECORDS });
    expect(invalidTenure.tenureYears).toBe(3);
  });
});
