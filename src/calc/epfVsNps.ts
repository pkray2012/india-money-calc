import { EPF_RULES } from "../rules/tax-rules.js";
import { epfCorpusYearlyCredit } from "./epf.js";
import { NPS_EXIT_RULES, NPS_RULES, type NpsSector } from "../rules/retirement-rules.js";
import { npsExitSplit } from "./nps.js";

export interface EpfVsNpsInputs {
  monthlyContribution: number;
  investmentTenureYears: number;
  epfRate?: number; // default 8.25%
  npsExpectedRate?: number; // default 10.0%
  taxSlabPercent?: number; // default 30%
  npsAnnuityPercent?: number; // default: the sector minimum
  /** Government (min 40% annuity) or non-government (min 20%); default non-government. */
  sector?: NpsSector;
}

export interface EpfVsNpsOptionResult {
  title: string;
  totalInvested: number;
  totalInterestGained: number;
  totalMaturityCorpus: number;
  lumpsumWithdrawalAmount: number;
  lumpsumTaxability: string;
  mandatoryAnnuityAmount: number;
  estimatedMonthlyPension: number;
  taxDeductionsAvailable: string[];
  liquidityScore: "High" | "Moderate" | "Low";
  keyPros: string[];
  keyCons: string[];
}

export interface EpfVsNpsComparisonResult {
  monthlyContribution: number;
  tenureYears: number;
  epf: EpfVsNpsOptionResult;
  nps: EpfVsNpsOptionResult;
  corpusDifference: number;
  winnerByCorpus: "EPF" | "NPS";
  strategicSummary: string;
}

export function calculateEpfVsNps(inputs: EpfVsNpsInputs): EpfVsNpsComparisonResult {
  const p = Math.max(500, inputs.monthlyContribution);
  const years = Math.min(40, Math.max(1, inputs.investmentTenureYears));
  const totalMonths = years * 12;
  const totalInvested = p * totalMonths;

  const epfRate = inputs.epfRate ?? EPF_RULES.interestRate; // 8.25%
  const npsRate = inputs.npsExpectedRate ?? NPS_RULES.defaultExpectedReturns.balancedDefault; // 10.0%
  const sector: NpsSector = inputs.sector === "government" ? "government" : "nonGovernment";

  // EPF Accumulation: EPFO works interest out monthly but credits it once a
  // year, so it compounds annually (same method as the PF calculator).
  const epfCorpus = epfCorpusYearlyCredit(p, years, epfRate);
  const epfInterest = epfCorpus - totalInvested;

  // NPS Accumulation: Monthly compounding
  const rNpsMonthly = npsRate / 1200;
  const npsCorpus = Math.round(
    rNpsMonthly > 0 ? p * (((Math.pow(1 + rNpsMonthly, totalMonths) - 1) / rNpsMonthly) * (1 + rNpsMonthly)) : p * totalMonths,
  );
  const npsInterest = npsCorpus - totalInvested;

  // PFRDA 2025 exit regulations: at least 20% (non-govt) or 40% (govt) to an annuity.
  const split = npsExitSplit(npsCorpus, sector, inputs.npsAnnuityPercent);
  const annuityPct = split.annuityPercent;
  const npsAnnuity = split.annuityCorpus;
  const npsLumpsum = split.lumpsumAmount;
  const npsMonthlyPension = Math.round((npsAnnuity * 0.0625) / 12);

  const epfResult: EpfVsNpsOptionResult = {
    title: "Employees' Provident Fund (EPF)",
    totalInvested,
    totalInterestGained: epfInterest,
    totalMaturityCorpus: epfCorpus,
    lumpsumWithdrawalAmount: epfCorpus,
    lumpsumTaxability: "100% Tax-Free (Exempt-Exempt-Exempt) after 5 years of service.",
    mandatoryAnnuityAmount: 0,
    estimatedMonthlyPension: 0, // EPS pension is separate from EPF accumulation
    taxDeductionsAvailable: [
      "Section 80C (up to ₹1.5 Lakhs/year)",
      "Exemption on maturity under Section 10(11)/(12)",
    ],
    liquidityScore: "Moderate",
    keyPros: [
      "100% sovereign-backed guaranteed returns (8.25% per annum).",
      "Full 100% tax-free lumpsum at retirement (no compulsory annuity).",
      "Partial withdrawals allowed for home purchase, marriage, or medical emergencies.",
    ],
    keyCons: [
      "Returns capped at EPFO declared rates with zero equity exposure.",
      "Annual employee contribution above ₹2.5 Lakhs attracts tax on interest.",
      "Only accessible to salaried employees in EPFO registered establishments.",
    ],
  };

  const npsResult: EpfVsNpsOptionResult = {
    title: "National Pension System (NPS)",
    totalInvested,
    totalInterestGained: npsInterest,
    totalMaturityCorpus: npsCorpus,
    lumpsumWithdrawalAmount: npsLumpsum,
    lumpsumTaxability:
      split.taxableLumpsum > 0
        ? `Lump sum up to ${NPS_EXIT_RULES.taxFreeLumpSumPercent}% of the corpus is tax-free; the remaining ₹${split.taxableLumpsum.toLocaleString("en-IN")} is taxable.`
        : `The lump sum is within the ${NPS_EXIT_RULES.taxFreeLumpSumPercent}% tax-free limit.`,
    mandatoryAnnuityAmount: npsAnnuity,
    estimatedMonthlyPension: npsMonthlyPension,
    taxDeductionsAvailable: [
      "Section 80CCD(1) under 80C limit",
      "Section 80CCD(1B) exclusive additional ₹50,000 deduction",
      "Section 80CCD(2) employer contribution (up to 14% of basic + DA in the new regime; 10% in the old regime for private employers)",
    ],
    liquidityScore: "Low",
    keyPros: [
      "Higher long-term wealth compounding via equity allocation (up to 75%).",
      "Exclusive ₹50,000 additional tax deduction u/s 80CCD(1B).",
      "Guaranteed lifelong monthly pension stream from annuity.",
    ],
    keyCons: [
      `Exit before 60 needs at least ${NPS_EXIT_RULES.premature.minAnnuityPercent}% in an annuity.`,
      `Compulsory minimum ${annuityPct}% allocation to taxable annuity.`,
      "Strict restrictions on premature withdrawals.",
    ],
  };

  const corpusDiff = Math.abs(npsCorpus - epfCorpus);
  const winner = npsCorpus >= epfCorpus ? "NPS" : "EPF";

  const summary =
    npsCorpus >= epfCorpus
      ? `Due to equity participation, NPS builds a higher gross corpus of ₹${npsCorpus.toLocaleString("en-IN")} vs ₹${epfCorpus.toLocaleString("en-IN")} in EPF (a difference of ₹${corpusDiff.toLocaleString("en-IN")}). However, EPF allows 100% tax-free lumpsum withdrawal, whereas NPS mandates allocating at least ${annuityPct}% (₹${npsAnnuity.toLocaleString("en-IN")}) into a pension annuity.`
      : `EPF delivers a guaranteed sovereign corpus of ₹${epfCorpus.toLocaleString("en-IN")} with zero market risk and 100% tax-free lumpsum withdrawal.`;

  return {
    monthlyContribution: p,
    tenureYears: years,
    epf: epfResult,
    nps: npsResult,
    corpusDifference: corpusDiff,
    winnerByCorpus: winner,
    strategicSummary: summary,
  };
}
