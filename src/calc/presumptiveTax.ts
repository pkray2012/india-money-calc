import { PRESUMPTIVE_TAX_RULES } from "../rules/tax-rules.js";
import { calculateNewRegimeTax, calculateOldRegimeTax, type RegimeTaxBreakdown } from "./incomeTax.js";

export type PresumptiveType = "44ADA_PROFESSIONAL" | "44AD_BUSINESS";

export interface PresumptiveTaxInputs {
  schemeType: PresumptiveType;
  grossReceipts: number; // Gross turnover or professional fees
  digitalReceiptsPercentage?: number; // 0 to 100, default 100
  actualBusinessExpenses?: number; // for comparison with regular books of accounts
  deduction80C?: number; // for Old Regime comparison
  deduction80D?: number;
  otherDeductions?: number;
}

export interface PresumptiveTaxResult {
  schemeType: PresumptiveType;
  grossReceipts: number;
  digitalPercentage: number;
  cashPercentage: number;
  statutoryLimit: number;
  isEligibleForPresumptive: boolean;
  ineligibilityReason?: string;

  // Presumptive income computation
  deemedProfitRate: number; // 50% for 44ADA, or weighted 6%/8% for 44AD
  presumptiveTaxableIncome: number;
  presumptiveNewRegime: RegimeTaxBreakdown;
  presumptiveOldRegime: RegimeTaxBreakdown;
  presumptiveRecommendedRegime: "new" | "old" | "either";
  presumptiveMinimumTax: number;

  // Regular accounting comparison
  actualExpenses: number;
  actualNetProfit: number;
  actualNewRegime: RegimeTaxBreakdown;
  actualOldRegime: RegimeTaxBreakdown;
  actualMinimumTax: number;
  isAuditRequiredIfActualChosen: boolean;

  // Strategic recommendation
  recommendedMethod: "presumptive" | "regular_accounting";
  taxSavingsWithRecommendation: number;
  complianceBenefits: string[];
}

export function calculatePresumptiveTax(inputs: PresumptiveTaxInputs): PresumptiveTaxResult {
  const receipts = Math.max(0, inputs.grossReceipts);
  const digitalPct = Math.min(100, Math.max(0, inputs.digitalReceiptsPercentage ?? 100));
  const cashPct = 100 - digitalPct;
  const isHighDigital = cashPct <= 5; // <= 5% cash receipts allows enhanced limit

  const actualExpenses = Math.max(0, inputs.actualBusinessExpenses ?? 0);
  const actualProfit = Math.max(0, receipts - actualExpenses);

  let limit = 0;
  let deemedRate = 0;
  let presumptiveIncome = 0;
  let isEligible = true;
  let ineligibilityReason: string | undefined = undefined;

  if (inputs.schemeType === "44ADA_PROFESSIONAL") {
    limit = isHighDigital
      ? PRESUMPTIVE_TAX_RULES.section44ADA.enhancedLimitDigital
      : PRESUMPTIVE_TAX_RULES.section44ADA.standardLimit;

    if (receipts > limit) {
      isEligible = false;
      ineligibilityReason = `Gross professional receipts exceed the Section 44ADA statutory ceiling of ₹${limit.toLocaleString("en-IN")}. Regular tax audit under Section 44AB is mandatory.`;
    }

    deemedRate = 50; // 50% statutory minimum
    presumptiveIncome = Math.round(receipts * 0.50);
  } else {
    // 44AD Small Business
    limit = isHighDigital
      ? PRESUMPTIVE_TAX_RULES.section44AD.enhancedLimitDigital
      : PRESUMPTIVE_TAX_RULES.section44AD.standardLimit;

    if (receipts > limit) {
      isEligible = false;
      ineligibilityReason = `Annual business turnover exceeds the Section 44AD statutory ceiling of ₹${limit.toLocaleString("en-IN")}. Regular tax audit under Section 44AB is mandatory.`;
    }

    const digitalTurnover = (receipts * digitalPct) / 100;
    const cashTurnover = (receipts * cashPct) / 100;
    const digitalProfit = digitalTurnover * PRESUMPTIVE_TAX_RULES.section44AD.deemedProfitRateDigital; // 6%
    const cashProfit = cashTurnover * PRESUMPTIVE_TAX_RULES.section44AD.deemedProfitRateCash; // 8%

    presumptiveIncome = Math.round(digitalProfit + cashProfit);
    deemedRate = receipts > 0 ? Number(((presumptiveIncome / receipts) * 100).toFixed(2)) : 6;
  }

  // Business and professional income gets no standard deduction (that is for salary and pension only).
  // Compute Presumptive Tax under New and Old
  const presNew = calculateNewRegimeTax(presumptiveIncome, false);
  const presOld = calculateOldRegimeTax({
    grossIncome: presumptiveIncome,
    salaried: false,
    deduction80C: inputs.deduction80C,
    deduction80D: inputs.deduction80D,
    otherDeductions: inputs.otherDeductions,
  });

  const presMinTax = Math.min(presNew.totalTax, presOld.totalTax);
  const presRecRegime: "new" | "old" | "either" =
    presNew.totalTax < presOld.totalTax ? "new" : presOld.totalTax < presNew.totalTax ? "old" : "either";

  // Compute Regular Accounting Tax
  const actNew = calculateNewRegimeTax(actualProfit, false);
  const actOld = calculateOldRegimeTax({
    grossIncome: actualProfit,
    salaried: false,
    deduction80C: inputs.deduction80C,
    deduction80D: inputs.deduction80D,
    otherDeductions: inputs.otherDeductions,
  });

  const actMinTax = Math.min(actNew.totalTax, actOld.totalTax);

  // If actual profit is less than presumptive profit, an audit is mandated under section 44AB
  const isAuditRequired = actualProfit < presumptiveIncome;

  let recommendedMethod: "presumptive" | "regular_accounting" = "presumptive";
  let taxSavings = 0;

  if (isEligible) {
    if (presMinTax <= actMinTax) {
      recommendedMethod = "presumptive";
      taxSavings = actMinTax - presMinTax;
    } else {
      // actual profit yields lower tax, but requires book-keeping / CA audit
      recommendedMethod = "regular_accounting";
      taxSavings = presMinTax - actMinTax;
    }
  } else {
    recommendedMethod = "regular_accounting";
    taxSavings = 0;
  }

  const complianceBenefits = [
    "Complete exemption from maintaining formal books of accounts under Section 44AA.",
    "Exemption from mandatory chartered accountant tax audit under Section 44AB.",
    "Advance tax can be paid in a single 100% installment on or before 15th March instead of 4 quarterly installments.",
    "Simplified ITR-4 (Sugam) filing rather than complex ITR-3.",
  ];

  return {
    schemeType: inputs.schemeType,
    grossReceipts: receipts,
    digitalPercentage: digitalPct,
    cashPercentage: cashPct,
    statutoryLimit: limit,
    isEligibleForPresumptive: isEligible,
    ineligibilityReason,
    deemedProfitRate: deemedRate,
    presumptiveTaxableIncome: presumptiveIncome,
    presumptiveNewRegime: presNew,
    presumptiveOldRegime: presOld,
    presumptiveRecommendedRegime: presRecRegime,
    presumptiveMinimumTax: presMinTax,
    actualExpenses,
    actualNetProfit: actualProfit,
    actualNewRegime: actNew,
    actualOldRegime: actOld,
    actualMinimumTax: actMinTax,
    isAuditRequiredIfActualChosen: isAuditRequired,
    recommendedMethod,
    taxSavingsWithRecommendation: taxSavings,
    complianceBenefits,
  };
}
