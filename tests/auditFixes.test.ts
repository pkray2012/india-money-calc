import { describe, expect, it } from "vitest";
import { calculateNewRegimeTax, calculateOldRegimeTax } from "../src/calc/incomeTax.js";
import { calculateCapitalGains } from "../src/calc/capitalGains.js";
import { calculateScss } from "../src/calc/governmentSchemes.js";
import { calculateTds } from "../src/calc/tds.js";
import { TDS_194A } from "../src/rules/tax-rules.js";

describe("surcharge marginal relief", () => {
  it("caps tax + surcharge just above ₹50 lakh at the tax at ₹50 lakh plus the extra income", () => {
    // ₹50.8L gross → ₹50.05L taxable. Tax at ₹50L is ₹10,80,000; +₹5,000 income → ₹10,85,000, plus 4% cess.
    expect(calculateNewRegimeTax(5080000).totalTax).toBe(1128400);
  });

  it("applies relief at ₹1 crore too, and full surcharge well above the threshold", () => {
    // Taxable ₹1.01Cr: tax at ₹1Cr ₹25,80,000 × 1.10 + ₹1,00,000 = ₹29,38,000, plus cess.
    expect(calculateNewRegimeTax(10175000).totalTax).toBe(3055520);
    expect(calculateNewRegimeTax(12000000).surcharge).toBe(Math.round(calculateNewRegimeTax(12000000).taxAfterRebate * 0.15));
  });

  it("works in the old regime at ₹5 crore", () => {
    const r = calculateOldRegimeTax({ grossIncome: 50050000 });
    const atThreshold = calculateOldRegimeTax({ grossIncome: 50000000 + 50000 - 0 }).taxAfterRebate;
    expect(r.taxAfterRebate + r.surcharge).toBeLessThanOrEqual(atThreshold * 1.25 + (r.taxableIncome - 50000000) + 1);
  });
});

describe("business and professional income", () => {
  it("gets no standard deduction", () => {
    expect(calculateNewRegimeTax(1260000, false).standardDeduction).toBe(0);
    // ₹12.6L: slab tax ₹69,000, marginal relief to ₹60,000, plus cess.
    expect(calculateNewRegimeTax(1260000, false).totalTax).toBe(62400);
    expect(calculateOldRegimeTax({ grossIncome: 1000000, salaried: false }).standardDeduction).toBe(0);
  });
});

describe("TDS rules", () => {
  it("uses the ₹1 lakh senior threshold for SCSS interest", () => {
    expect(TDS_194A.thresholdSenior).toBe(100000);
    const r = calculateScss({ deposit: 1100000, annualRate: 8.2 });
    expect(r.isTdsApplicable).toBe(false); // ₹90,200 a year of interest
  });

  it("charges 2% under 194DA and 194M (from 1 October 2024)", () => {
    expect(calculateTds({ section: "194DA", paymentAmount: 200000 }).tdsAmount).toBe(4000);
    expect(calculateTds({ section: "194M", paymentAmount: 6000000 }).tdsAmount).toBe(120000);
  });
});

describe("calculation edge cases from the audit", () => {
  it("KVP at a rate other than the notified one works out its own doubling period", async () => {
    const { calculateKvp } = await import("../src/calc/kvp.js");
    expect(calculateKvp({ deposit: 100000 }).doublingMonths).toBe(115);
    const r = calculateKvp({ deposit: 100000, annualRate: 9 });
    expect(r.doublingMonths).toBe(Math.round((12 * Math.log(2)) / Math.log(1.09)));
    expect(r.prematureSchedule).toEqual([]);
  });

  it("EPF vs NPS at a 0% rate returns the amount paid in, not NaN", async () => {
    const { calculateEpfVsNps } = await import("../src/calc/epfVsNps.js");
    const r = calculateEpfVsNps({ monthlyContribution: 10000, investmentTenureYears: 10, epfRate: 0, npsExpectedRate: 0 });
    expect(JSON.stringify(r)).not.toMatch(/NaN|Infinity|null/);
  });

  it("GST halves add back to the GST, and leave encashment multiplies before rounding", async () => {
    const { calculateGst, calculateLeaveEncashment } = await import("../src/calc/newCalculators.js");
    const g = calculateGst({ amount: 999, gstRatePct: 5, mode: "exclusive", supplyType: "intra_state" });
    expect(Math.round((g.cgstAmount + g.sgstAmount) * 100)).toBe(Math.round(g.gstAmount * 100));
    const l = calculateLeaveEncashment({ monthlyBasicPlusDa: 80000, completedYearsOfService: 20, earnedLeaveDaysBalance: 240, employmentType: "private_psu" });
    expect(l.grossLeaveEncashment).toBe(640000);
  });
});

describe("decision-round calculation fixes", () => {
  it("EPF vs NPS credits EPF interest yearly, matching the PF calculator method", async () => {
    const { calculateEpfVsNps } = await import("../src/calc/epfVsNps.js");
    const { epfCorpusYearlyCredit } = await import("../src/calc/epf.js");
    const r = calculateEpfVsNps({ monthlyContribution: 12000, investmentTenureYears: 25, epfRate: 8.25 });
    expect(r.epf.totalMaturityCorpus).toBe(epfCorpusYearlyCredit(12000, 25, 8.25));
    // Monthly compounding gave ₹1,19,68,780; yearly crediting with each
    // contribution counted from the month after its wage month is about ₹1.13 crore.
    expect(r.epf.totalMaturityCorpus).toBeGreaterThan(11320000);
    expect(r.epf.totalMaturityCorpus).toBeLessThan(11345000);
  });

  it("capital gains taxed at slab rates use the user's slab and name the right section", async () => {
    const { calculateCapitalGains } = await import("../src/calc/capitalGains.js");
    const debt = calculateCapitalGains({ assetType: "debtMutualFund", purchasePrice: 1000000, salePrice: 1345000, holdingPeriodMonths: 30, slabRatePercent: 20 });
    expect(debt.statutoryRatePercent).toBe(20);
    expect(debt.taxBeforeCess).toBe(69000);
    const house = calculateCapitalGains({ assetType: "realEstate", purchasePrice: 5000000, salePrice: 6000000, holdingPeriodMonths: 12, slabRatePercent: 10 });
    expect(house.section).not.toMatch(/111A/);
    expect(house.statutoryRatePercent).toBe(10);
    expect(calculateCapitalGains({ assetType: "equity", purchasePrice: 100000, salePrice: 150000, holdingPeriodMonths: 6 }).section).toBe("Section 111A");
  });
});

