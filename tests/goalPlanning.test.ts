import { describe, expect, it } from "vitest";
import {
  calculateChildEducation,
  calculateFire,
  calculateGoalSip,
  calculateHomeDownPayment,
  exactRequiredSip,
  planGoal,
  rbiMaxLtvPercent,
  sipFactor,
} from "../src/calc/goalPlanning.js";
import { calculateSip } from "../src/calc/investment.js";

/** Closed-form start-of-month SIP factor, independent of the engine. */
function closedFactor(annualPct: number, years: number): number {
  const i = annualPct / 12 / 100;
  const n = years * 12;
  if (i === 0) return n;
  return ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
}

describe("sipFactor / exactRequiredSip", () => {
  it("matches the closed-form annuity-due factor", () => {
    expect(sipFactor(12, 10)).toBeCloseTo(closedFactor(12, 10), 6);
    expect(sipFactor(8, 25)).toBeCloseTo(closedFactor(8, 25), 6);
    expect(sipFactor(0, 5)).toBe(60);
    expect(sipFactor(12, 0)).toBe(0);
  });

  it("required SIP fed back into calculateSip reaches the goal (flat)", () => {
    for (const [target, rate, years] of [
      [17_90_847.7, 12, 10],
      [5_00_00_000, 11, 25],
      [2_00_000, 7, 1],
      [1_00_000, 0, 3],
    ]) {
      const p = exactRequiredSip(target, rate, years);
      const back = calculateSip({ monthlyInvestment: p, expectedReturn: rate, years });
      expect(Math.abs(back.totalValue - target)).toBeLessThan(0.05);
    }
  });

  it("required step-up SIP fed back into calculateSip reaches the goal", () => {
    const target = 1_00_00_000;
    const p = exactRequiredSip(target, 12, 15, 10);
    const back = calculateSip({ monthlyInvestment: p, expectedReturn: 12, years: 15, annualStepUpPercent: 10 });
    expect(Math.abs(back.totalValue - target)).toBeLessThan(0.05);
    // A step-up SIP starts lower than the flat one for the same goal.
    expect(p).toBeLessThan(exactRequiredSip(target, 12, 15));
  });
});

