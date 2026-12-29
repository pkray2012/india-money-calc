import { CAPITAL_GAINS_RULES } from "../rules/tax-rules.js";
import { NPS_EXIT_RULES, type NpsSector } from "../rules/retirement-rules.js";
import { npsExitSplit } from "./nps.js";

export interface NpsVsMfInputs {
  monthlyInvestment: number;
  tenureYears: number;
  npsExpectedReturn?: number; // e.g. 10%
  mfExpectedReturn?: number; // e.g. 12%
  investorTaxSlabPercent?: number; // 20% or 30% for 80CCD(1B) tax savings
  npsAnnuityPercent?: number; // default: the sector minimum
  /** Government (min 40% annuity) or non-government (min 20%); default non-government. */
  sector?: NpsSector;
}

export interface NpsVsMfVehicleResult {
  vehicleName: string;
  totalInvested: number;
  grossMaturityCorpus: number;
  wealthGained: number;
  taxSavedDuringAccumulation: number;
  taxableMaturityAmount: number;
  maturityTaxPayable: number;
  liquidCorpusInHand: number;
  annuityCorpusLocked: number;
  /** Share of the corpus that buys an annuity (0 for mutual funds). */
  annuityPercent: number;
  estimatedMonthlyPension: number;
  keyAdvantages: string[];
  keyLimitations: string[];
}

export interface NpsVsMfComparisonResult {
  tenureYears: number;
  monthlyInvestment: number;
  nps: NpsVsMfVehicleResult;
  mutualFund: NpsVsMfVehicleResult;
  netFinancialWinner: "nps" | "mutual_fund";
  netDifferenceInHand: number;
  recommendationSummary: string;
}

