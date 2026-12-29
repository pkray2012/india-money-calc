import { describe, expect, it } from "vitest";
import { calculateSipVsLumpsum } from "../src/calc/sipVsLumpsum.js";
import { calculateSip } from "../src/calc/investment.js";

describe("calculateSipVsLumpsum", () => {
  it("hand-checks 1 year at 12% from a ₹1,20,000 total", () => {
    const r = calculateSipVsLumpsum({ mode: "total", amount: 120000, expectedReturn: 12, years: 1 });
    expect(r.monthlyInstalment).toBe(10000);
    // Lumpsum, compounded monthly like the SIP: 1,20,000 x 1.01^12 = 1,35,219.00.
    expect(r.lumpsumValue).toBeCloseTo(120000 * Math.pow(1.01, 12), 1);
    // SIP: 10,000 x [(1.01^12 - 1) / 0.01] x 1.01 = 1,28,093.28.
    expect(r.sipValue).toBeCloseTo(128093.28, 1);
    expect(r.higher).toBe("lumpsum");
    expect(r.difference).toBeCloseTo(120000 * Math.pow(1.01, 12) - 128093.28, 1);
  });

  it("reuses the SIP engine and compounds the lumpsum on the same monthly basis", () => {
    const r = calculateSipVsLumpsum({ mode: "monthly", amount: 5000, expectedReturn: 12, years: 10 });
    const sip = calculateSip({ monthlyInvestment: 5000, expectedReturn: 12, years: 10 });
    expect(r.lumpsumAmount).toBe(600000);
    expect(r.totalInvested).toBe(600000);
    expect(r.sipValue).toBe(sip.totalValue);
    expect(r.lumpsumValue).toBeCloseTo(600000 * Math.pow(1.01, 120), 1);
  });

  it("both modes describe the same comparison", () => {
    const a = calculateSipVsLumpsum({ mode: "total", amount: 600000, expectedReturn: 10, years: 10 });
    const b = calculateSipVsLumpsum({ mode: "monthly", amount: 5000, expectedReturn: 10, years: 10 });
    expect(a.sipValue).toBeCloseTo(b.sipValue, 2);
    expect(a.lumpsumValue).toBeCloseTo(b.lumpsumValue, 2);
  });

  it("at 0% both end exactly at the money put in", () => {
    const r = calculateSipVsLumpsum({ mode: "total", amount: 240000, expectedReturn: 0, years: 2 });
    expect(r.sipValue).toBe(240000);
    expect(r.lumpsumValue).toBe(240000);
    expect(r.higher).toBe("equal");
  });

  it("with a constant positive return the lumpsum ends higher for every whole-year period", () => {
    for (const rate of [1, 6, 12, 20, 35]) {
      for (const years of [1, 2, 5, 15, 40]) {
        const r = calculateSipVsLumpsum({ mode: "monthly", amount: 10000, expectedReturn: rate, years });
        expect(r.lumpsumValue, `${rate}% ${years}y`).toBeGreaterThan(r.sipValue);
      }
    }
  });

  it("yearly rows are consistent with the headline figures", () => {
    const r = calculateSipVsLumpsum({ mode: "total", amount: 1000000, expectedReturn: 11, years: 15 });
    expect(r.yearly).toHaveLength(15);
    const last = r.yearly[r.yearly.length - 1];
    expect(last.sipValue).toBe(r.sipValue);
    expect(last.lumpsumValue).toBe(r.lumpsumValue);
    expect(last.sipInvestedToDate).toBeCloseTo(r.totalInvested, 0);
    for (const row of r.yearly) expect(row.difference).toBeCloseTo(row.lumpsumValue - row.sipValue, 2);
  });

  it("guards bad and huge input", () => {
    const bad = calculateSipVsLumpsum({ mode: "total", amount: NaN, expectedReturn: -5, years: Infinity });
    expect(Number.isFinite(bad.sipValue)).toBe(true);
    expect(Number.isFinite(bad.lumpsumValue)).toBe(true);
    const zero = calculateSipVsLumpsum({ mode: "total", amount: 100000, expectedReturn: 12, years: 0 });
    expect(zero.monthlyInstalment).toBe(0);
    expect(zero.yearly).toEqual([]);
    const huge = calculateSipVsLumpsum({ mode: "total", amount: 1e9, expectedReturn: 30, years: 40 });
    expect(Number.isFinite(huge.lumpsumValue)).toBe(true);
    expect(huge.lumpsumValue).toBeGreaterThan(huge.sipValue);
  });
});