describe("planGoal", () => {
  it("hand-checked case: ₹10 lakh goal in 10 years at 12%, no savings", () => {
    const plan = planGoal({ goalAmount: 10_00_000, years: 10, expectedReturn: 12, existingSavings: 0 });
    // 10,00,000 / 232.339 = 4,304.04 -> rounded up to 4,305
    expect(plan.requiredMonthlySip).toBe(Math.ceil(10_00_000 / closedFactor(12, 10)));
    expect(plan.requiredMonthlySip).toBe(4305);
    expect(plan.lumpsumToday).toBeCloseTo(10_00_000 / Math.pow(1.12, 10), 1); // 3,21,973.24
    expect(plan.sipTotalInvested).toBe(4305 * 120);
  });

  it("rounded-up SIP reaches the goal and overshoots by less than one rupee of instalment", () => {
    const plan = planGoal({ goalAmount: 25_00_000, years: 12, expectedReturn: 10, existingSavings: 3_00_000 });
    const back = calculateSip({ monthlyInvestment: plan.requiredMonthlySip, expectedReturn: 10, years: 12 });
    expect(back.totalValue).toBeGreaterThanOrEqual(plan.shortfall - 0.01);
    expect(back.totalValue - plan.shortfall).toBeLessThan(sipFactor(10, 12));
  });

  it("path is internally consistent with the headline figures", () => {
    const plan = planGoal({ goalAmount: 50_00_000, years: 15, expectedReturn: 11, existingSavings: 2_00_000 });
    expect(plan.path).toHaveLength(16);
    expect(plan.path[0]).toEqual({ year: 0, investedToDate: 2_00_000, value: 2_00_000 });
    const last = plan.path[plan.path.length - 1];
    expect(last.investedToDate).toBeCloseTo(2_00_000 + plan.sipTotalInvested, 1);
    expect(last.value).toBeGreaterThanOrEqual(plan.goalAmount - 0.05);
    expect(last.value - plan.goalAmount).toBeLessThan(sipFactor(11, 15) + 1);
    // The existing savings component equals the stated future value.
    expect(plan.existingSavingsFuture).toBeCloseTo(2_00_000 * Math.pow(1.11, 15), 1);
    expect(plan.shortfall).toBeCloseTo(plan.goalAmount - plan.existingSavingsFuture, 1);
    const stepLast = plan.stepUpPath[plan.stepUpPath.length - 1];
    expect(stepLast.value).toBeGreaterThanOrEqual(plan.goalAmount - 0.05);
  });

  it("is fully funded when savings already reach the goal", () => {
    const plan = planGoal({ goalAmount: 1_00_000, years: 10, expectedReturn: 10, existingSavings: 1_00_000 });
    expect(plan.fullyFunded).toBe(true);
    expect(plan.shortfall).toBe(0);
    expect(plan.requiredMonthlySip).toBe(0);
    expect(plan.lumpsumToday).toBe(0);
  });

  it("handles 0% return: SIP is goal / months", () => {
    const plan = planGoal({ goalAmount: 1_20_000, years: 2, expectedReturn: 0, existingSavings: 0 });
    expect(plan.requiredMonthlySip).toBe(5000);
    expect(plan.lumpsumToday).toBe(1_20_000);
  });

  it("handles a 1-year goal", () => {
    const plan = planGoal({ goalAmount: 1_00_000, years: 1, expectedReturn: 12, existingSavings: 0 });
    expect(plan.requiredMonthlySip).toBe(Math.ceil(1_00_000 / closedFactor(12, 1)));
    expect(plan.path).toHaveLength(2);
  });

  it("guards NaN, Infinity and negatives", () => {
    const plan = planGoal({
      goalAmount: Number.NaN,
      years: -5,
      expectedReturn: Number.POSITIVE_INFINITY,
      existingSavings: -100,
    });
    for (const v of [plan.requiredMonthlySip, plan.lumpsumToday, plan.shortfall, plan.stepUpStartingSip]) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it("stays finite for huge values", () => {
    const plan = planGoal({ goalAmount: 1e11, years: 40, expectedReturn: 15, existingSavings: 0 });
    expect(Number.isFinite(plan.requiredMonthlySip)).toBe(true);
    expect(plan.requiredMonthlySip).toBeGreaterThan(0);
    const back = calculateSip({ monthlyInvestment: plan.requiredMonthlySip, expectedReturn: 15, years: 40 });
    expect(back.totalValue).toBeGreaterThanOrEqual(1e11 - 1);
  });
});

describe("calculateGoalSip", () => {
  it("inflates the goal and plans from it", () => {
    const r = calculateGoalSip({
      targetToday: 10_00_000,
      years: 10,
      inflation: 6,
      expectedReturn: 12,
      existingSavings: 0,
      stepUpPercent: 10,
    });
    expect(r.inflatedGoal).toBeCloseTo(10_00_000 * Math.pow(1.06, 10), 1); // 17,90,847.70
    expect(r.requiredMonthlySip).toBe(Math.ceil(r.inflatedGoal / closedFactor(12, 10)));
    const back = calculateSip({ monthlyInvestment: r.requiredMonthlySip, expectedReturn: 12, years: 10 });
    expect(back.totalValue).toBeGreaterThanOrEqual(r.inflatedGoal - 0.01);
    const stepBack = calculateSip({
      monthlyInvestment: r.stepUpStartingSip,
      expectedReturn: 12,
      years: 10,
      annualStepUpPercent: 10,
    });
    expect(stepBack.totalValue).toBeGreaterThanOrEqual(r.inflatedGoal - 0.01);
    expect(r.stepUpFinalSip).toBeCloseTo(r.stepUpStartingSip * Math.pow(1.1, 9), 1);
  });
});

describe("calculateChildEducation", () => {
  it("projects the course cost to the admission age", () => {
    const r = calculateChildEducation({
      currentCost: 25_00_000,
      childAge: 5,
      admissionAge: 18,
      educationInflation: 10,
      expectedReturn: 12,
      currentSavings: 2_00_000,
    });
    expect(r.years).toBe(13);
    expect(r.futureCost).toBeCloseTo(25_00_000 * Math.pow(1.1, 13), 1);
    const back = calculateSip({ monthlyInvestment: r.requiredMonthlySip, expectedReturn: 12, years: 13 });
    expect(back.totalValue + r.existingSavingsFuture).toBeGreaterThanOrEqual(r.futureCost - 0.01);
    expect(r.lumpsumToday + 2_00_000).toBeCloseTo(r.futureCost / Math.pow(1.12, 13), 0);
  });

  it("returns zero years when admission age is not after current age", () => {
    const r = calculateChildEducation({
      currentCost: 10_00_000,
      childAge: 18,
      admissionAge: 17,
      educationInflation: 10,
      expectedReturn: 12,
      currentSavings: 0,
    });
    expect(r.years).toBe(0);
    expect(r.requiredMonthlySip).toBe(0);
  });
});

describe("calculateHomeDownPayment", () => {
  it("works out the cash needed and the SIP", () => {
    const r = calculateHomeDownPayment({
      propertyPrice: 1_00_00_000,
      downPaymentPercent: 20,
      years: 5,
      priceGrowth: 5,
      stampDutyPercent: 6,
      expectedReturn: 10,
      currentSavings: 5_00_000,
    });
    const fp = 1_00_00_000 * Math.pow(1.05, 5); // 1,27,62,815.63
    expect(r.futurePrice).toBeCloseTo(fp, 1);
    expect(r.downPayment).toBeCloseTo(fp * 0.2, 1);
    expect(r.stampDuty).toBeCloseTo(fp * 0.06, 1);
    expect(r.cashNeeded).toBeCloseTo(r.downPayment + r.stampDuty, 1);
    expect(r.loanAmount).toBeCloseTo(fp * 0.8, 1);
    expect(r.maxLtvPercent).toBe(75);
    expect(r.exceedsLtv).toBe(true);
    const back = calculateSip({ monthlyInvestment: r.requiredMonthlySip, expectedReturn: 10, years: 5 });
    expect(back.totalValue + r.existingSavingsFuture).toBeGreaterThanOrEqual(r.cashNeeded - 0.01);
  });

  it("applies the RBI LTV bands by loan size", () => {
    expect(rbiMaxLtvPercent(30_00_000)).toBe(90);
    expect(rbiMaxLtvPercent(30_00_001)).toBe(80);
    expect(rbiMaxLtvPercent(75_00_000)).toBe(80);
    expect(rbiMaxLtvPercent(75_00_001)).toBe(75);
  });

  it("does not flag a loan within the LTV ceiling", () => {
    const r = calculateHomeDownPayment({
      propertyPrice: 50_00_000,
      downPaymentPercent: 25,
      years: 3,
      priceGrowth: 0,
      stampDutyPercent: 6,
      expectedReturn: 8,
      currentSavings: 0,
    });
    expect(r.loanAmount).toBe(37_50_000);
    expect(r.maxLtvPercent).toBe(80);
    expect(r.exceedsLtv).toBe(false);
    expect(r.cashNeeded).toBe(15_50_000);
  });
});

describe("calculateFire", () => {
  it("hand-checked FIRE number and Coast FIRE", () => {
    const r = calculateFire({
      currentAge: 30,
      fireAge: 45,
      annualExpenses: 6_00_000,
      inflation: 6,
      withdrawalRate: 3.5,
      preFireReturn: 12,
      currentCorpus: 10_00_000,
    });
    const exp = 6_00_000 * Math.pow(1.06, 15); // 14,37,933.89
    expect(r.yearsToFire).toBe(15);
    expect(r.expensesAtFire).toBeCloseTo(exp, 1);
    expect(r.fireNumber).toBeCloseTo(exp / 0.035, 0);
    expect(r.fireNumberToday).toBeCloseTo(6_00_000 / 0.035, 1);
    expect(r.coastFireNumber).toBeCloseTo(r.fireNumber / Math.pow(1.12, 15), 0);
    expect(r.coastFireReached).toBe(10_00_000 >= r.coastFireNumber);
    const back = calculateSip({ monthlyInvestment: r.requiredMonthlySip, expectedReturn: 12, years: 15 });
    expect(back.totalValue + r.existingSavingsFuture).toBeGreaterThanOrEqual(r.fireNumber - 0.01);
  });

  it("Coast FIRE reached means no SIP is needed", () => {
    const r = calculateFire({
      currentAge: 30,
      fireAge: 50,
      annualExpenses: 3_00_000,
      inflation: 6,
      withdrawalRate: 3.5,
      preFireReturn: 12,
      currentCorpus: 1_00_00_000,
    });
    expect(r.coastFireReached).toBe(true);
    expect(r.fullyFunded).toBe(true);
    expect(r.requiredMonthlySip).toBe(0);
  });

  it("clamps a zero withdrawal rate so the FIRE number stays finite", () => {
    const r = calculateFire({
      currentAge: 30,
      fireAge: 40,
      annualExpenses: 5_00_000,
      inflation: 6,
      withdrawalRate: 0,
      preFireReturn: 10,
      currentCorpus: 0,
    });
    expect(Number.isFinite(r.fireNumber)).toBe(true);
    expect(r.fireNumberToday).toBe(5_00_00_000);
  });
});
