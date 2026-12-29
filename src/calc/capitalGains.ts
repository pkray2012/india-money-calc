import { CAPITAL_GAINS_RULES } from "../rules/tax-rules.js";

export type AssetType =
  | "equity"
  | "realEstate"
  | "debtMutualFund"
  | "gold"
  | "unlistedShares";

export interface CapitalGainsInputs {
  assetType: AssetType;
  purchasePrice: number;
  salePrice: number;
  holdingPeriodMonths?: number;
  transferExpenses?: number;
  improvementExpenses?: number;
  exemptionClaimed?: number; // Section 54 / 54EC / 54F
  annualIncomeForSlab?: number; // for assets taxed at slab rate
  /** Marginal income tax slab rate for gains taxed at slab rates (default 30). */
  slabRatePercent?: number;
}

export interface CapitalGainsResult {
  assetType: AssetType;
  purchasePrice: number;
  salePrice: number;
  transferExpenses: number;
  improvementExpenses: number;
  grossGain: number;
  exemptionClaimed: number;
  netGain: number;
  holdingPeriodMonths: number;
  gainType: "LTCG" | "STCG";
  holdingThresholdMonths: number;
  statutoryRatePercent: number;
  isSlabRate: boolean;
  annualExemptionLimit: number; // ₹1,25,000 for equity LTCG
  exemptionDeducted: number;
  taxableGain: number;
  taxBeforeCess: number;
  cess: number;
  totalTax: number;
  effectiveTaxRate: number;
  /** The provision the gain is taxed under, e.g. "Section 111A". */
  section: string;
  description: string;
}

export function calculateCapitalGains(inputs: CapitalGainsInputs): CapitalGainsResult {
  const purchase = Math.max(0, inputs.purchasePrice);
  const sale = Math.max(0, inputs.salePrice);
  const transfer = Math.max(0, inputs.transferExpenses ?? 0);
  const improvement = Math.max(0, inputs.improvementExpenses ?? 0);
  const asset = inputs.assetType;

  // Holding period logic: default to 13 months for equity, 25 months for real estate/gold if not provided
  let threshold = 12;
  if (asset === "equity") threshold = CAPITAL_GAINS_RULES.equity.holdingPeriodMonths;
  else if (asset === "realEstate") threshold = CAPITAL_GAINS_RULES.realEstate.holdingPeriodMonths;
  else if (asset === "gold") threshold = CAPITAL_GAINS_RULES.goldAndPhysicalAssets.holdingPeriodMonths;
  else if (asset === "unlistedShares") threshold = CAPITAL_GAINS_RULES.unlistedShares.holdingPeriodMonths;
  else if (asset === "debtMutualFund") threshold = 0; // Section 50AA: always deemed short-term

  const holdingMonths = inputs.holdingPeriodMonths ?? (threshold + 1);

  const gainType: "LTCG" | "STCG" =
    asset === "debtMutualFund"
      ? "STCG"
      : holdingMonths > threshold
        ? "LTCG"
        : "STCG";

  // Total cost of acquisition & improvement
  const totalCost = purchase + transfer + improvement;
  const grossGain = sale - purchase;
  const netGainRaw = sale - totalCost;
  // Sec 54 / 54EC relieve only long-term gains on property; the field is
  // only shown for real estate, so a value left over from it is ignored.
  const exemption =
    asset === "realEstate" && gainType === "LTCG" ? Math.max(0, inputs.exemptionClaimed ?? 0) : 0;
  const netGain = Math.max(0, netGainRaw - exemption);

  let statutoryRate = 0;
  let isSlab = false;
  let annualExemption = 0;
  let exemptionDeducted = 0;
  let taxableGain = 0;
  let desc = "";
  let section = "";
  const slabRate = Math.min(30, Math.max(0, inputs.slabRatePercent ?? 30));

  if (asset === "equity") {
    if (gainType === "LTCG") {
      statutoryRate = CAPITAL_GAINS_RULES.equity.ltcgRate; // 12.5%
      annualExemption = CAPITAL_GAINS_RULES.equity.annualExemptionLimit; // ₹1,25,000
      exemptionDeducted = Math.min(netGain, annualExemption);
      taxableGain = Math.max(0, netGain - exemptionDeducted);
      section = "Section 112A";
      desc = `Long-Term Capital Gain taxed at 12.5% u/s 112A with ₹1,25,000 annual statutory exemption.`;
    } else {
      statutoryRate = CAPITAL_GAINS_RULES.equity.stcgRate; // 20%
      taxableGain = netGain;
      section = "Section 111A";
      desc = `Short-Term Capital Gain taxed at flat 20% u/s 111A.`;
    }
  } else if (asset === "debtMutualFund") {
    isSlab = true;
    statutoryRate = slabRate;
    section = "Section 50AA, at your slab rate";
    taxableGain = netGain;
    desc = `Specified Mutual Fund (Debt) u/s 50AA: deemed short-term capital gain taxed at your applicable income tax slab rate.`;
  } else {
    // Real estate, gold, unlisted shares
    if (gainType === "LTCG") {
      statutoryRate = 12.5; // Finance Act 2024 unified rate without indexation
      section = "Section 112";
      taxableGain = netGain;
      desc = `Long-Term Capital Gain taxed at 12.5% without indexation (Finance Act 2024).`;
    } else {
      isSlab = true;
      statutoryRate = slabRate;
      section = "Added to income, at your slab rate";
      taxableGain = netGain;
      desc = `Short-Term Capital Gain added to total income and taxed at applicable income tax slab rates.`;
    }
  }

  const taxBeforeCess = Math.round((taxableGain * statutoryRate) / 100);
  const cess = Math.round(taxBeforeCess * CAPITAL_GAINS_RULES.cessRate);
  const totalTax = taxBeforeCess + cess;
  const effectiveRate = netGainRaw > 0 ? Number(((totalTax / netGainRaw) * 100).toFixed(2)) : 0;

  return {
    assetType: asset,
    purchasePrice: purchase,
    salePrice: sale,
    transferExpenses: transfer,
    improvementExpenses: improvement,
    grossGain,
    exemptionClaimed: exemption,
    netGain,
    holdingPeriodMonths: holdingMonths,
    gainType,
    holdingThresholdMonths: threshold,
    statutoryRatePercent: statutoryRate,
    isSlabRate: isSlab,
    annualExemptionLimit: annualExemption,
    exemptionDeducted,
    taxableGain,
    taxBeforeCess,
    cess,
    totalTax,
    effectiveTaxRate: effectiveRate,
    section,
    description: desc,
  };
}
