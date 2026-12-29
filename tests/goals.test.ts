import { describe, expect, it } from "vitest";
import {
  calculateBaristaFire,
  calculateCarDownPayment,
  calculateCoastFire,
  calculateEducationAbroad,
  calculateMarriagePlan,
  calculateVacation,
  coastPortfolioValue,
} from "../src/calc/goals.js";
import { calculateFire } from "../src/calc/goalPlanning.js";
import { calculateSip } from "../src/calc/investment.js";
import { FX_REFERENCE_RATES } from "../src/rules/fx-reference-rates.js";

/** Closed-form start-of-month SIP factor, independent of the engine. */
function closedFactor(annualPct: number, months: number): number {
  const i = annualPct / 12 / 100;
  if (i === 0) return months;
  return ((Math.pow(1 + i, months) - 1) / i) * (1 + i);
}

describe("calculateCoastFire", () => {
  const base = {
    currentAge: 30,
    fireAge: 50,
    annualExpenses: 600000,
    inflation: 6,
    withdrawalRate: 4,
    expectedReturn: 10,
    currentInvestments: 1000000,
    monthlyInvestment: 20000,
  };

  it("uses the FIRE calculator's FIRE number and discounts it to today", () => {
    const r = calculateCoastFire(base);
    // 6,00,000 x 1.06^20 = 19,24,281.28; / 4% = 4,81,07,032
    expect(r.expensesAtFire).toBeCloseTo(1924281.28, 1);
    expect(r.fireNumber).toBeCloseTo(48107032, 0);
    // 4,81,07,032 / 1.1^20 = 71,50,803.77
    expect(r.coastFireNumber).toBeCloseTo(7150803.77, 0);
    const fire = calculateFire({
      currentAge: 30,
      fireAge: 50,
      annualExpenses: 600000,
      inflation: 6,
      withdrawalRate: 4,
      preFireReturn: 10,
      currentCorpus: 1000000,
    });
    expect(r.fireNumber).toBe(fire.fireNumber);
    expect(r.coastFireNumber).toBe(fire.coastFireNumber);
    expect(r.gapToday).toBeCloseTo(6150803.77, 0);
    expect(r.coastReached).toBe(false);
  });

  it("never reaches Coast FIRE when contributions are too small", () => {
    const r = calculateCoastFire(base);
    expect(r.monthsToCoast).toBeNull();
    expect(r.coastAge).toBeNull();
  });

  it("finds the first month the portfolio reaches the Coast number for that date", () => {
    const r = calculateCoastFire({ ...base, monthlyInvestment: 60000 });
    expect(r.monthsToCoast).not.toBeNull();
    const m = r.monthsToCoast!;
    const coastAt = (mm: number) => r.fireNumber / Math.pow(1.1, 20 - mm / 12);
    const valueAt = (mm: number) => 1000000 * Math.pow(1.1, mm / 12) + 60000 * closedFactor(10, mm);
    expect(valueAt(m)).toBeGreaterThanOrEqual(coastAt(m) - 1);
    expect(valueAt(m - 1)).toBeLessThan(coastAt(m - 1));
    expect(r.coastAge).toBeCloseTo(30 + m / 12, 2);
  });

  it("is already reached when current investments cover the Coast number", () => {
    const r = calculateCoastFire({ ...base, currentInvestments: 8000000, monthlyInvestment: 0 });
    expect(r.coastReached).toBe(true);
    expect(r.monthsToCoast).toBe(0);
    expect(r.surplusToday).toBeCloseTo(8000000 - 7150803.77, 0);
    expect(r.gapToday).toBe(0);
  });

  it("at a zero return the Coast number equals the FIRE number", () => {
    const r = calculateCoastFire({ ...base, expectedReturn: 0 });
    expect(r.coastFireNumber).toBe(r.fireNumber);
  });

  it("coastPortfolioValue matches calculateSip plus a compounded lumpsum", () => {
    const sip = calculateSip({ monthlyInvestment: 10000, expectedReturn: 12, years: 3 }).totalValue;
    expect(coastPortfolioValue(500000, 10000, 12, 36)).toBeCloseTo(500000 * Math.pow(1.12, 3) + sip, 1);
    expect(coastPortfolioValue(500000, 10000, 12, 0)).toBe(500000);
  });

  it("guards bad input", () => {
    const r = calculateCoastFire({ ...base, annualExpenses: NaN, monthlyInvestment: -5 });
    expect(r.fireNumber).toBe(0);
    expect(r.coastReached).toBe(true);
  });
});

