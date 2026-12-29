import { describe, expect, it } from "vitest";
import {
  allocateNewMoney,
  calculateAssetAllocation,
  calculateBrokerage,
  calculateDividendYield,
  calculateMutualFundReturns,
  calculateStockReturn,
  hundredMinusAge,
  type BrokerageInput,
} from "../src/calc/investing.js";
import { CAPITAL_GAINS_RULES } from "../src/rules/tax-rules.js";
import { SEBI_TURNOVER_FEE, STAMP_DUTY, STT, GST_ON_BROKING } from "../src/rules/trading-charges.js";

const mfBase = {
  mode: "amount" as const,
  amountInvested: 100000,
  units: 0,
  purchaseNav: 50,
  currentNav: 75,
  holdingMonths: 36,
  exitLoadPercent: 0,
  fundType: "equity" as const,
  slabRatePercent: 30,
};

describe("mutual fund returns", () => {
  it("works out units, value, gain and CAGR from the amount invested", () => {
    const r = calculateMutualFundReturns(mfBase);
    expect(r.units).toBe(2000);
    expect(r.currentValue).toBe(150000);
    expect(r.gain).toBe(50000);
    expect(r.absoluteReturnPercent).toBe(50);
    // 1.5^(1/3) - 1 = 14.4714%
    expect(r.cagrPercent).toBeCloseTo(14.47, 2);
    // Equity LTCG under the annual exemption: no tax.
    expect(r.tax.gainType).toBe("LTCG");
    expect(r.tax.totalTax).toBe(0);
    expect(r.postTaxValue).toBe(150000);
  });

  it("taxes equity LTCG above the exemption using the existing rules", () => {
    const r = calculateMutualFundReturns({ ...mfBase, amountInvested: 500000, purchaseNav: 10, currentNav: 20, holdingMonths: 24 });
    expect(r.gain).toBe(500000);
    expect(CAPITAL_GAINS_RULES.equity.annualExemptionLimit).toBe(125000);
    // (5,00,000 - 1,25,000) x 12.5% = 46,875; cess 4% = 1,875
    expect(r.tax.taxBeforeCess).toBe(46875);
    expect(r.tax.totalTax).toBe(48750);
    expect(r.postTaxValue).toBe(951250);
  });

  it("applies the exit load and short-term tax when given units", () => {
    const r = calculateMutualFundReturns({
      ...mfBase,
      mode: "units",
      units: 1000,
      purchaseNav: 100,
      currentNav: 120,
      holdingMonths: 6,
      exitLoadPercent: 1,
    });
    expect(r.invested).toBe(100000);
    expect(r.exitLoad).toBe(1200);
    expect(r.redemptionValue).toBe(118800);
    expect(r.gain).toBe(18800);
    expect(r.absoluteReturnPercent).toBe(18.8);
    // 1.188^2 - 1 = 41.1344%
    expect(r.cagrPercent).toBeCloseTo(41.13, 2);
    expect(r.tax.gainType).toBe("STCG");
    // 18,800 x 20% = 3,760 + 4% cess (150) = 3,910
    expect(r.tax.totalTax).toBe(3910);
  });

  it("taxes a debt fund at the slab rate whatever the holding period", () => {
    const r = calculateMutualFundReturns({ ...mfBase, fundType: "debt", purchaseNav: 10, currentNav: 12 });
    expect(r.gain).toBe(20000);
    expect(r.tax.gainType).toBe("STCG");
    expect(r.tax.totalTax).toBe(6240);
  });

  it("returns no tax on a loss and no CAGR for a zero period", () => {
    const loss = calculateMutualFundReturns({ ...mfBase, currentNav: 40 });
    expect(loss.gain).toBe(-20000);
    expect(loss.tax.totalTax).toBe(0);
    const zero = calculateMutualFundReturns({ ...mfBase, holdingMonths: 0 });
    expect(zero.cagrPercent).toBeNull();
  });
});

