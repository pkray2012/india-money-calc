import { GOVERNMENT_RATES } from "../rules/government-rates.js";
import { NPS_RULES } from "../rules/retirement-rules.js";
import { TDS_194A } from "../rules/tax-rules.js";
import { formatINR } from "../format.js";

export interface PensionInputs {
  totalCorpus: number;
  allocationScss?: number; // up to ₹30 Lakhs
  allocationPomis?: number; // up to ₹9 Lakhs (or 15L joint)
  allocationAnnuity?: number;
  allocationSwpDebt?: number;
  expectedSwpRate?: number; // e.g. 7.5%
}

export interface PensionStreamDetail {
  sourceName: string;
  allocatedCorpus: number;
  annualInterestRate: number;
  monthlyPayout: number;
  annualPayout: number;
  taxabilityStatus: string;
  capitalSafetyLevel: "Sovereign Guaranteed" | "High (Insurer)" | "Market Linked";
}

export interface PensionResult {
  totalCorpus: number;
  totalMonthlyPension: number;
  totalAnnualPension: number;
  weightedYieldPercent: number;
  streams: PensionStreamDetail[];
  summaryAnalysis: string;
}

export function calculatePension(inputs: PensionInputs): PensionResult {
  const corpus = Math.max(100000, inputs.totalCorpus);

  // Default optimal asset allocation for senior citizens if not provided:
  // 1. SCSS: up to ₹30L
  // 2. POMIS: up to ₹9L
  // 3. Balance: 50% Annuity, 50% SWP
  let scss = inputs.allocationScss;
  let pomis = inputs.allocationPomis;
  let annuity = inputs.allocationAnnuity;
  let swp = inputs.allocationSwpDebt;

  if (scss === undefined && pomis === undefined && annuity === undefined && swp === undefined) {
    scss = Math.min(corpus, GOVERNMENT_RATES.scss.maxDeposit ?? 3000000);
    const rem1 = corpus - scss;
    pomis = Math.min(rem1, GOVERNMENT_RATES.pomis.maxDeposit ?? 900000);
    const rem2 = rem1 - pomis;
    annuity = Math.round(rem2 * 0.5);
    swp = rem2 - annuity;
  } else {
    scss = Math.min(GOVERNMENT_RATES.scss.maxDeposit ?? 3000000, Math.max(0, scss ?? 0));
    pomis = Math.min(GOVERNMENT_RATES.pomis.maxDeposit ?? 900000, Math.max(0, pomis ?? 0));
    annuity = Math.max(0, annuity ?? 0);
    swp = Math.max(0, swp ?? 0);
  }

  const scssRate = GOVERNMENT_RATES.scss.rate; // 8.2%
  const pomisRate = GOVERNMENT_RATES.pomis.rate; // 7.4%
  const annuityRate = NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice; // 6.25%
  const swpRate = inputs.expectedSwpRate ?? 7.5;

  const scssAnnual = Math.round((scss * scssRate) / 100);
  const scssMonthly = Math.round(scssAnnual / 12);

  const pomisAnnual = Math.round((pomis * pomisRate) / 100);
  const pomisMonthly = Math.round(pomisAnnual / 12);

  const annuityAnnual = Math.round((annuity * annuityRate) / 100);
  const annuityMonthly = Math.round(annuityAnnual / 12);

  const swpAnnual = Math.round((swp * swpRate) / 100);
  const swpMonthly = Math.round(swpAnnual / 12);

  const streams: PensionStreamDetail[] = [
    {
      sourceName: "Senior Citizen Savings Scheme (SCSS)",
      allocatedCorpus: scss,
      annualInterestRate: scssRate,
      monthlyPayout: scssMonthly,
      annualPayout: scssAnnual,
      taxabilityStatus: `Taxable as interest; TDS threshold ${formatINR(TDS_194A.thresholdSenior)} u/s 393 (old 194A) for seniors.`,
      capitalSafetyLevel: "Sovereign Guaranteed",
    },
    {
      sourceName: "Post Office Monthly Income Scheme (POMIS)",
      allocatedCorpus: pomis,
      annualInterestRate: pomisRate,
      monthlyPayout: pomisMonthly,
      annualPayout: pomisAnnual,
      taxabilityStatus: "Taxable at individual slab rate (zero TDS at post office).",
      capitalSafetyLevel: "Sovereign Guaranteed",
    },
    {
      sourceName: "Immediate Annuity (Life with ROP)",
      allocatedCorpus: annuity,
      annualInterestRate: annuityRate,
      monthlyPayout: annuityMonthly,
      annualPayout: annuityAnnual,
      taxabilityStatus: "Taxable as regular pension income at slab rate.",
      capitalSafetyLevel: "High (Insurer)",
    },
    {
      sourceName: "Debt / Hybrid Mutual Fund SWP",
      allocatedCorpus: swp,
      annualInterestRate: swpRate,
      monthlyPayout: swpMonthly,
      annualPayout: swpAnnual,
      taxabilityStatus: "Highly tax efficient (only capital gain portion is taxed, not principal).",
      capitalSafetyLevel: "Market Linked",
    },
  ];

  const totalAllocated = scss + pomis + annuity + swp;
  const totalAnnual = scssAnnual + pomisAnnual + annuityAnnual + swpAnnual;
  const totalMonthly = scssMonthly + pomisMonthly + annuityMonthly + swpMonthly;
  const weightedYield = totalAllocated > 0 ? Number(((totalAnnual / totalAllocated) * 100).toFixed(2)) : 0;

  const summary = `Allocating your ₹${totalAllocated.toLocaleString("en-IN")} corpus across sovereign guaranteed schemes (SCSS, POMIS), lifelong annuity, and tax-efficient SWP generates a combined regular monthly pension of ₹${totalMonthly.toLocaleString("en-IN")} (₹${totalAnnual.toLocaleString("en-IN")}/year) with a blended portfolio yield of ${weightedYield}%.`;

  return {
    totalCorpus: totalAllocated,
    totalMonthlyPension: totalMonthly,
    totalAnnualPension: totalAnnual,
    weightedYieldPercent: weightedYield,
    streams,
    summaryAnalysis: summary,
  };
}
