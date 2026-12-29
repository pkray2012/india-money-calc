import { describe, expect, it } from "vitest";
import {
  DICGC_LIMIT,
  dicgcSplit,
  ladderAmounts,
  maxInsuredPrincipal,
  suggestFd,
  type FdOptionRate,
} from "../src/calc/fdSuggestion.js";

// Mocked rates: never the real data, so the tests do not change when banks do.
const bank = (slug: string, rate: number, type = "private"): FdOptionRate => ({
  slug,
  name: `${slug.toUpperCase()} Bank`,
  shortName: slug.toUpperCase(),
  type,
  rate,
  lastVerified: "2026-10-21",
  sourceUrl: "https://example.bank.in/rates",
});
const BANKS = [bank("b", 7.5), bank("a", 8.0), bank("c", 7.25), bank("d", 6.5, "psu")];
const LADDER = { 1: [bank("a", 7.0), bank("b", 6.9)], 2: [bank("a", 8.0), bank("b", 7.5)], 3: [bank("b", 7.8), bank("c", 7.2)] };

describe("DICGC split", () => {
  it("keeps each part within ₹5 lakh including interest at maturity", () => {
    const cap = maxInsuredPrincipal(8, 2);
    const maturity = cap * Math.pow(1 + 0.08 / 4, 8);
    expect(maturity).toBeLessThanOrEqual(DICGC_LIMIT);
    expect((cap + 1000) * Math.pow(1 + 0.08 / 4, 8)).toBeGreaterThan(DICGC_LIMIT);
  });

  it("does not split exactly ₹5 lakh at 0%, but does once interest pushes it over", () => {
    expect(dicgcSplit(500000, [bank("z", 0)], 2).parts).toHaveLength(1);
    const r = suggestFd({ amount: 500000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS });
    expect(r.needsSplit).toBe(true);
    expect(r.split!.parts.length).toBe(2);
    expect(r.split!.uninsured).toBe(0);
  });

  it("does not split an amount whose maturity stays within the cover", () => {
    const r = suggestFd({ amount: 400000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS });
    expect(r.needsSplit).toBe(false);
    expect(r.split).toBeNull();
  });

  it("splits just above the limit", () => {
    const r = suggestFd({ amount: 500001, years: 1, senior: false, payout: "maturity", slabRate: 0, needEarly: false, banks: BANKS });
    expect(r.split!.principal).toBe(500001);
  });

  it("fills the highest-rate banks first and adds up to the amount (₹10 lakh example)", () => {
    const r = suggestFd({ amount: 1000000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS });
    const split = r.split!;
    expect(split.parts.map((p) => p.bank.slug)).toEqual(["a", "b", "c"]);
    expect(split.principal).toBe(1000000);
    expect(split.uninsured).toBe(0);
    for (const p of split.parts) expect(p.maturity).toBeLessThanOrEqual(DICGC_LIMIT);
    expect(r.allInOne!.uninsured).toBeGreaterThan(0);
    expect(r.top[0].bank.slug).toBe("a");
    // Post-tax at 30% + 4% cess
    expect(split.postTaxInterest).toBeCloseTo(split.interest * (1 - 0.312), -1);
  });

  it("flags TDS per bank against ₹50,000, and ₹1,00,000 for seniors", () => {
    const young = suggestFd({ amount: 1000000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS });
    expect(young.allInOne!.parts[0].tdsLikely).toBe(true); // ~₹82k a year in one bank
    expect(young.split!.parts.every((p) => !p.tdsLikely)).toBe(true);
    const senior = suggestFd({ amount: 1000000, years: 2, senior: true, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS });
    expect(senior.tdsThreshold).toBe(100000);
    expect(senior.allInOne!.parts[0].tdsLikely).toBe(false);
  });

  it("marks the rest uninsured when there are not enough banks", () => {
    const r = suggestFd({ amount: 3000000, years: 2, senior: false, payout: "maturity", slabRate: 0, needEarly: false, banks: BANKS.slice(0, 2) });
    expect(r.splitShort).toBe(true);
    expect(r.split!.principal).toBe(3000000);
    expect(r.split!.uninsured).toBeGreaterThan(0);
  });
});

describe("FD ladder", () => {
  it("rung amounts add up to the input", () => {
    expect(ladderAmounts(1000000, 3).reduce((s, v) => s + v, 0)).toBe(1000000);
    expect(ladderAmounts(1000001, 4).reduce((s, v) => s + v, 0)).toBe(1000001);
    expect(ladderAmounts(1000000, 3)).toEqual([333333, 333333, 333334]);
  });

  it("builds a 1/2/3-year ladder when money may be needed early, one bank per rung", () => {
    const r = suggestFd({ amount: 900000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: true, banks: BANKS, ladderRates: LADDER });
    expect(r.ladder!.parts.map((p) => p.years)).toEqual([1, 2, 3]);
    expect(r.ladder!.principal).toBe(900000);
    expect(new Set(r.ladder!.parts.map((p) => p.bank.slug)).size).toBe(3);
  });

  it("has no ladder when not needed and the amount is small", () => {
    const r = suggestFd({ amount: 300000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS, ladderRates: LADDER });
    expect(r.ladder).toBeNull();
  });
});

describe("payout FDs", () => {
  it("returns the deposit at maturity and pays interest each month", () => {
    const r = suggestFd({ amount: 400000, years: 1, senior: false, payout: "monthly", slabRate: 0, needEarly: false, banks: [bank("a", 7.2)] });
    expect(r.top[0].maturity).toBeCloseTo(400000 + r.top[0].interest, 0);
    expect(r.top[0].payoutPerPeriod).toBeCloseTo(2400, 0);
  });

  it("handles no banks and zero amount", () => {
    expect(suggestFd({ amount: 0, years: 1, senior: false, payout: "maturity", slabRate: 0, needEarly: false, banks: BANKS }).top).toEqual([]);
    expect(suggestFd({ amount: 100000, years: 1, senior: false, payout: "maturity", slabRate: 0, needEarly: false, banks: [] }).allInOne).toBeNull();
  });
});

describe("company FDs", () => {
  it("can top the list but are never part of the insured split", () => {
    const company = bank("nbfc", 9.0, "company");
    const r = suggestFd({ amount: 1000000, years: 2, senior: false, payout: "maturity", slabRate: 30, needEarly: false, banks: BANKS, govtOptions: [company] });
    expect(r.top[0].bank.slug).toBe("nbfc");
    expect(r.allInOne!.parts[0].bank.slug).toBe("a");
    expect(r.split!.parts.some((p) => p.bank.slug === "nbfc")).toBe(false);
  });
});

