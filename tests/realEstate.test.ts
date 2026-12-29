import { describe, expect, it } from "vitest";
import type { LoanRateRecord } from "../src/types/rate-records.js";
import { STAMP_DUTY_STATES, stampDutyMajorStatesComplete, stampDutyStateById, stampDutyStateComplete } from "../src/rules/stamp-duty.js";
import { rbiMaxLtvPercent } from "../src/calc/goalPlanning.js";
import {
  calculatePropertyAffordability,
  calculateRentalYield,
  calculateStampDuty,
  calculateStateStampDuty,
  lowestHomeLoanRate,
  maxPriceByLtv,
} from "../src/calc/realEstate.js";

describe("calculateStampDuty", () => {
  it("applies duty, surcharge and a capped registration fee", () => {
    const r = calculateStampDuty({
      agreementValue: 50_00_000,
      stampDutyPercent: 6,
      surchargePercent: 1,
      registrationPercent: 1,
      registrationCap: 30_000,
    });
    expect(r.dutiableValue).toBe(50_00_000);
    expect(r.usesGuidelineValue).toBe(false);
    expect(r.stampDuty).toBe(3_00_000);
    expect(r.surcharge).toBe(50_000);
    expect(r.registrationFee).toBe(30_000);
    expect(r.registrationCapped).toBe(true);
    expect(r.total).toBe(3_80_000);
    expect(r.totalPercentOfPrice).toBe(7.6);
    expect(r.totalCost).toBe(53_80_000);
  });

  it("uses the guideline value when it is higher, but % stays on the agreement price", () => {
    const r = calculateStampDuty({
      agreementValue: 50_00_000,
      guidelineValue: 60_00_000,
      stampDutyPercent: 6,
      surchargePercent: 1,
      registrationPercent: 1,
      registrationCap: 30_000,
    });
    expect(r.usesGuidelineValue).toBe(true);
    expect(r.dutiableValue).toBe(60_00_000);
    expect(r.stampDuty).toBe(3_60_000);
    expect(r.surcharge).toBe(60_000);
    expect(r.registrationFee).toBe(30_000);
    expect(r.total).toBe(4_50_000);
    expect(r.totalPercentOfPrice).toBe(9);
  });

  it("ignores a lower guideline value and a zero cap", () => {
    const r = calculateStampDuty({
      agreementValue: 40_00_000,
      guidelineValue: 30_00_000,
      stampDutyPercent: 5,
      registrationPercent: 1,
      registrationCap: 0,
    });
    expect(r.dutiableValue).toBe(40_00_000);
    expect(r.registrationFee).toBe(40_000);
    expect(r.registrationCapped).toBe(false);
    expect(r.total).toBe(2_40_000);
    expect(r.totalPercentOfPrice).toBe(6);
  });

  it("is safe at zero and with bad input", () => {
    const r = calculateStampDuty({ agreementValue: 0, stampDutyPercent: 6, registrationPercent: 1 });
    expect(r.total).toBe(0);
    expect(r.totalPercentOfPrice).toBe(0);
    const bad = calculateStampDuty({
      agreementValue: Number.NaN,
      stampDutyPercent: -5,
      registrationPercent: Number.POSITIVE_INFINITY,
    });
    expect(bad.total).toBe(0);
  });
});