export function calculateNpsVsMutualFund(inputs: NpsVsMfInputs): NpsVsMfComparisonResult {
  const p = Math.max(500, inputs.monthlyInvestment);
  const years = Math.min(45, Math.max(1, inputs.tenureYears));
  const totalMonths = years * 12;
  const totalInvested = p * totalMonths;

  const npsRate = (inputs.npsExpectedReturn ?? 10) / 1200;
  const mfRate = (inputs.mfExpectedReturn ?? 12) / 1200;
  const taxSlab = Math.max(0, inputs.investorTaxSlabPercent ?? 30);
  const cess = CAPITAL_GAINS_RULES.cessRate;
  const effectiveSlabWithCess = (taxSlab * (1 + cess)) / 100;

  // NPS Accumulation
  const npsCorpus = Math.round(p * (((Math.pow(1 + npsRate, totalMonths) - 1) / npsRate) * (1 + npsRate)));
  const npsWealth = npsCorpus - totalInvested;

  // NPS Section 80CCD(1B) tax saved during accumulation
  // Max ₹50,000/year deduction
  const annualNpsEligible = Math.min(50000, p * 12);
  const annualTaxSaved = annualNpsEligible * effectiveSlabWithCess;
  const totalNpsTaxSaved = Math.round(annualTaxSaved * years);

  // NPS exit (PFRDA 2025 exit regulations): at least 20% (non-govt) or 40%
  // (govt) into an annuity; lump sum up to 60% of the corpus is tax-free,
  // any lump sum above that is taxed at the slab rate.
  const sector: NpsSector = inputs.sector === "government" ? "government" : "nonGovernment";
  const split = npsExitSplit(npsCorpus, sector, inputs.npsAnnuityPercent);
  const npsAnnuityLocked = split.annuityCorpus;
  const npsLumpsumTax = Math.round(split.taxableLumpsum * effectiveSlabWithCess);
  const npsLumpsumInHand = split.lumpsumAmount - npsLumpsumTax;
  const npsMonthlyPension = Math.round((npsAnnuityLocked * 0.0625) / 12);

  // Mutual Fund Accumulation
  const mfCorpus = Math.round(p * (((Math.pow(1 + mfRate, totalMonths) - 1) / mfRate) * (1 + mfRate)));
  const mfWealth = mfCorpus - totalInvested;

  // MF Taxation at redemption:
  // Equity LTCG: 12.5% + 4% cess = 13.0% on gains exceeding ₹1.25 Lakhs
  const taxableGains = Math.max(0, mfWealth - CAPITAL_GAINS_RULES.equity.annualExemptionLimit);
  const mfLtcgTax = Math.round(taxableGains * 0.125 * (1 + cess));
  const mfLiquidInHand = Math.max(0, mfCorpus - mfLtcgTax);

  const npsResult: NpsVsMfVehicleResult = {
    vehicleName: "National Pension System (NPS)",
    totalInvested,
    grossMaturityCorpus: npsCorpus,
    wealthGained: npsWealth,
    taxSavedDuringAccumulation: totalNpsTaxSaved,
    taxableMaturityAmount: split.taxableLumpsum,
    maturityTaxPayable: npsLumpsumTax,
    liquidCorpusInHand: npsLumpsumInHand,
    annuityCorpusLocked: npsAnnuityLocked,
    annuityPercent: split.annuityPercent,
    estimatedMonthlyPension: npsMonthlyPension,
    keyAdvantages: [
      `Exclusive ₹50,000 tax deduction u/s 80CCD(1B) annually (saving ~₹${Math.round(annualTaxSaved).toLocaleString("en-IN")}/yr).`,
      `Lump sum up to ${NPS_EXIT_RULES.taxFreeLumpSumPercent}% of the corpus is exempt from income tax; under PFRDA's 2025 exit rules a non-government subscriber can take up to ${100 - NPS_EXIT_RULES.minAnnuityPercent.nonGovernment}%.`,
      "Statutory low fund management cost (~0.09% vs 0.5%–1.5% in mutual funds).",
    ],
    keyLimitations: [
      `Early exit before 60 needs at least ${NPS_EXIT_RULES.premature.minAnnuityPercent}% in an annuity (full withdrawal only if the corpus is ₹${(NPS_EXIT_RULES.premature.fullWithdrawalUpTo / 100000).toFixed(0)} lakh or less).`,
      `At least ${split.minAnnuityPercent || NPS_EXIT_RULES.minAnnuityPercent[sector]}% of the corpus must buy a taxable annuity (${sector === "government" ? "government" : "non-government"} subscriber).`,
      "Max equity exposure capped at 75% under active choice.",
    ],
  };

  const mfResult: NpsVsMfVehicleResult = {
    vehicleName: "Equity Mutual Funds (SIP)",
    totalInvested,
    grossMaturityCorpus: mfCorpus,
    wealthGained: mfWealth,
    taxSavedDuringAccumulation: 0,
    taxableMaturityAmount: taxableGains,
    maturityTaxPayable: mfLtcgTax,
    liquidCorpusInHand: mfLiquidInHand,
    annuityCorpusLocked: 0,
    annuityPercent: 0,
    estimatedMonthlyPension: 0,
    keyAdvantages: [
      "100% liquid anytime with zero forced lock-in or mandatory annuity purchases.",
      "100% allocation to high-growth pure equity indexes or active funds.",
      "Can set up a tax-efficient Systematic Withdrawal Plan (SWP) in retirement.",
    ],
    keyLimitations: [
      "No Section 80CCD(1B) tax deduction on annual contributions.",
      `LTCG taxed at 12.5% + cess on capital gains above ₹1.25 Lakhs.`,
      "Requires investor discipline to avoid impulsive early withdrawals.",
    ],
  };

  // Compare total financial value: For NPS, liquid in-hand + tax saved during career + annuity locked vs MF liquid in hand
  const npsTotalValue = npsLumpsumInHand + totalNpsTaxSaved + npsAnnuityLocked;
  const mfTotalValue = mfLiquidInHand;

  const winner = mfTotalValue >= npsTotalValue ? "mutual_fund" : "nps";
  const diff = Math.abs(mfTotalValue - npsTotalValue);

  const recommendation =
    mfTotalValue >= npsTotalValue
      ? `Mutual Funds produce a higher overall corpus of ₹${mfLiquidInHand.toLocaleString("en-IN")} after capital gains tax due to higher equity compounding, with 100% liquidity. However, NPS provides ₹${totalNpsTaxSaved.toLocaleString("en-IN")} in cumulative upfront tax savings and a guaranteed pension stream.`
      : `NPS delivers superior overall value when factoring in cumulative upfront tax savings of ₹${totalNpsTaxSaved.toLocaleString("en-IN")} and tax-free lumpsum withdrawal.`;

  return {
    tenureYears: years,
    monthlyInvestment: p,
    nps: npsResult,
    mutualFund: mfResult,
    netFinancialWinner: winner,
    netDifferenceInHand: diff,
    recommendationSummary: recommendation,
  };
}