describe("gratuity under the Code on Social Security, 2020", () => {
  it("pays fixed-term employees pro rata without the 5-year minimum", async () => {
    const { calculateGratuity } = await import("../src/calc/gratuity.js");
    const r = calculateGratuity({ monthlyBasicSalary: 52000, tenureYears: 2, tenureMonths: 6, employmentType: "fixedTerm" });
    expect(r.isEligible).toBe(true);
    expect(r.totalGratuityCalculated).toBe(Math.round((15 * 52000 * 2.5) / 26));
    // Permanent with the same service is not yet eligible.
    expect(calculateGratuity({ monthlyBasicSalary: 52000, tenureYears: 2, tenureMonths: 6 }).isEligible).toBe(false);
  });

  it("adds allowances above half of total pay to wages (s.2(88))", async () => {
    const { gratuityWages, calculateGratuity } = await import("../src/calc/gratuity.js");
    expect(gratuityWages(40000, 60000)).toEqual({ wages: 50000, addedBack: 10000 });
    expect(gratuityWages(60000, 40000)).toEqual({ wages: 60000, addedBack: 0 });
    const r = calculateGratuity({ monthlyBasicSalary: 40000, monthlyExcludedAllowances: 60000, tenureYears: 10 });
    expect(r.wagesForGratuity).toBe(50000);
    expect(r.totalGratuityCalculated).toBe(Math.round((15 * 50000 * 10) / 26));
  });
});

describe("Money formatting edge cases", () => {
  it("never prints -₹0 and puts the minus before the rupee sign", async () => {
    const { formatINR, formatINRCompact } = await import("../src/format.js");
    expect(formatINR(-0)).toBe("₹0");
    expect(formatINR(-0.4)).toBe("₹0");
    expect(formatINR(-1500)).toBe("-₹1,500");
    expect(formatINRCompact(-250000)).toBe("-₹2.5 L");
  });
});

describe("Data phase: interest timing", () => {
  it("EPF: a contribution earns interest from the month after its wage month", async () => {
    const { epfCorpusYearlyCredit } = await import("../src/calc/epf.js");
    // ₹1,000 a month at 12%: running balances before each month's credit are
    // 0, 1,000 ... 11,000, so interest = 66,000 x 1% = ₹660.
    expect(epfCorpusYearlyCredit(1000, 1, 12)).toBe(12660);
  });

  it("FD: 6 months or less earns simple interest at maturity", async () => {
    const { calculateFd } = await import("../src/calc/investment.js");
    const three = calculateFd({ deposit: 100000, annualRate: 7, months: 3, frequency: 4 });
    expect(three.interestEarned).toBe(1750);
    const six = calculateFd({ deposit: 100000, annualRate: 7, months: 6, frequency: 4 });
    expect(six.interestEarned).toBe(3500);
    // Above 6 months, quarterly compounding as before.
    const nine = calculateFd({ deposit: 100000, annualRate: 7, months: 9, frequency: 4 });
    expect(nine.maturityValue).toBe(Math.round(100000 * Math.pow(1.0175, 3) * 100) / 100);
  });
});

describe("capital gains Sec 54 / 54EC exemption", () => {
  const base = { purchasePrice: 500000, salePrice: 1100000, transferExpenses: 0, slabRatePercent: 30 };
  it("ignores an exemption left over from real estate on equity", () => {
    const withEx = calculateCapitalGains({ ...base, assetType: "equity", holdingPeriodMonths: 24, exemptionClaimed: 500000 });
    const without = calculateCapitalGains({ ...base, assetType: "equity", holdingPeriodMonths: 24 });
    expect(withEx.totalTax).toBe(without.totalTax);
    expect(withEx.totalTax).toBeGreaterThan(0);
  });
  it("never applies to a short-term gain on property", () => {
    const st = calculateCapitalGains({ ...base, assetType: "realEstate", holdingPeriodMonths: 12, exemptionClaimed: 600000 });
    expect(st.gainType).toBe("STCG");
    expect(st.netGain).toBe(600000);
  });
  it("reduces a long-term gain on property", () => {
    const lt = calculateCapitalGains({ ...base, assetType: "realEstate", holdingPeriodMonths: 36, exemptionClaimed: 200000 });
    expect(lt.netGain).toBe(400000);
  });
});

describe("section 80D cap (old regime)", () => {
  it("counts at most the self limit plus the senior-parents limit", () => {
    const at = (d: number, ageGroup: "general" | "senior" = "general") =>
      calculateOldRegimeTax({ grossIncome: 2000000, deduction80D: d, ageGroup }).totalTax;
    expect(at(500000)).toBe(at(75000));
    expect(at(100000)).toBe(at(75000));
    expect(at(500000, "senior")).toBe(at(100000, "senior"));
    expect(at(50000)).toBeGreaterThan(at(75000));
  });
});
