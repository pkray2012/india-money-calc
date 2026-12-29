import {
  NEW_TAX_REGIME_RULES,
  OLD_TAX_REGIME_RULES,
  type TaxSlab,
} from "../rules/tax-rules.js";

export type AgeGroup = "general" | "senior" | "superSenior";

export interface SlabDetail {
  slabLabel: string;
  ratePercent: number;
  taxableInSlab: number;
  taxInSlab: number;
}

export interface RegimeTaxBreakdown {
  regime: "new" | "old";
  grossIncome: number;
  standardDeduction: number;
  itemizedDeductions: number;
  totalDeductions: number;
  taxableIncome: number;
  slabBreakdown: SlabDetail[];
  taxBeforeRebate: number;
  rebate87A: number;
  taxAfterRebate: number;
  surcharge: number;
  cess: number;
  totalTax: number;
  monthlyTax: number;
  effectiveTaxRate: number;
}

export interface IncomeTaxInputs {
  grossIncome: number;
  /** Salary or pension income gets the standard deduction; business or professional income does not. Default true. */
  salaried?: boolean;
  ageGroup?: AgeGroup;
  deduction80C?: number;
  deduction80D?: number;
  homeLoanInterest24b?: number;
  hraExemption?: number;
  nps80CCD1B?: number;
  otherDeductions?: number;
}

export interface IncomeTaxComparison {
  newRegime: RegimeTaxBreakdown;
  oldRegime: RegimeTaxBreakdown;
  recommendedRegime: "new" | "old" | "either";
  taxDifference: number; // positive = amount saved by picking the recommended regime
}

function computeSlabTax(
  taxableIncome: number,
  slabs: TaxSlab[],
): { taxBeforeRebate: number; slabBreakdown: SlabDetail[] } {
  let tax = 0;
  const breakdown: SlabDetail[] = [];

  for (const slab of slabs) {
    if (taxableIncome <= slab.min) {
      breakdown.push({
        slabLabel: slab.max ? `₹${slab.min.toLocaleString("en-IN")} - ₹${slab.max.toLocaleString("en-IN")}` : `Above ₹${slab.min.toLocaleString("en-IN")}`,
        ratePercent: slab.rate,
        taxableInSlab: 0,
        taxInSlab: 0,
      });
      continue;
    }

    const upper = slab.max !== null ? Math.min(taxableIncome, slab.max) : taxableIncome;
    const amountInSlab = Math.max(0, upper - slab.min);
    const taxInSlab = Math.round((amountInSlab * slab.rate) / 100);

    tax += taxInSlab;
    breakdown.push({
      slabLabel: slab.max ? `₹${slab.min.toLocaleString("en-IN")} - ₹${slab.max.toLocaleString("en-IN")}` : `Above ₹${slab.min.toLocaleString("en-IN")}`,
      ratePercent: slab.rate,
      taxableInSlab: amountInSlab,
      taxInSlab,
    });
  }

  return { taxBeforeRebate: tax, slabBreakdown: breakdown };
}

/**
 * Surcharge with marginal relief: just above a surcharge threshold, tax plus
 * surcharge may not exceed the tax and surcharge at the threshold plus the
 * income above it.
 */
function computeSurcharge(tax: number, taxableIncome: number, isNewRegime: boolean, slabs: TaxSlab[]): number {
  if (tax <= 0) return 0;
  const surcharges = isNewRegime ? NEW_TAX_REGIME_RULES.surcharges : OLD_TAX_REGIME_RULES.surcharges;
  const i = surcharges.findIndex((sc) => taxableIncome > sc.min && (sc.max === null || taxableIncome <= sc.max));
  if (i === -1) return 0;
  const tier = surcharges[i];
  const previousRate = i > 0 ? surcharges[i - 1].rate : 0;
  const full = tax * tier.rate;
  const atThreshold = computeSlabTax(tier.min, slabs).taxBeforeRebate * (1 + previousRate);
  const ceiling = atThreshold + (taxableIncome - tier.min);
  return Math.round(Math.max(0, Math.min(full, ceiling - tax)));
}

export function calculateNewRegimeTax(grossIncome: number, salaried = true): RegimeTaxBreakdown {
  const safeGross = Math.max(0, grossIncome);
  const stdDeduction = salaried && safeGross > 0 ? Math.min(safeGross, NEW_TAX_REGIME_RULES.standardDeduction) : 0;
  const taxableIncome = Math.max(0, safeGross - stdDeduction);

  const { taxBeforeRebate, slabBreakdown } = computeSlabTax(taxableIncome, NEW_TAX_REGIME_RULES.slabs);

  // Section 87A rebate for New Regime:
  // If taxable income <= 12,00,000, 100% tax rebate up to ₹60,000.
  // Marginal relief: if taxable income is marginally > 12,00,000, tax cannot exceed (taxable income - 12,00,000).
  let rebate87A = 0;
  let taxAfterRebate = taxBeforeRebate;

  if (taxableIncome <= NEW_TAX_REGIME_RULES.section87aRebateLimit) {
    rebate87A = Math.min(taxBeforeRebate, NEW_TAX_REGIME_RULES.section87aMaxRebate);
    taxAfterRebate = Math.max(0, taxBeforeRebate - rebate87A);
  } else {
    // Marginal relief under Section 87A (New Regime)
    const excessIncome = taxableIncome - NEW_TAX_REGIME_RULES.section87aRebateLimit;
    if (taxBeforeRebate > excessIncome) {
      taxAfterRebate = excessIncome;
      rebate87A = taxBeforeRebate - taxAfterRebate;
    }
  }

  const surcharge = computeSurcharge(taxAfterRebate, taxableIncome, true, NEW_TAX_REGIME_RULES.slabs);
  const cess = Math.round((taxAfterRebate + surcharge) * NEW_TAX_REGIME_RULES.cessRate);
  const totalTax = taxAfterRebate + surcharge + cess;
  const effectiveTaxRate = safeGross > 0 ? (totalTax / safeGross) * 100 : 0;

  return {
    regime: "new",
    grossIncome: safeGross,
    standardDeduction: stdDeduction,
    itemizedDeductions: 0,
    totalDeductions: stdDeduction,
    taxableIncome,
    slabBreakdown,
    taxBeforeRebate,
    rebate87A,
    taxAfterRebate,
    surcharge,
    cess,
    totalTax,
    monthlyTax: Math.round(totalTax / 12),
    effectiveTaxRate: Number(effectiveTaxRate.toFixed(2)),
  };
}

