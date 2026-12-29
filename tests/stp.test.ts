import { describe, expect, it } from "vitest";
import { calculateStp } from "../src/calc/stp.js";
import { calculateSip } from "../src/calc/investment.js";

describe("calculateStp", () => {
  it("hand-checks a 2-month STP at 0% source and 12% target", () => {
    // Month 1: move 50,000; target 50,000 x 1.01 = 50,500.
    // Month 2: move 50,000; target (50,500 + 50,000) x 1.01 = 1,01,505.
    const r = calculateStp({
      lumpsum: 100000,
      monthlyTransfer: 50000,
      transferMonths: 2,
      sourceReturn: 0,
      targetReturn: 12,
      years: 0,
    });
    expect(r.months).toBe(2);
    expect(r.finalTargetValue).toBe(101505);
    expect(r.finalSourceBalance).toBe(0);
    expect(r.totalValue).toBe(101505);
    expect(r.sourceExhausted).toBe(false);
  });

  it("the target fund is a SIP of the transfer while the source lasts", () => {
    const r = calculateStp({
      lumpsum: 1200000,
      monthlyTransfer: 100000,
      transferMonths: 12,
      sourceReturn: 6.5,
      targetReturn: 12,
      years: 1,
    });
    const sip = calculateSip({ monthlyInvestment: 100000, expectedReturn: 12, years: 1 });
    expect(r.finalTargetValue).toBeCloseTo(sip.totalValue, 1);
    expect(r.totalTransferred).toBe(1200000);
    expect(r.transfersMade).toBe(12);
    // The source earned interest, so something is left over.
    expect(r.finalSourceBalance).toBeGreaterThan(0);
    expect(r.finalSourceBalance).toBeCloseTo(r.sourceEarnings, 1);
  });

  it("benchmarks match closed form", () => {
    const r = calculateStp({
      lumpsum: 1000000,
      monthlyTransfer: 100000,
      transferMonths: 10,
      sourceReturn: 6.5,
      targetReturn: 12,
      years: 5,
    });
    expect(r.sourceOnlyValue).toBeCloseTo(1000000 * Math.pow(1 + 0.065 / 12, 60), 0);
    expect(r.targetOnlyValue).toBeCloseTo(1000000 * Math.pow(1.01, 60), 0);
    expect(r.totalValue).toBeGreaterThan(r.sourceOnlyValue);
    expect(r.totalValue).toBeLessThan(r.targetOnlyValue);
    expect(r.advantageOverSource).toBeCloseTo(r.totalValue - r.sourceOnlyValue, 2);
  });

  it("stops at an empty source and flags it", () => {
    const r = calculateStp({
      lumpsum: 250000,
      monthlyTransfer: 100000,
      transferMonths: 6,
      sourceReturn: 0,
      targetReturn: 0,
      years: 1,
    });
    expect(r.totalTransferred).toBe(250000);
    expect(r.transfersMade).toBe(3);
    expect(r.sourceExhausted).toBe(true);
    expect(r.totalValue).toBe(250000);
  });

  it("money is conserved at 0% and rows are consistent", () => {
    const r = calculateStp({
      lumpsum: 600000,
      monthlyTransfer: 25000,
      transferMonths: 18,
      sourceReturn: 0,
      targetReturn: 0,
      years: 3,
    });
    expect(r.yearly).toHaveLength(3);
    for (const row of r.yearly) {
      expect(row.totalValue).toBeCloseTo(row.sourceBalance + row.targetValue, 2);
      expect(row.totalValue).toBe(600000);
    }
    expect(r.yearly[0].transferredToDate).toBe(300000);
    expect(r.yearly[1].transferredToDate).toBe(450000);
    const last = r.yearly[r.yearly.length - 1];
    expect(last.totalValue).toBe(r.totalValue);
    expect(last.sourceOnlyValue).toBe(r.sourceOnlyValue);
  });

  it("guards bad and huge input", () => {
    const bad = calculateStp({
      lumpsum: NaN,
      monthlyTransfer: -1,
      transferMonths: Infinity,
      sourceReturn: NaN,
      targetReturn: -3,
      years: NaN,
    });
    expect(Number.isFinite(bad.totalValue)).toBe(true);
    expect(bad.totalValue).toBe(0);
    const huge = calculateStp({
      lumpsum: 1e9,
      monthlyTransfer: 1e8,
      transferMonths: 120,
      sourceReturn: 8,
      targetReturn: 30,
      years: 30,
    });
    expect(Number.isFinite(huge.totalValue)).toBe(true);
    expect(huge.yearly).toHaveLength(30);
  });
});
