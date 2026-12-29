import { describe, expect, it } from "vitest";
import { BONUS_RULES } from "../src/rules/bonus-rules.js";
import { INCOME_TAX_DEPRECIATION } from "../src/rules/depreciation-rules.js";
import {
  bonusCalculationWage,
  calculatePerformanceBonus,
  calculateStatutoryBonus,
  compareDepreciation,
  firstYearFactor,
  impliedWdvRate,
  statutoryBonusRate,
  straightLineSchedule,
  writtenDownValueSchedule,
} from "../src/calc/bonusDepreciation.js";

const base = { eligibilityLimit: 21000, minimumWage: 0 };

describe("bonus rules data", () => {
  it("holds the figures read from the Code and S.O. 4710(E)", () => {
    expect(BONUS_RULES.minPercent).toBeCloseTo(8.3333, 4);
    expect(BONUS_RULES.maxPercent).toBe(20);
    expect(BONUS_RULES.minAmountPerYear).toBe(100);
    expect(BONUS_RULES.minDaysWorked).toBe(30);
    expect(BONUS_RULES.calculationCeilingMonthly).toBe(7000);
    for (const s of BONUS_RULES.sources) {
      expect(s.url).toMatch(/^https:\/\/www\.labour\.gov\.in\//);
      expect(s.asOf).toBe("2026-10-21");
    }
  });
});

describe("statutory bonus", () => {
  it("clamps the rate between 8⅓% and 20%", () => {
    expect(statutoryBonusRate(8.33)).toBeCloseTo(25 / 3, 10);
    expect(statutoryBonusRate(5)).toBeCloseTo(25 / 3, 10);
    expect(statutoryBonusRate(12)).toBe(12);
    expect(statutoryBonusRate(25)).toBe(20);
  });

  it("uses the ceiling or the minimum wage, whichever is higher, above the ceiling", () => {
    expect(bonusCalculationWage(6000, 7000)).toBe(6000);
    expect(bonusCalculationWage(7000, 7000)).toBe(7000);
    expect(bonusCalculationWage(15000, 7000)).toBe(7000);
    expect(bonusCalculationWage(15000, 7000, 12000)).toBe(12000);
    expect(bonusCalculationWage(15000, 7000, 5000)).toBe(7000);
  });

  it("₹15,000 a month, full year, 8.33%: 8⅓% of ₹7,000 x 12 = ₹7,000", () => {
    const r = calculateStatutoryBonus({ ...base, monthlyWage: 15000, monthsWorked: 12, bonusPercent: 8.33 });
    expect(r.eligible).toBe(true);
    expect(r.ceilingApplied).toBe(true);
    expect(r.wagesEarned).toBe(180000);
    expect(r.wagesForBonus).toBe(84000);
    expect(r.bonus).toBe(7000);
    expect(r.minimumBonus).toBe(7000);
    expect(r.maximumBonus).toBe(16800);
  });

  it("wage below the ceiling: 20% of ₹6,000 x 12 = ₹14,400", () => {
    const r = calculateStatutoryBonus({ ...base, monthlyWage: 6000, monthsWorked: 12, bonusPercent: 20 });
    expect(r.ceilingApplied).toBe(false);
    expect(r.bonus).toBe(14400);
  });

  it("minimum wage above ₹7,000 raises the base: 8⅓% of ₹12,000 x 12 = ₹12,000", () => {
    const r = calculateStatutoryBonus({
      ...base,
      monthlyWage: 18000,
      monthsWorked: 12,
      bonusPercent: 8.33,
      minimumWage: 12000,
    });
    expect(r.wageForCalculation).toBe(12000);
    expect(r.bonus).toBe(12000);
  });

  it("part year: 10% of ₹7,000 x 6 = ₹4,200", () => {
    const r = calculateStatutoryBonus({ ...base, monthlyWage: 15000, monthsWorked: 6, bonusPercent: 10 });
    expect(r.bonus).toBe(4200);
  });

  it("not eligible above the wage limit or with no month worked", () => {
    const high = calculateStatutoryBonus({ ...base, monthlyWage: 25000, monthsWorked: 12, bonusPercent: 20 });
    expect(high.eligible).toBe(false);
    expect(high.reason).toBe("wageAboveLimit");
    expect(high.bonus).toBe(0);
    const none = calculateStatutoryBonus({ ...base, monthlyWage: 15000, monthsWorked: 0, bonusPercent: 20 });
    expect(none.eligible).toBe(false);
    expect(none.reason).toBe("tooFewDays");
    expect(none.bonus).toBe(0);
    const limit = calculateStatutoryBonus({ ...base, monthlyWage: 21000, monthsWorked: 1, bonusPercent: 8.33 });
    expect(limit.eligible).toBe(true);
    expect(limit.bonus).toBe(583); // 7,000 x 1 x 8⅓% = 583.33
  });

  it("₹100 floor, reduced in proportion to months worked", () => {
    const full = calculateStatutoryBonus({ ...base, monthlyWage: 50, monthsWorked: 12, bonusPercent: 8.33 });
    expect(full.bonusAtRate).toBeCloseTo(50, 6);
    expect(full.bonus).toBe(100);
    const half = calculateStatutoryBonus({ ...base, monthlyWage: 50, monthsWorked: 6, bonusPercent: 8.33 });
    expect(half.bonus).toBe(50);
  });
});

describe("performance bonus take-home", () => {
  it("new regime, ₹10 lakh + 10%: still under the ₹12 lakh rebate, no tax", () => {
    const r = calculatePerformanceBonus({
      annualSalary: 1000000,
      mode: "percent",
      bonusPercent: 10,
      bonusAmount: 0,
      regime: "new",
    });
    expect(r.bonus).toBe(100000);
    expect(r.taxOnBonus).toBe(0);
    expect(r.takeHome).toBe(100000);
  });

  it("new regime, ₹15 lakh + ₹2 lakh fixed: ₹97,500 -> ₹1,30,000", () => {
    const r = calculatePerformanceBonus({
      annualSalary: 1500000,
      mode: "fixed",
      bonusPercent: 0,
      bonusAmount: 200000,
      regime: "new",
    });
    expect(r.taxWithoutBonus).toBe(97500);
    expect(r.taxWithBonus).toBe(130000);
    expect(r.taxOnBonus).toBe(32500);
    expect(r.takeHome).toBe(167500);
    expect(r.effectiveRateOnBonus).toBeCloseTo(16.25, 6);
  });

  it("new regime marginal relief just above ₹12 lakh taxable", () => {
    const r = calculatePerformanceBonus({
      annualSalary: 1200000,
      mode: "fixed",
      bonusPercent: 0,
      bonusAmount: 100000,
      regime: "new",
    });
    expect(r.taxWithoutBonus).toBe(0);
    expect(r.taxWithBonus).toBe(26000); // relief caps tax at 25,000, plus 4% cess
    expect(r.taxOnBonus).toBe(26000);
  });

  it("old regime with ₹1.5 lakh deductions: ₹75,400 -> ₹85,800", () => {
    const r = calculatePerformanceBonus({
      annualSalary: 1000000,
      mode: "fixed",
      bonusPercent: 0,
      bonusAmount: 50000,
      regime: "old",
      oldRegimeDeductions: 150000,
    });
    expect(r.taxWithoutBonus).toBe(75400);
    expect(r.taxWithBonus).toBe(85800);
    expect(r.taxOnBonus).toBe(10400);
  });

  it("zero bonus has zero tax and zero rate", () => {
    const r = calculatePerformanceBonus({
      annualSalary: 1500000,
      mode: "percent",
      bonusPercent: 0,
      bonusAmount: 0,
      regime: "new",
    });
    expect(r.bonus).toBe(0);
    expect(r.taxOnBonus).toBe(0);
    expect(r.effectiveRateOnBonus).toBe(0);
  });
});

describe("depreciation rules data", () => {
  it("has the Appendix I rates read from the Income-tax Rules, 2026", () => {
    const rate = (id: string) => INCOME_TAX_DEPRECIATION.presets.find((p) => p.id === id)?.wdvRate;
    expect(rate("pm")).toBe(15);
    expect(rate("computer")).toBe(40);
    expect(rate("furniture")).toBe(10);
    expect(rate("intangible")).toBe(25);
    expect(INCOME_TAX_DEPRECIATION.halfRateBelowDays).toBe(180);
  });
});

describe("straight-line depreciation", () => {
  it("₹1,00,000 cost, ₹10,000 salvage, 5 years: ₹18,000 a year", () => {
    const s = straightLineSchedule({ cost: 100000, salvage: 10000, lifeYears: 5 });
    expect(s.rows).toHaveLength(5);
    s.rows.forEach((r) => expect(r.depreciation).toBeCloseTo(18000, 6));
    expect(s.rows[0]).toMatchObject({ year: 1, opening: 100000 });
    expect(s.rows[0].closing).toBeCloseTo(82000, 6);
    expect(s.totalDepreciation).toBeCloseTo(90000, 6);
    expect(s.finalValue).toBeCloseTo(10000, 6);
  });

  it("half first year spills into a sixth year", () => {
    const s = straightLineSchedule({ cost: 100000, salvage: 10000, lifeYears: 5, firstYear: "half" });
    expect(s.rows.map((r) => Math.round(r.depreciation))).toEqual([9000, 18000, 18000, 18000, 18000, 9000]);
    expect(s.finalValue).toBeCloseTo(10000, 6);
  });

  it("pro rata 3 months: ₹4,500 in year 1, ₹13,500 in year 6", () => {
    const s = straightLineSchedule({ cost: 100000, salvage: 10000, lifeYears: 5, firstYear: "prorata", monthsUsed: 3 });
    expect(Math.round(s.rows[0].depreciation)).toBe(4500);
    expect(Math.round(s.rows[5].depreciation)).toBe(13500);
    expect(s.totalDepreciation).toBeCloseTo(90000, 6);
  });

  it("edge cases: zero life, zero cost, salvage at or above cost", () => {
    expect(straightLineSchedule({ cost: 100000, salvage: 0, lifeYears: 0 }).rows).toHaveLength(0);
    expect(straightLineSchedule({ cost: 0, salvage: 0, lifeYears: 5 }).rows).toHaveLength(0);
    const s = straightLineSchedule({ cost: 100000, salvage: 150000, lifeYears: 5 });
    expect(s.rows).toHaveLength(0);
    expect(s.finalValue).toBe(100000);
  });
});

describe("written-down value depreciation", () => {
  it("15% on ₹1,00,000 for 3 years", () => {
    const s = writtenDownValueSchedule({ cost: 100000, salvage: 0, ratePercent: 15, years: 3 });
    expect(s.rows.map((r) => r.depreciation)).toEqual([15000, 12750, 10837.5]);
    expect(s.finalValue).toBeCloseTo(61412.5, 6);
  });

  it("half rate in year 1, full rate after", () => {
    const s = writtenDownValueSchedule({ cost: 100000, salvage: 0, ratePercent: 15, years: 3, firstYear: "half" });
    expect(s.rows[0].depreciation).toBe(7500);
    expect(s.rows[1].depreciation).toBeCloseTo(13875, 6);
    expect(s.rows[2].depreciation).toBeCloseTo(11793.75, 6);
  });

  it("stops at the salvage value", () => {
    const s = writtenDownValueSchedule({ cost: 100000, salvage: 70000, ratePercent: 40, years: 3 });
    expect(s.rows.map((r) => r.depreciation)).toEqual([30000, 0, 0]);
    expect(s.finalValue).toBe(70000);
  });

  it("zero rate and zero years", () => {
    expect(writtenDownValueSchedule({ cost: 100000, salvage: 0, ratePercent: 0, years: 3 }).totalDepreciation).toBe(0);
    expect(writtenDownValueSchedule({ cost: 100000, salvage: 0, ratePercent: 15, years: 0 }).rows).toHaveLength(0);
  });

  it("implied rate reaches salvage at the end of the life", () => {
    const rate = impliedWdvRate(100000, 10000, 5);
    expect(rate).not.toBeNull();
    expect(rate!).toBeCloseTo(36.9043, 3);
    const s = writtenDownValueSchedule({ cost: 100000, salvage: 0, ratePercent: rate!, years: 5 });
    expect(s.finalValue).toBeCloseTo(10000, 4);
    expect(impliedWdvRate(100000, 0, 5)).toBeNull();
    expect(impliedWdvRate(100000, 100000, 5)).toBeNull();
  });
});

describe("SLM vs WDV comparison", () => {
  it("aligns both schedules year by year", () => {
    const c = compareDepreciation({ cost: 100000, salvage: 10000, lifeYears: 5, wdvRatePercent: 15 });
    expect(c.years).toHaveLength(5);
    expect(c.years[0].slmDepreciation).toBeCloseTo(18000, 6);
    expect(c.years[0].wdvDepreciation).toBe(15000);
    expect(c.years[4].slmClosing).toBeCloseTo(10000, 6);
    expect(c.wdv.finalValue).toBeCloseTo(100000 * 0.85 ** 5, 6);
  });

  it("first-year factor", () => {
    expect(firstYearFactor("full")).toBe(1);
    expect(firstYearFactor("half")).toBe(0.5);
    expect(firstYearFactor("prorata", 9)).toBe(0.75);
    expect(firstYearFactor("prorata", 20)).toBe(1);
  });
});