describe("stock return", () => {
  const base = {
    buyPrice: 100,
    sellPrice: 150,
    quantity: 100,
    dividends: 500,
    holdingMonths: 24,
    buyCharges: 20,
    sellCharges: 30,
  };

  it("splits total return into price and dividend parts", () => {
    const r = calculateStockReturn(base);
    expect(r.cost).toBe(10020);
    expect(r.proceeds).toBe(14970);
    expect(r.priceReturn).toBe(4950);
    expect(r.dividendReturn).toBe(500);
    expect(r.totalReturn).toBe(5450);
    expect(r.priceReturnPercent).toBe(49.4);
    expect(r.dividendReturnPercent).toBe(4.99);
    expect(r.totalReturnPercent).toBe(54.39);
    // sqrt(15,470 / 10,020) - 1 = 24.25%
    expect(r.cagrPercent).toBeCloseTo((Math.sqrt(15470 / 10020) - 1) * 100, 2);
  });

  it("handles a loss, no charges and a zero period", () => {
    const r = calculateStockReturn({ ...base, sellPrice: 80, dividends: 0, buyCharges: 0, sellCharges: 0, holdingMonths: 0 });
    expect(r.totalReturn).toBe(-2000);
    expect(r.totalReturnPercent).toBe(-20);
    expect(r.cagrPercent).toBeNull();
  });
});

describe("dividend yield", () => {
  it("yield from dividend per share and the income on an investment", () => {
    const r = calculateDividendYield({
      mode: "perShare",
      dividendPerShare: 10,
      totalDividends: 0,
      sharesHeld: 0,
      sharePrice: 500,
      investment: 100000,
    });
    expect(r.yieldPercent).toBe(2);
    expect(r.annualIncome).toBe(2000);
    expect(r.monthlyIncome).toBe(166.67);
    expect(r.wholeShares).toBe(200);
    expect(r.wholeShareIncome).toBe(2000);
  });

  it("yield from total dividends and shares held; zero price is safe", () => {
    const r = calculateDividendYield({
      mode: "total",
      dividendPerShare: 0,
      totalDividends: 1500,
      sharesHeld: 100,
      sharePrice: 300,
      investment: 1000,
    });
    expect(r.dividendPerShare).toBe(15);
    expect(r.yieldPercent).toBe(5);
    expect(r.wholeShares).toBe(3);
    const z = calculateDividendYield({ ...r, mode: "perShare", dividendPerShare: 5, totalDividends: 0, sharesHeld: 0, sharePrice: 0, investment: 1000 });
    expect(z.yieldPercent).toBe(0);
    expect(z.annualIncome).toBe(0);
  });
});

describe("asset allocation", () => {
  const input = {
    holdings: { equity: 700000, debt: 200000, gold: 50000, cash: 50000 },
    targetPercent: { equity: 60, debt: 30, gold: 5, cash: 5 },
    newMoney: 50000,
  };

  it("100 minus age, kept within 0 to 100", () => {
    expect(hundredMinusAge(35)).toBe(65);
    expect(hundredMinusAge(120)).toBe(0);
    expect(hundredMinusAge(-5)).toBe(100);
  });

  it("current mix, target amounts and buy/sell to rebalance", () => {
    const r = calculateAssetAllocation(input);
    expect(r.total).toBe(1000000);
    expect(r.rows.map((x) => x.currentPercent)).toEqual([70, 20, 5, 5]);
    expect(r.rows.map((x) => x.targetAmount)).toEqual([600000, 300000, 50000, 50000]);
    expect(r.rows.map((x) => x.change)).toEqual([-100000, 100000, 0, 0]);
    expect(r.amountToMove).toBe(100000);
    // Equity is 7 lakh; at 60% that needs a total of 11,66,666.67
    expect(r.newMoneyNeededForFullRebalance).toBeCloseTo(166666.67, 2);
  });

  it("new money goes to the most under-weight class first", () => {
    const r = calculateAssetAllocation(input);
    expect(r.rows.map((x) => x.newMoneyAdd)).toEqual([0, 50000, 0, 0]);
    expect(r.newMoneyFullyRebalances).toBe(false);
  });

  it("water-fills across classes once they meet", () => {
    const adds = allocateNewMoney([700000, 200000, 50000, 50000], [60, 30, 5, 5], 120000);
    expect(adds[0]).toBeCloseTo(0, 6);
    expect(adds[1]).toBeCloseTo(115000, 6);
    expect(adds[2]).toBeCloseTo(2500, 6);
    expect(adds[3]).toBeCloseTo(2500, 6);
  });

  it("enough new money reaches the target exactly, the rest split by target", () => {
    const r = calculateAssetAllocation({ ...input, newMoney: 266666.67 });
    expect(r.newMoneyFullyRebalances).toBe(true);
    expect(r.rows.map((x) => Math.round(x.afterNewMoneyPercent))).toEqual([60, 30, 5, 5]);
    const sum = r.rows.reduce((s, x) => s + x.newMoneyAdd, 0);
    expect(sum).toBeCloseTo(266666.67, 1);
  });

  it("zero holdings and zero new money are safe", () => {
    const r = calculateAssetAllocation({
      holdings: { equity: 0, debt: 0, gold: 0, cash: 0 },
      targetPercent: { equity: 50, debt: 50, gold: 0, cash: 0 },
      newMoney: 0,
    });
    expect(r.total).toBe(0);
    expect(r.rows.every((x) => x.currentPercent === 0 && x.newMoneyAdd === 0)).toBe(true);
  });
});