describe("calculateBaristaFire", () => {
  const base = {
    currentAge: 30,
    fireAge: 45,
    annualExpenses: 600000,
    partTimeIncome: 300000,
    inflation: 6,
    withdrawalRate: 4,
    expectedReturn: 12,
    currentCorpus: 1000000,
  };

  it("needs half the FIRE corpus when part-time work covers half the spending", () => {
    const r = calculateBaristaFire(base);
    // 6,00,000 x 1.06^15 = 14,37,934.92; FIRE number = / 4% = 3,59,48,373
    expect(r.full.fireNumber).toBeCloseTo(35948373, 0);
    expect(r.coveredPercent).toBe(50);
    expect(r.baristaNumber).toBeCloseTo(35948373 / 2, 0);
    expect(r.baristaNumberToday).toBe(7500000);
    expect(r.corpusSaved).toBeCloseTo(r.full.fireNumber - r.baristaNumber, 2);
    expect(r.barista.requiredMonthlySip).toBeLessThan(r.full.requiredMonthlySip);
  });

  it("with no part-time income equals full FIRE", () => {
    const r = calculateBaristaFire({ ...base, partTimeIncome: 0 });
    expect(r.baristaNumber).toBeCloseTo(r.full.fireNumber, 0);
    expect(r.barista.requiredMonthlySip).toBe(r.full.requiredMonthlySip);
  });

  it("caps part-time income at expenses", () => {
    const r = calculateBaristaFire({ ...base, partTimeIncome: 900000 });
    expect(r.coveredPercent).toBe(100);
    expect(r.baristaNumber).toBe(0);
    expect(r.barista.requiredMonthlySip).toBe(0);
  });
});

describe("calculateMarriagePlan", () => {
  it("inflates each item and the total, then plans the SIP", () => {
    const r = calculateMarriagePlan({
      venue: 500000,
      catering: 800000,
      clothingJewellery: 700000,
      other: 300000,
      years: 5,
      inflation: 7,
      expectedReturn: 10,
      existingSavings: 300000,
    });
    // 1.07^5 = 1.40255173
    expect(r.items[0].future).toBeCloseTo(701275.87, 1);
    expect(r.items[2].future).toBeCloseTo(981786.21, 1);
    expect(r.targetToday).toBe(2300000);
    expect(r.inflatedGoal).toBeCloseTo(3225868.98, 1);
    // savings 3,00,000 x 1.1^5 = 4,83,153
    expect(r.existingSavingsFuture).toBeCloseTo(483153, 0);
    const exact = (3225868.98 - 483153) / closedFactor(10, 60);
    expect(r.requiredMonthlySip).toBe(Math.ceil(exact));
    expect(r.requiredMonthlySip).toBe(35126);
  });

  it("zero inflation and zero return", () => {
    const r = calculateMarriagePlan({
      venue: 120000,
      catering: 0,
      clothingJewellery: 0,
      other: 0,
      years: 1,
      inflation: 0,
      expectedReturn: 0,
      existingSavings: 0,
    });
    expect(r.inflatedGoal).toBe(120000);
    expect(r.requiredMonthlySip).toBe(10000);
  });
});

describe("calculateEducationAbroad", () => {
  const base = {
    tuitionPerYear: 30000,
    livingPerYear: 15000,
    courseYears: 2,
    yearsToStart: 5,
    costInflation: 4,
    exchangeRate: 94.7145,
    rupeeDepreciation: 3,
    expectedReturn: 10,
    existingSavings: 1000000,
  };

  it("grows the foreign cost and the exchange rate for each course year", () => {
    const r = calculateEducationAbroad(base);
    // 45,000 x 1.04^5 = 54,749.38; rate 94.7145 x 1.03^5 = 109.8001
    expect(r.schedule[0].foreignCost).toBeCloseTo(54749.38, 1);
    expect(r.schedule[0].exchangeRate).toBeCloseTo(109.8001, 3);
    expect(r.schedule[1].foreignCost).toBeCloseTo(45000 * Math.pow(1.04, 6), 1);
    expect(r.rateAtStart).toBeCloseTo(109.8001, 3);
    expect(r.firstYearRupeeCost).toBeCloseTo(45000 * Math.pow(1.04, 5) * 94.7145 * Math.pow(1.03, 5), 0);
    const total = 45000 * 94.7145 * (Math.pow(1.04 * 1.03, 5) + Math.pow(1.04 * 1.03, 6));
    expect(r.totalRupeeCost).toBeCloseTo(total, 0);
    expect(r.goalAmount).toBe(r.totalRupeeCost);
    expect(r.rupeeCostToday).toBeCloseTo(45000 * 94.7145, 1);
  });

  it("zero inflation, depreciation and return", () => {
    const r = calculateEducationAbroad({
      ...base,
      costInflation: 0,
      rupeeDepreciation: 0,
      expectedReturn: 0,
      exchangeRate: 100,
      existingSavings: 0,
    });
    expect(r.totalRupeeCost).toBe(9000000);
    expect(r.requiredMonthlySip).toBe(150000);
  });

  it("a zero exchange rate gives a zero rupee cost, not NaN", () => {
    const r = calculateEducationAbroad({ ...base, exchangeRate: 0 });
    expect(r.totalRupeeCost).toBe(0);
    expect(r.requiredMonthlySip).toBe(0);
  });

  it("reference rates are positive numbers with a source", () => {
    for (const v of Object.values(FX_REFERENCE_RATES.rates)) expect(v).toBeGreaterThan(0);
    expect(FX_REFERENCE_RATES.source.url).toContain("rbi.org.in");
  });
});

