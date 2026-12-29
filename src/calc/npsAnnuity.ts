import { NPS_RULES } from "../rules/retirement-rules.js";

export type AnnuityOptionType =
  | "life_with_rop"
  | "life_without_rop"
  | "joint_life_with_rop";

export interface AnnuityOptionResult {
  optionKey: AnnuityOptionType;
  title: string;
  annuityRate: number;
  monthlyPension: number;
  quarterlyPension: number;
  annualPension: number;
  principalReturnToNominee: number;
  description: string;
}

export interface NpsAnnuityInputs {
  annuityCorpus: number;
  payoutFrequency?: "monthly" | "quarterly" | "annual";
  customAnnuityRate?: number;
  taxSlabRatePercent?: number; // e.g. 20% or 30%
}

export interface NpsAnnuityResult {
  annuityCorpus: number;
  payoutFrequency: "monthly" | "quarterly" | "annual";
  selectedRate: number;
  grossPensionPerPeriod: number;
  grossAnnualPension: number;
  taxDeductionPerPeriod: number;
  netPensionPerPeriod: number;
  optionsComparison: AnnuityOptionResult[];
  taxNote: string;
}

export function calculateNpsAnnuity(inputs: NpsAnnuityInputs): NpsAnnuityResult {
  const corpus = Math.max(100000, inputs.annuityCorpus);
  const freq = inputs.payoutFrequency ?? "monthly";
  const taxSlab = Math.max(0, inputs.taxSlabRatePercent ?? 20);
  const effectiveTaxWithCess = (taxSlab * 1.04) / 100;

  const defaultRate = inputs.customAnnuityRate ?? NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice;

  const options: AnnuityOptionResult[] = [
    {
      optionKey: "life_with_rop",
      title: "Life Annuity with Return of Purchase Price (ROP)",
      annuityRate: NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice,
      monthlyPension: Math.round((corpus * (NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice / 100)) / 12),
      quarterlyPension: Math.round((corpus * (NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice / 100)) / 4),
      annualPension: Math.round(corpus * (NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice / 100)),
      principalReturnToNominee: corpus,
      description: "Fixed monthly pension for the subscriber's entire lifetime. Upon demise, 100% of the invested corpus is refunded to the registered nominee.",
    },
    {
      optionKey: "life_without_rop",
      title: "Life Annuity without Return of Purchase Price",
      annuityRate: NPS_RULES.benchmarkAnnuityRates.lifeWithoutReturn,
      monthlyPension: Math.round((corpus * (NPS_RULES.benchmarkAnnuityRates.lifeWithoutReturn / 100)) / 12),
      quarterlyPension: Math.round((corpus * (NPS_RULES.benchmarkAnnuityRates.lifeWithoutReturn / 100)) / 4),
      annualPension: Math.round(corpus * (NPS_RULES.benchmarkAnnuityRates.lifeWithoutReturn / 100)),
      principalReturnToNominee: 0,
      description: "Higher lifelong pension payout. However, pension ceases upon demise of the subscriber and the initial corpus is retained by the insurer.",
    },
    {
      optionKey: "joint_life_with_rop",
      title: "Joint Life Annuity with 100% Spouse Pension & ROP",
      annuityRate: NPS_RULES.benchmarkAnnuityRates.jointLifeWithReturn,
      monthlyPension: Math.round((corpus * (NPS_RULES.benchmarkAnnuityRates.jointLifeWithReturn / 100)) / 12),
      quarterlyPension: Math.round((corpus * (NPS_RULES.benchmarkAnnuityRates.jointLifeWithReturn / 100)) / 4),
      annualPension: Math.round(corpus * (NPS_RULES.benchmarkAnnuityRates.jointLifeWithReturn / 100)),
      principalReturnToNominee: corpus,
      description: "Lifelong pension for subscriber. On demise, 100% pension continues to spouse for life. On spouse demise, full corpus is returned to nominee.",
    },
  ];

  const grossAnnual = Math.round((corpus * defaultRate) / 100);
  let grossPerPeriod = 0;
  if (freq === "monthly") grossPerPeriod = Math.round(grossAnnual / 12);
  else if (freq === "quarterly") grossPerPeriod = Math.round(grossAnnual / 4);
  else grossPerPeriod = grossAnnual;

  const taxPerPeriod = Math.round(grossPerPeriod * effectiveTaxWithCess);
  const netPerPeriod = Math.max(0, grossPerPeriod - taxPerPeriod);

  const taxNote = `Annuity pensions received from PFRDA empaneled Annuity Service Providers (ASPs) are treated as regular taxable income and taxed at your applicable slab rate.`;

  return {
    annuityCorpus: corpus,
    payoutFrequency: freq,
    selectedRate: defaultRate,
    grossPensionPerPeriod: grossPerPeriod,
    grossAnnualPension: grossAnnual,
    taxDeductionPerPeriod: taxPerPeriod,
    netPensionPerPeriod: netPerPeriod,
    optionsComparison: options,
    taxNote,
  };
}