describe("trading charges data", () => {
  it("matches the official figures read on 2026-10-21", () => {
    expect(STT.delivery.buyPercent).toBe(0.1);
    expect(STT.delivery.sellPercent).toBe(0.1);
    expect(STT.intraday.sellPercent).toBe(0.025);
    expect(STT.futures.sellPercent).toBe(0.05);
    expect(STT.options.sellPercent).toBe(0.15);
    expect(STAMP_DUTY.deliveryPercent).toBe(0.015);
    expect(STAMP_DUTY.intradayPercent).toBe(0.003);
    expect(STAMP_DUTY.futuresPercent).toBe(0.002);
    expect(STAMP_DUTY.optionsPercent).toBe(0.003);
    expect(SEBI_TURNOVER_FEE.percentOfTurnover).toBe(0.0001);
    expect(GST_ON_BROKING.ratePercent).toBe(18);
  });
});

describe("brokerage calculator", () => {
  const base: BrokerageInput = {
    segment: "delivery",
    buyPrice: 1000,
    sellPrice: 1100,
    quantity: 100,
    brokerageType: "flat",
    flatPerOrder: 20,
    brokeragePercent: 0,
    capPerOrder: 0,
    exchangeChargePerLakh: 3,
    otherCharges: 0,
  };

  it("delivery trade: every charge by hand", () => {
    const r = calculateBrokerage(base);
    expect(r.turnover).toBe(210000);
    expect(r.brokerage).toBe(40);
    expect(r.stt).toBe(210); // 0.1% of 1,00,000 + 0.1% of 1,10,000
    expect(r.exchangeCharges).toBe(6.3); // 2.1 lakh x ₹3
    expect(r.sebiFee).toBe(0.21); // ₹10 per crore
    expect(r.stampDuty).toBe(15); // 0.015% of the buy value
    expect(r.gst).toBe(8.37); // 18% of (40 + 6.3 + 0.21)
    expect(r.totalCharges).toBe(279.88);
    expect(r.grossPnl).toBe(10000);
    expect(r.netPnl).toBe(9720.12);
    expect(r.breakEvenMove).toBe(2.8);
  });

  it("options: STT on the sell premium, stamp duty on the buy premium", () => {
    const r = calculateBrokerage({ ...base, segment: "options", buyPrice: 100, sellPrice: 120, quantity: 75, exchangeChargePerLakh: 0 });
    expect(r.stt).toBe(13.5);
    expect(r.stampDuty).toBe(0.23); // 0.003% of 7,500 = 0.225
    expect(r.totalCharges).toBe(60.94);
  });

  it("intraday with % brokerage and a cap per order", () => {
    const r = calculateBrokerage({
      ...base,
      segment: "intraday",
      buyPrice: 500,
      sellPrice: 505,
      quantity: 1000,
      brokerageType: "percent",
      brokeragePercent: 0.03,
      capPerOrder: 20,
      exchangeChargePerLakh: 0,
    });
    expect(r.brokerage).toBe(40);
    expect(r.stt).toBe(126.25); // 0.025% of 5,05,000, sell side only
    expect(r.stampDuty).toBe(15); // 0.003% of 5,00,000
  });

  it("percent brokerage with no cap, futures STT, zero quantity", () => {
    const r = calculateBrokerage({ ...base, brokerageType: "percent", brokeragePercent: 0.1, capPerOrder: 0 });
    expect(r.brokerage).toBe(210);
    const f = calculateBrokerage({ ...base, segment: "futures" });
    expect(f.stt).toBe(55); // 0.05% of 1,10,000
    expect(f.stampDuty).toBe(2); // 0.002% of 1,00,000
    const z = calculateBrokerage({ ...base, quantity: 0 });
    expect(z.totalCharges).toBe(0);
    expect(z.breakEvenMove).toBe(0);
  });
});

describe("STT on exercised options", () => {
  it("is 0.15% of intrinsic value from 1 April 2026, up from 0.125%", async () => {
    const { STT } = await import("../src/rules/trading-charges.js");
    expect(STT.optionExercisedPercent).toBe(0.15);
    expect(STT.optionExercisedPreviousPercent).toBe(0.125);
    expect(STT.optionExercisedSince).toBe("2026-04-01");
  });
});
