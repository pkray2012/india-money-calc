import { describe, expect, it } from "vitest";
import { addMonthsIso, calculateXirr, monthlySipFlows, parseIsoDay, xnpv } from "../src/calc/xirr.js";

function npvAt(ratePct: number, flows: { date: string; amount: number }[]) {
  const d0 = Math.min(...flows.map((f) => parseIsoDay(f.date)!));
  return xnpv(
    ratePct / 100,
    flows.map((f) => ({ t: (parseIsoDay(f.date)! - d0) / 365, amount: f.amount })),
  );
}

describe("calculateXirr", () => {
  it("reference: ₹10,000 on 2024-01-01 to ₹11,000 on 2025-01-01 (366 days)", () => {
    const r = calculateXirr([
      { date: "2024-01-01", amount: -10000 },
      { date: "2025-01-01", amount: 11000 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.days).toBe(366);
    // 1.1^(365/366) - 1 = 9.9714...%
    expect(r.xirr).toBeCloseTo((Math.pow(1.1, 365 / 366) - 1) * 100, 6);
    expect(r.xirr).toBeCloseTo(9.9714, 3);
    expect(r.absoluteReturn).toBeCloseTo(10, 10);
    expect(r.gain).toBe(1000);
  });

  it("exactly 365 days gives exactly 10%", () => {
    const r = calculateXirr([
      { date: "2023-01-01", amount: -10000 },
      { date: "2024-01-01", amount: 11000 },
    ]);
    expect(r.xirr).toBeCloseTo(10, 8);
  });

  it("multi-flow: NPV at the result is zero", () => {
    const flows = [
      { date: "2022-03-15", amount: -50000 },
      { date: "2022-09-01", amount: -20000 },
      { date: "2023-02-10", amount: 15000 },
      { date: "2023-07-31", amount: -30000 },
      { date: "2024-11-20", amount: 112000 },
    ];
    const r = calculateXirr(flows);
    expect(r.ok).toBe(true);
    expect(Math.abs(npvAt(r.xirr, flows))).toBeLessThan(0.01);
    expect(r.totalInvested).toBe(100000);
    expect(r.totalReceived).toBe(127000);
  });

  it("a monthly SIP grown at 1% a month has an XIRR near 12.68% (the effective rate)", () => {
    // 12 instalments of 10,000 compounding at 1%/month to one month after the last.
    let value = 0;
    for (let k = 0; k < 12; k++) value = (value + 10000) * 1.01;
    const flows = monthlySipFlows({ amount: 10000, startDate: "2025-01-01", months: 12, currentValue: value });
    expect(flows).toHaveLength(13);
    expect(flows[12].date).toBe("2026-01-01");
    const r = calculateXirr(flows);
    expect(r.ok).toBe(true);
    // Months are not equal in days, so allow a little slack around 12.68%.
    expect(r.xirr).toBeGreaterThan(12.3);
    expect(r.xirr).toBeLessThan(13.1);
    expect(Math.abs(npvAt(r.xirr, flows))).toBeLessThan(0.01);
  });

  it("handles losses and order of entry", () => {
    const r = calculateXirr([
      { date: "2025-06-01", amount: 8000 },
      { date: "2024-06-01", amount: -10000 },
    ]);
    expect(r.ok).toBe(true);
    expect(r.xirr).toBeCloseTo((Math.pow(0.8, 365 / 365) - 1) * 100, 6);
    expect(r.absoluteReturn).toBeCloseTo(-20, 10);
  });

  it("handles a near-total loss and a very large gain", () => {
    const loss = calculateXirr([
      { date: "2020-01-01", amount: -100000 },
      { date: "2025-01-01", amount: 1 },
    ]);
    expect(loss.ok).toBe(true);
    expect(loss.xirr).toBeLessThan(-80);
    const gain = calculateXirr([
      { date: "2025-01-01", amount: -1000 },
      { date: "2025-07-01", amount: 2000 },
    ]);
    expect(gain.ok).toBe(true);
    expect(gain.xirr).toBeCloseTo((Math.pow(2, 365 / 181) - 1) * 100, 4);
    // 5x in a month annualises beyond any meaningful figure: reported, not NaN.
    const absurd = calculateXirr([
      { date: "2025-01-01", amount: -1000 },
      { date: "2025-02-01", amount: 5000 },
    ]);
    expect(Number.isFinite(absurd.xirr)).toBe(true);
  });

  it("fails gracefully with no solution", () => {
    expect(calculateXirr([]).ok).toBe(false);
    expect(calculateXirr([{ date: "2024-01-01", amount: -1000 }]).ok).toBe(false);
    const allOut = calculateXirr([
      { date: "2024-01-01", amount: -1000 },
      { date: "2024-06-01", amount: -1000 },
    ]);
    expect(allOut.ok).toBe(false);
    expect(allOut.reason).toMatch(/current value/);
    const sameDay = calculateXirr([
      { date: "2024-01-01", amount: -1000 },
      { date: "2024-01-01", amount: 1100 },
    ]);
    expect(sameDay.ok).toBe(false);
    const badDates = calculateXirr([
      { date: "2024-02-30", amount: -1000 },
      { date: "not a date", amount: 1100 },
    ]);
    expect(badDates.ok).toBe(false);
    for (const r of [allOut, sameDay, badDates]) expect(Number.isFinite(r.xirr)).toBe(true);
  });

  it("zero gain is a 0% XIRR", () => {
    const r = calculateXirr([
      { date: "2024-01-01", amount: -5000 },
      { date: "2024-07-01", amount: -5000 },
      { date: "2025-01-01", amount: 10000 },
    ]);
    expect(r.xirr).toBeCloseTo(0, 6);
  });
});

describe("date helpers", () => {
  it("adds months and clamps to month end", () => {
    expect(addMonthsIso("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonthsIso("2023-01-31", 1)).toBe("2023-02-28");
    expect(addMonthsIso("2024-11-15", 3)).toBe("2025-02-15");
    expect(addMonthsIso("2024-01-31", 2)).toBe("2024-03-31");
  });

  it("rejects impossible dates", () => {
    expect(parseIsoDay("2024-02-29")).not.toBeNull();
    expect(parseIsoDay("2023-02-29")).toBeNull();
    expect(parseIsoDay("2024-13-01")).toBeNull();
    expect(parseIsoDay("")).toBeNull();
  });

  it("monthlySipFlows guards bad input", () => {
    expect(monthlySipFlows({ amount: 1000, startDate: "bad", months: 12, currentValue: 1 })).toEqual([]);
    expect(monthlySipFlows({ amount: 1000, startDate: "2024-01-01", months: 0, currentValue: 1 })).toEqual([]);
    const f = monthlySipFlows({ amount: 1000, startDate: "2024-01-01", months: 3, currentValue: 3100, valuationDate: "2024-12-31" });
    expect(f.map((x) => x.amount)).toEqual([-1000, -1000, -1000, 3100]);
    expect(f[3].date).toBe("2024-12-31");
  });
});
