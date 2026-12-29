import { describe, expect, it } from "vitest";
import { calculateCompoundInterest, calculateSimpleInterest } from "../src/calc/interest.js";
import { calculateAverage, calculatePercentages, parseNumberList } from "../src/calc/general.js";
import {
  formatINR,
  formatINRCompact,
  formatIndianNumber,
  formatMonths,
  formatPercent,
} from "../src/format.js";

describe("Indian number formatting", () => {
  it("groups in lakhs and crores", () => {
    expect(formatIndianNumber(123456)).toBe("1,23,456");
    expect(formatINR(12345678)).toBe("₹1,23,45,678");
    expect(formatINR(1000)).toBe("₹1,000");
  });

  it("never renders NaN or Infinity", () => {
    expect(formatINR(NaN)).toBe("₹0");
    expect(formatINR(Infinity)).toBe("₹0");
    expect(formatIndianNumber(-Infinity)).toBe("0");
    expect(formatPercent(NaN)).toBe("0%");
  });

  it("rounds currency to whole rupees by default", () => {
    expect(formatINR(1234.56)).toBe("₹1,235");
    expect(formatINR(1234.56, 2)).toBe("₹1,234.56");
  });

  it("shortens large values", () => {
    expect(formatINRCompact(2500000)).toBe("₹25 L");
    expect(formatINRCompact(15000000)).toBe("₹1.5 Cr");
    expect(formatINRCompact(50000)).toBe("₹50 K");
  });

  it("describes tenure in years and months", () => {
    expect(formatMonths(30)).toBe("2 years 6 months");
    expect(formatMonths(12)).toBe("1 year");
    expect(formatMonths(1)).toBe("1 month");
    expect(formatMonths(0)).toBe("0 months");
  });
});

describe("simple interest", () => {
  it("computes P x R x T / 100", () => {
    const result = calculateSimpleInterest({ principal: 100000, annualRate: 8, years: 3 });
    expect(result.interest).toBe(24000);
    expect(result.total).toBe(124000);
  });

  it("handles 0%", () => {
    const result = calculateSimpleInterest({ principal: 100000, annualRate: 0, years: 5 });
    expect(result.interest).toBe(0);
    expect(result.total).toBe(100000);
  });
});

describe("compound interest", () => {
  it("compounds yearly", () => {
    const result = calculateCompoundInterest({
      principal: 100000,
      annualRate: 10,
      years: 2,
      frequency: 1,
    });
    expect(result.total).toBeCloseTo(121000, 2);
    expect(result.interest).toBeCloseTo(21000, 2);
  });

  it("compounds quarterly more than yearly", () => {
    const yearly = calculateCompoundInterest({ principal: 100000, annualRate: 10, years: 5, frequency: 1 });
    const quarterly = calculateCompoundInterest({ principal: 100000, annualRate: 10, years: 5, frequency: 4 });
    expect(quarterly.total).toBeGreaterThan(yearly.total);
  });

  it("returns a year-by-year breakdown", () => {
    const result = calculateCompoundInterest({ principal: 50000, annualRate: 8, years: 5, frequency: 12 });
    expect(result.yearly).toHaveLength(5);
    expect(result.yearly.at(-1)?.balance).toBeCloseTo(result.total, 2);
  });

  it("stays finite for extreme inputs", () => {
    const result = calculateCompoundInterest({ principal: 1e9, annualRate: 99, years: 50, frequency: 12 });
    expect(Number.isFinite(result.total)).toBe(true);
  });
});

describe("percentage calculator", () => {
  it("computes each relationship", () => {
    const r = calculatePercentages(25, 200);
    expect(r.percentOf).toBe(50);
    expect(r.isWhatPercentOf).toBe(12.5);
    expect(r.change).toBe(700);
    expect(r.increasedBy).toBe(75);
    expect(r.decreasedBy).toBe(-25);
  });

  it("avoids division by zero", () => {
    const r = calculatePercentages(10, 0);
    expect(Number.isFinite(r.isWhatPercentOf)).toBe(true);
    expect(r.isWhatPercentOf).toBe(0);
  });
});

describe("average calculator", () => {
  it("parses mixed separators", () => {
    expect(parseNumberList("10, 20 30\n40;50")).toEqual([10, 20, 30, 40, 50]);
    expect(parseNumberList("abc, 10")).toEqual([10]);
  });

  it("computes mean, median, mode and range", () => {
    const r = calculateAverage([4, 8, 8, 15, 16]);
    expect(r.mean).toBe(10.2);
    expect(r.median).toBe(8);
    expect(r.mode).toEqual([8]);
    expect(r.range).toBe(12);
    expect(r.count).toBe(5);
  });

  it("uses the midpoint for an even count", () => {
    expect(calculateAverage([1, 2, 3, 4]).median).toBe(2.5);
  });

  it("handles an empty list", () => {
    const r = calculateAverage([]);
    expect(r.mean).toBe(0);
    expect(r.count).toBe(0);
  });
});
