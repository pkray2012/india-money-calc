import { describe, expect, it } from "vitest";
import { buyMore, calculateStockAverage, sharesForTargetAverage, valueHolding } from "../src/calc/stockAverage.js";

describe("stock average", () => {
  it("weights the average by quantity", () => {
    const r = calculateStockAverage([
      { price: 500, quantity: 100 },
      { price: 440, quantity: 50 },
    ]);
    expect(r.totalShares).toBe(150);
    expect(r.totalCost).toBe(72000);
    expect(r.averagePrice).toBe(480);
    expect(r.validPurchases).toBe(2);
  });

  it("skips rows with no price or quantity and survives an empty list", () => {
    expect(calculateStockAverage([{ price: 0, quantity: 10 }, { price: 100, quantity: 0 }, { price: NaN, quantity: 5 }])).toEqual({
      validPurchases: 0,
      totalShares: 0,
      totalCost: 0,
      averagePrice: 0,
    });
    const r = calculateStockAverage([{ price: 100, quantity: 10 }, { price: 0, quantity: 5 }]);
    expect(r.averagePrice).toBe(100);
  });

  it("values the holding and the unrealised loss", () => {
    const v = valueHolding(150, 72000, 400);
    expect(v.currentValue).toBe(60000);
    expect(v.profitLoss).toBe(-12000);
    expect(v.profitLossPercent).toBe(-16.67);
  });

  it("averages down when buying more below the average", () => {
    const h = calculateStockAverage([{ price: 500, quantity: 100 }, { price: 440, quantity: 50 }]);
    const r = buyMore(h, 400, 50);
    expect(r.newTotalShares).toBe(200);
    expect(r.newTotalCost).toBe(92000);
    expect(r.newAveragePrice).toBe(460);
    expect(r.averageChange).toBe(-20);
    expect(r.additionalCost).toBe(20000);
  });

  it("finds the shares needed to reach a target average", () => {
    const h = calculateStockAverage([{ price: 500, quantity: 100 }, { price: 440, quantity: 50 }]);
    // n = 150 x (480 - 450) / (450 - 400) = 90
    const r = sharesForTargetAverage(h, 400, 450);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sharesToBuy).toBe(90);
      expect(r.newAveragePrice).toBe(450);
      expect(r.additionalCost).toBe(36000);
    }
  });

  it("rounds a fractional answer up so the target is met", () => {
    const h = calculateStockAverage([{ price: 100, quantity: 10 }]);
    // n = 10 x (100 - 95) / (95 - 87) = 6.25 -> 7
    const r = sharesForTargetAverage(h, 87, 95);
    expect(r.ok && r.sharesToBuy).toBe(7);
    expect(r.ok && r.newAveragePrice).toBeLessThanOrEqual(95);
  });

  it("works for averaging up", () => {
    const h = calculateStockAverage([{ price: 100, quantity: 10 }]);
    const r = sharesForTargetAverage(h, 150, 120);
    // n = 10 x (100 - 120) / (120 - 150) = 6.67 -> 7
    expect(r.ok && r.sharesToBuy).toBe(7);
  });

  it("refuses targets that cannot be reached", () => {
    const h = calculateStockAverage([{ price: 500, quantity: 100 }]);
    expect(sharesForTargetAverage(h, 400, 380)).toEqual({ ok: false, reason: "target-out-of-reach" });
    expect(sharesForTargetAverage(h, 400, 520)).toEqual({ ok: false, reason: "target-out-of-reach" });
    expect(sharesForTargetAverage(h, 400, 400)).toEqual({ ok: false, reason: "price-equals-target" });
    expect(sharesForTargetAverage(calculateStockAverage([]), 400, 450)).toEqual({ ok: false, reason: "no-holding" });
  });
});