export function calculateOldRegimeTax(inputs: IncomeTaxInputs): RegimeTaxBreakdown {
  const safeGross = Math.max(0, inputs.grossIncome);
  const ageGroup = inputs.ageGroup ?? "general";

  // Itemized deductions
  const capped80C = Math.min(Math.max(0, inputs.deduction80C ?? 0), OLD_TAX_REGIME_RULES.deductionCaps.section80C);
  const capped80CCD = Math.min(Math.max(0, inputs.nps80CCD1B ?? 0), OLD_TAX_REGIME_RULES.deductionCaps.section80CCD1B_NPS);
  const capped24b = Math.min(Math.max(0, inputs.homeLoanInterest24b ?? 0), OLD_TAX_REGIME_RULES.deductionCaps.section24bHomeLoanInterest);
  // One 80D field covers self/family and parents: at most the self limit for
  // the age group plus the senior-parents limit.
  const caps = OLD_TAX_REGIME_RULES.deductionCaps;
  const max80D = (ageGroup === "general" ? caps.section80D_Self : caps.section80D_SelfSenior) + caps.section80D_SeniorParents;
  const safe80D = Math.min(Math.max(0, inputs.deduction80D ?? 0), max80D);
  const safeHra = Math.max(0, inputs.hraExemption ?? 0);
  const safeOther = Math.max(0, inputs.otherDeductions ?? 0);

  const itemizedDeductions = capped80C + capped80CCD + capped24b + safe80D + safeHra + safeOther;
  const stdDeduction = (inputs.salaried ?? true) && safeGross > 0 ? Math.min(safeGross, OLD_TAX_REGIME_RULES.standardDeduction) : 0;
  const totalDeductions = Math.min(safeGross, stdDeduction + itemizedDeductions);
  const taxableIncome = Math.max(0, safeGross - totalDeductions);

  const slabs =
    ageGroup === "superSenior"
      ? OLD_TAX_REGIME_RULES.slabsSuperSenior
      : ageGroup === "senior"
        ? OLD_TAX_REGIME_RULES.slabsSenior
        : OLD_TAX_REGIME_RULES.slabsGeneral;

  const { taxBeforeRebate, slabBreakdown } = computeSlabTax(taxableIncome, slabs);

  // Section 87A rebate for Old Regime: up to ₹12,500 if taxable income <= ₹5,00,000
  let rebate87A = 0;
  let taxAfterRebate = taxBeforeRebate;

  if (taxableIncome <= OLD_TAX_REGIME_RULES.section87aRebateLimit) {
    rebate87A = Math.min(taxBeforeRebate, OLD_TAX_REGIME_RULES.section87aMaxRebate);
    taxAfterRebate = Math.max(0, taxBeforeRebate - rebate87A);
  }

  const surcharge = computeSurcharge(taxAfterRebate, taxableIncome, false, slabs);
  const cess = Math.round((taxAfterRebate + surcharge) * OLD_TAX_REGIME_RULES.cessRate);
  const totalTax = taxAfterRebate + surcharge + cess;
  const effectiveTaxRate = safeGross > 0 ? (totalTax / safeGross) * 100 : 0;

  return {
    regime: "old",
    grossIncome: safeGross,
    standardDeduction: stdDeduction,
    itemizedDeductions,
    totalDeductions,
    taxableIncome,
    slabBreakdown,
    taxBeforeRebate,
    rebate87A,
    taxAfterRebate,
    surcharge,
    cess,
    totalTax,
    monthlyTax: Math.round(totalTax / 12),
    effectiveTaxRate: Number(effectiveTaxRate.toFixed(2)),
  };
}

export function compareIncomeTax(inputs: IncomeTaxInputs): IncomeTaxComparison {
  const newRegime = calculateNewRegimeTax(inputs.grossIncome, inputs.salaried ?? true);
  const oldRegime = calculateOldRegimeTax(inputs);

  let recommendedRegime: "new" | "old" | "either" = "either";
  let taxDifference = 0;

  if (newRegime.totalTax < oldRegime.totalTax) {
    recommendedRegime = "new";
    taxDifference = oldRegime.totalTax - newRegime.totalTax;
  } else if (oldRegime.totalTax < newRegime.totalTax) {
    recommendedRegime = "old";
    taxDifference = newRegime.totalTax - oldRegime.totalTax;
  }

  return {
    newRegime,
    oldRegime,
    recommendedRegime,
    taxDifference,
  };
}
