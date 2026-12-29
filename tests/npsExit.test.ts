import { describe, expect, it } from "vitest";
import { NPS_EXIT_RULES } from "../src/rules/retirement-rules.js";
import { calculateNps, npsExitSplit } from "../src/calc/nps.js";
import { calculateNpsVsMutualFund } from "../src/calc/npsVsMutualFund.js";
import { calculateEpfVsNps } from "../src/calc/epfVsNps.js";

// PFRDA (Exits and Withdrawals under the NPS) (Amendment) Regulations, 2025,
// Gazette of India No. 808, 15 December 2025: regulations 3 and 4.
describe("NPS exit rules (Dec 2025 amendment)", () => {
  it("records the gazette figures", () => {
    expect(NPS_EXIT_RULES.minAnnuityPercent).toEqual({ government: 40, nonGovernment: 20 });
    expect(NPS_EXIT_RULES.fullWithdrawalUpTo).toBe(800000);
    expect(NPS_EXIT_RULES.partialBand).toEqual({ upTo: 1200000, maxLumpSum: 600000, minPayoutYears: 6 });
    expect(NPS_EXIT_RULES.premature).toEqual({ minAnnuityPercent: 80, fullWithdrawalUpTo: 500000 });
    expect(NPS_EXIT_RULES.maxAge).toBe(85);
  });

  it("non-government: at least 20% annuity, up to 80% lump sum; 60% of the corpus tax-free", () => {
    const s = npsExitSplit(10000000, "nonGovernment");
    expect(s.annuityPercent).toBe(20);
    expect(s.lumpsumAmount).toBe(8000000);
    expect(s.taxFreeLumpsum).toBe(6000000);
    expect(s.taxableLumpsum).toBe(2000000);
  });

  it("government: at least 40% annuity, the whole 60% lump sum tax-free", () => {
    const s = npsExitSplit(10000000, "government", 20);
    expect(s.annuityPercent).toBe(40);
    expect(s.taxableLumpsum).toBe(0);
  });

  it("allows full withdrawal up to ₹8 lakh and flags the ₹8–12 lakh band", () => {
    expect(npsExitSplit(800000, "government").isFullWithdrawalAllowed).toBe(true);
    expect(npsExitSplit(800000, "government").annuityPercent).toBe(0);
    const band = npsExitSplit(1000000, "nonGovernment");
    expect(band.isFullWithdrawalAllowed).toBe(false);
    expect(band.partialBandOption).toBe(true);
    expect(npsExitSplit(1300000, "nonGovernment").partialBandOption).toBe(false);
  });

  it("feeds the NPS, NPS vs MF and EPF vs NPS calculators", () => {
    const nps = calculateNps({ currentAge: 30, monthlyContribution: 10000 });
    expect(nps.sector).toBe("nonGovernment");
    expect(nps.annuityPercent).toBe(20);
    expect(calculateNps({ currentAge: 30, monthlyContribution: 10000, sector: "government" }).annuityPercent).toBe(40);
    const vs = calculateNpsVsMutualFund({ monthlyInvestment: 10000, tenureYears: 25, investorTaxSlabPercent: 30 });
    expect(vs.nps.annuityPercent).toBe(20);
    expect(vs.nps.maturityTaxPayable).toBeGreaterThan(0); // 20% of corpus above the tax-free 60%
    const epf = calculateEpfVsNps({ monthlyContribution: 12000, investmentTenureYears: 25, sector: "government" });
    expect(epf.nps.mandatoryAnnuityAmount).toBe(Math.round(epf.nps.totalMaturityCorpus * 0.4));
  });
});