describe("calculateCarDownPayment", () => {
  it("prices the down payment, SIP and EMI", () => {
    const r = calculateCarDownPayment({
      carPrice: 1000000,
      priceGrowth: 4,
      years: 3,
      downPaymentPercent: 20,
      loanRate: 9,
      loanMonths: 60,
      expectedReturn: 8,
      existingSavings: 50000,
    });
    // 10,00,000 x 1.04^3 = 11,24,864
    expect(r.futurePrice).toBe(1124864);
    expect(r.downPayment).toBeCloseTo(224972.8, 2);
    expect(r.loanAmount).toBeCloseTo(899891.2, 2);
    // EMI = P i (1+i)^n / ((1+i)^n - 1), i = 0.0075, n = 60
    const i = 0.0075;
    const f = Math.pow(1 + i, 60);
    expect(r.emi).toBe(Math.round((899891.2 * i * f) / (f - 1)));
    expect(r.emi).toBe(18680);
    // savings 50,000 x 1.08^3 = 62,985.60
    expect(r.existingSavingsFuture).toBeCloseTo(62985.6, 1);
    expect(r.requiredMonthlySip).toBe(Math.ceil((224972.8 - 62985.6) / closedFactor(8, 36)));
  });

  it("100% down payment means no loan and no EMI", () => {
    const r = calculateCarDownPayment({
      carPrice: 800000,
      priceGrowth: 0,
      years: 2,
      downPaymentPercent: 100,
      loanRate: 9,
      loanMonths: 60,
      expectedReturn: 0,
      existingSavings: 0,
    });
    expect(r.loanAmount).toBe(0);
    expect(r.emi).toBe(0);
    expect(r.requiredMonthlySip).toBe(33334);
  });

  it("zero loan rate splits the loan evenly", () => {
    const r = calculateCarDownPayment({
      carPrice: 600000,
      priceGrowth: 0,
      years: 1,
      downPaymentPercent: 0,
      loanRate: 0,
      loanMonths: 60,
      expectedReturn: 8,
      existingSavings: 0,
    });
    expect(r.emi).toBe(10000);
    expect(r.totalInterest).toBe(0);
  });
});

describe("calculateVacation", () => {
  it("uses a monthly saving for a trip under a year", () => {
    const r = calculateVacation({
      travel: 100000,
      stay: 80000,
      other: 20000,
      months: 8,
      inflation: 6,
      expectedReturn: 6,
      existingSavings: 20000,
    });
    expect(r.mode).toBe("deposit");
    expect(r.costToday).toBe(200000);
    expect(r.futureCost).toBeCloseTo(200000 * Math.pow(1.06, 8 / 12), 1);
    const savingsFv = 20000 * Math.pow(1.06, 8 / 12);
    expect(r.existingSavingsFuture).toBeCloseTo(savingsFv, 1);
    expect(r.requiredMonthly).toBe(Math.ceil((r.futureCost - r.existingSavingsFuture) / closedFactor(6, 8)));
    // Path ends at or just above the trip cost.
    const last = r.path[r.path.length - 1];
    expect(last.month).toBe(8);
    expect(last.value).toBeGreaterThanOrEqual(r.futureCost - 1);
  });

  it("switches to SIP from 12 months", () => {
    const r = calculateVacation({
      travel: 120000,
      stay: 0,
      other: 0,
      months: 12,
      inflation: 0,
      expectedReturn: 0,
      existingSavings: 0,
    });
    expect(r.mode).toBe("sip");
    expect(r.requiredMonthly).toBe(10000);
  });

  it("savings already enough", () => {
    const r = calculateVacation({
      travel: 50000,
      stay: 0,
      other: 0,
      months: 6,
      inflation: 5,
      expectedReturn: 6,
      existingSavings: 100000,
    });
    expect(r.fullyFunded).toBe(true);
    expect(r.requiredMonthly).toBe(0);
    expect(r.lumpsumToday).toBe(0);
  });

  it("guards zero months and NaN", () => {
    const r = calculateVacation({
      travel: NaN,
      stay: 10000,
      other: -5,
      months: 0,
      inflation: 6,
      expectedReturn: 6,
      existingSavings: 0,
    });
    expect(r.costToday).toBe(10000);
    expect(r.requiredMonthly).toBe(0);
    expect(r.path).toHaveLength(1);
  });
});