describe("stamp duty state data", () => {
  it("every listed state carries official sources with check dates", () => {
    for (const s of STAMP_DUTY_STATES) {
      expect(s.sources.length, s.id).toBeGreaterThan(0);
      for (const src of s.sources) {
        expect(src.url).toMatch(/^https:\/\/[^/]*(gov\.in|nic\.in)\//);
        expect(src.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      expect(stampDutyStateById(s.id)).toBe(s);
    }
    expect(stampDutyStateById("not-a-state")).toBeUndefined();
  });

  it("never gives women and men together a rate the state does not state", () => {
    for (const id of ["maharashtra", "delhi"]) {
      const s = stampDutyStateById(id)!;
      for (const loc of s.locations) expect(s.stampDuty({ location: loc.id, ownership: "mixed", value: 5e6 }), id).toBeNull();
    }
  });

  it("marks only the states confirmed on the official page or Act as verified", () => {
    const verified = STAMP_DUTY_STATES.filter((s) => s.verified).map((s) => s.id).sort();
    expect(verified).toEqual(["delhi", "gujarat", "maharashtra", "uttar-pradesh"]);
    for (const s of STAMP_DUTY_STATES.filter((x) => !x.verified)) {
      for (const src of s.sources) expect(src.readBy, s.id).toBe("brief");
    }
  });

  it("Delhi tells buyers above ₹25 lakh to check with the Sub-Registrar", () => {
    expect(stampDutyStateById("delhi")!.notes).toContain("Check with the Sub-Registrar for properties above ₹25 lakh.");
  });

  it("is not complete until all eight big states have both rates", () => {
    // Karnataka's stamp duty is not verified yet.
    expect(stampDutyStateComplete(stampDutyStateById("karnataka")!)).toBe(false);
    expect(stampDutyMajorStatesComplete()).toBe(false);
  });
});

describe("calculateStateStampDuty", () => {
  const at = (id: string, o: Partial<Parameters<typeof calculateStateStampDuty>[0]> = {}) =>
    calculateStateStampDuty({
      record: stampDutyStateById(id)!,
      location: stampDutyStateById(id)!.locations[0].id,
      ownership: "man",
      agreementValue: 50_00_000,
      ...o,
    });

  it("Telangana: 5.5% + 1.5% transfer + 0.5% fee, or 5.5% + 2% fee in a Gram Panchayat (7.5% both)", () => {
    const town = at("telangana");
    expect(town.lines.map((l) => [l.key, l.amount])).toEqual([["stamp", 2_75_000], ["transfer", 75_000], ["registration", 25_000]]);
    expect(town.totalPercentOfPrice).toBe(7.5);
    const gp = at("telangana", { location: "gram-panchayat" });
    expect(gp.lines.map((l) => l.key)).toEqual(["stamp", "registration"]);
    expect(gp.totalPercentOfPrice).toBe(7.5);
  });

  it("Maharashtra: 5% / 4% in a Gram Panchayat, women 1 point less, fee capped at ₹30,000", () => {
    expect(at("maharashtra", { cessApplies: false }).lines[0].amount).toBe(2_50_000);
    expect(at("maharashtra", { location: "gram-panchayat" }).lines[0].amount).toBe(2_00_000);
    expect(at("maharashtra", { ownership: "all-women" }).lines[0].amount).toBe(2_00_000);
    expect(at("maharashtra").lines.find((l) => l.key === "registration")!.amount).toBe(30_000);
    expect(at("maharashtra", { agreementValue: 20_00_000 }).lines.find((l) => l.key === "registration")!.amount).toBe(20_000);
  });

  it("asks for an unverified rate instead of counting it as 0", () => {
    const mixed = at("delhi", { ownership: "mixed" });
    expect(mixed.missing).toEqual(["stamp"]);
    expect(mixed.lines.some((l) => l.key === "stamp")).toBe(false);
    const typed = at("delhi", { ownership: "mixed", entered: { stamp: 5 } });
    expect(typed.missing).toEqual([]);
    expect(typed.lines[0]).toMatchObject({ key: "stamp", percent: 5, entered: true });
    expect(at("karnataka").missing).toEqual(["stamp"]);
    expect(at("maharashtra", { cessApplies: true }).missing).toEqual(["cess"]);
  });

  it("Delhi: 6% / 4% for women, 1% fee plus the ₹100 pasting charge", () => {
    expect(at("delhi").total).toBe(3_00_000 + 50_000 + 100);
    expect(at("delhi", { ownership: "sole-woman" }).total).toBe(2_00_000 + 50_000 + 100);
  });

  it("Tamil Nadu: fee 1% only when every buyer is a woman and the value is up to ₹10 lakh", () => {
    const fee = (o: Partial<Parameters<typeof calculateStateStampDuty>[0]>) =>
      at("tamil-nadu", o).lines.find((l) => l.key === "registration")!.percent;
    expect(fee({ ownership: "all-women", agreementValue: 10_00_000 })).toBe(1);
    expect(fee({ ownership: "all-women", agreementValue: 10_00_001 })).toBe(2);
    expect(fee({ ownership: "mixed", agreementValue: 8_00_000 })).toBe(2);
  });

  it("West Bengal: 1% additional duty above ₹1 crore; fee at least ₹50", () => {
    expect(at("west-bengal", { agreementValue: 1_00_00_000 }).lines.some((l) => l.key === "additional")).toBe(false);
    expect(at("west-bengal", { agreementValue: 1_20_00_000 }).lines.find((l) => l.key === "additional")!.amount).toBe(1_20_000);
    expect(at("west-bengal", { location: "panchayat", agreementValue: 1_00_000 }).lines.find((l) => l.key === "registration")!.amount).toBe(1_000);
  });

  it("Gujarat and UP: above the value the fee was checked at, the user enters it", () => {
    expect(at("gujarat", { agreementValue: 1_00_00_000 }).missing).toEqual([]);
    expect(at("gujarat", { agreementValue: 1_10_00_000 }).missing).toEqual(["registration"]);
    expect(at("uttar-pradesh", { agreementValue: 1_60_00_000 }).missing).toEqual(["registration"]);
  });

  it("uses the guideline value when it is higher", () => {
    const r = at("uttar-pradesh", { location: "other", guidelineValue: 60_00_000 });
    expect(r.dutiableValue).toBe(60_00_000);
    expect(r.total).toBe(3_60_000);
  });

  it("Uttar Pradesh: 5% + 1% fee, plus 2% development duty in notified areas", () => {
    expect(at("uttar-pradesh", { location: "other" }).totalPercentOfPrice).toBe(6);
    const dev = at("uttar-pradesh", { location: "development" });
    expect(dev.lines.map((l) => [l.label, l.percent])).toEqual([
      ["Stamp duty", 5],
      ["Development stamp duty", 2],
      ["Registration fee", 1],
    ]);
    expect(dev.totalPercentOfPrice).toBe(8);
  });
});

describe("maxPriceByLtv", () => {
  it("stops at the ₹75 lakh loan boundary when the 75% tier cannot be reached", () => {
    // 90%: 2 cr (loan 1.8 cr, too big); 80%: 1 cr (loan 80 lakh, too big);
    // 75%: 80 lakh (loan 60 lakh, too small for that tier) -> boundary 75 lakh + 20 lakh.
    expect(maxPriceByLtv(20_00_000, 0)).toBe(95_00_000);
  });

  it("lands inside the 80% tier", () => {
    // 10 lakh / (1.05 - 0.8) = 40 lakh, loan 32 lakh.
    expect(maxPriceByLtv(10_00_000, 5)).toBeCloseTo(40_00_000, 0);
  });

  it("lands inside the 90% tier for small savings", () => {
    // 2 lakh / 0.1 = 20 lakh, loan 18 lakh.
    expect(maxPriceByLtv(2_00_000, 0)).toBeCloseTo(20_00_000, 0);
  });

  it("is 0 with no savings", () => {
    expect(maxPriceByLtv(0, 6)).toBe(0);
  });
});

describe("calculatePropertyAffordability", () => {
  it("savings and the RBI LTV cap bind", () => {
    const r = calculatePropertyAffordability({
      monthlyIncome: 1_00_000,
      existingEmis: 10_000,
      foirPercent: 50,
      annualRate: 0,
      tenureYears: 20,
      savings: 20_00_000,
      chargesPercent: 0,
    });
    expect(r.maxEmi).toBe(40_000);
    expect(r.maxLoan).toBe(96_00_000);
    expect(r.priceByIncome).toBe(1_16_00_000);
    expect(r.binding).toBe("savings");
    expect(r.maxPrice).toBe(95_00_000);
    expect(r.loanUsed).toBe(75_00_000);
    expect(r.downPayment).toBe(20_00_000);
    expect(r.maxLtvPercent).toBe(rbiMaxLtvPercent(75_00_000));
    expect(r.ltvPercent).toBeLessThanOrEqual(r.maxLtvPercent);
  });

  it("income binds", () => {
    const r = calculatePropertyAffordability({
      monthlyIncome: 50_000,
      existingEmis: 0,
      foirPercent: 50,
      annualRate: 0,
      tenureYears: 10,
      savings: 10_00_000,
      chargesPercent: 5,
    });
    expect(r.maxEmi).toBe(25_000);
    expect(r.maxLoan).toBe(30_00_000);
    expect(r.binding).toBe("income");
    // (30 lakh + 10 lakh) / 1.05 = 38,09,523.8
    expect(r.maxPrice).toBe(38_09_523);
    expect(r.charges).toBeCloseTo(1_90_476.15, 2);
    expect(r.loanUsed).toBeCloseTo(38_09_523 * 1.05 - 10_00_000, 2);
    expect(r.downPayment + r.loanUsed).toBeCloseTo(r.maxPrice, 2);
  });

  it("matches the closed-form loan at a non-zero rate", () => {
    const r = calculatePropertyAffordability({
      monthlyIncome: 1_00_000,
      existingEmis: 0,
      foirPercent: 50,
      annualRate: 8.5,
      tenureYears: 20,
      savings: 1_00_00_000,
      chargesPercent: 6,
    });
    const i = 8.5 / 1200;
    const f = Math.pow(1 + i, 240);
    const loan = (50_000 * (f - 1)) / (i * f);
    expect(r.maxLoan).toBeCloseTo(loan, 1);
    expect(r.binding).toBe("income");
    expect(r.maxPrice).toBe(Math.floor((r.maxLoan + 1_00_00_000) / 1.06));
  });

  it("gives nothing when existing EMIs use up the budget", () => {
    const r = calculatePropertyAffordability({
      monthlyIncome: 50_000,
      existingEmis: 30_000,
      foirPercent: 50,
      annualRate: 9,
      tenureYears: 20,
      savings: 5_00_000,
      chargesPercent: 6,
    });
    expect(r.maxEmi).toBe(0);
    expect(r.maxLoan).toBe(0);
    expect(r.binding).toBe("income");
    expect(r.maxPrice).toBe(Math.floor(5_00_000 / 1.06));
    expect(r.loanUsed).toBe(0);
  });

  it("gives nothing with no savings", () => {
    const r = calculatePropertyAffordability({
      monthlyIncome: 2_00_000,
      existingEmis: 0,
      foirPercent: 50,
      annualRate: 9,
      tenureYears: 20,
      savings: 0,
      chargesPercent: 6,
    });
    expect(r.maxPrice).toBe(0);
    expect(r.binding).toBe("savings");
  });
});

describe("lowestHomeLoanRate", () => {
  const base = {
    shortName: "x",
    type: "psu",
    maxRate: null,
    sourceUrl: "https://example.bank.in",
    effectiveFrom: null,
    lastVerified: "2026-10-21",
  } as const;
  const rec = (slug: string, product: LoanRateRecord["product"], rate: number, realised?: string): LoanRateRecord => ({
    ...base,
    slug,
    name: slug,
    product,
    startingRate: rate,
    realisedPeriod: realised,
  });

  it("picks the lowest home loan starting rate and skips realised ranges", () => {
    const records = [
      rec("a", "home-loan", 7.5),
      rec("b", "home-loan", 7.1, "Q1 FY2025-26"),
      rec("c", "home-loan", 7.25),
      rec("d", "car-loan", 6.9),
    ];
    expect(lowestHomeLoanRate(records)?.slug).toBe("c");
    expect(lowestHomeLoanRate([])).toBeNull();
  });

});

describe("calculateRentalYield", () => {
  it("works out gross, net and the FD comparison", () => {
    const r = calculateRentalYield({
      propertyPrice: 1_00_00_000,
      monthlyRent: 30_000,
      vacancyMonths: 1,
      maintenance: 36_000,
      propertyTax: 10_000,
      insurance: 4_000,
      lettingCosts: 30_000,
      fdRate: 7,
    });
    expect(r.annualRent).toBe(3_60_000);
    expect(r.rentCollected).toBe(3_30_000);
    expect(r.vacancyLoss).toBe(30_000);
    expect(r.annualCosts).toBe(80_000);
    expect(r.netIncome).toBe(2_50_000);
    expect(r.grossYield).toBe(3.6);
    expect(r.netYield).toBe(2.5);
    expect(r.fdIncome).toBe(7_00_000);
    expect(r.differenceVsFd).toBe(-4_50_000);
    expect(r.beatsFd).toBe(false);
    expect(r.netMonthly).toBeCloseTo(20_833.33, 2);
  });

  it("includes purchase costs in the money tied up", () => {
    const r = calculateRentalYield({
      propertyPrice: 50_00_000,
      purchaseCosts: 0,
      monthlyRent: 25_000,
      vacancyMonths: 0,
      maintenance: 0,
      propertyTax: 0,
      insurance: 0,
      lettingCosts: 0,
      fdRate: 5,
    });
    expect(r.grossYield).toBe(6);
    expect(r.netYield).toBe(6);
    expect(r.beatsFd).toBe(true);
    const withCosts = calculateRentalYield({
      propertyPrice: 50_00_000,
      purchaseCosts: 10_00_000,
      monthlyRent: 25_000,
      vacancyMonths: 0,
      maintenance: 0,
      propertyTax: 0,
      insurance: 0,
      lettingCosts: 0,
      fdRate: 5,
    });
    expect(withCosts.totalInvestment).toBe(60_00_000);
    expect(withCosts.grossYield).toBe(5);
    expect(withCosts.differenceVsFd).toBe(0);
    expect(withCosts.beatsFd).toBe(false);
  });

  it("allows a negative net yield and a fully vacant year", () => {
    const r = calculateRentalYield({
      propertyPrice: 40_00_000,
      monthlyRent: 15_000,
      vacancyMonths: 12,
      maintenance: 20_000,
      propertyTax: 0,
      insurance: 0,
      lettingCosts: 0,
      fdRate: 0,
    });
    expect(r.rentCollected).toBe(0);
    expect(r.netIncome).toBe(-20_000);
    expect(r.netYield).toBe(-0.5);
    expect(r.fdIncome).toBe(0);
  });

  it("returns zero yields for a zero price", () => {
    const r = calculateRentalYield({
      propertyPrice: 0,
      monthlyRent: 10_000,
      vacancyMonths: 0,
      maintenance: 0,
      propertyTax: 0,
      insurance: 0,
      lettingCosts: 0,
      fdRate: 7,
    });
    expect(r.grossYield).toBe(0);
    expect(r.netYield).toBe(0);
  });
});
