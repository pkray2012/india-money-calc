import { GRATUITY_RULES } from "../rules/tax-rules.js";

export type GratuityEmployment = "permanent" | "fixedTerm";

/**
 * Wages for gratuity under s.2(88) of the Code on Social Security: basic +
 * DA (+ retaining allowance), plus any excluded allowances above 50% of the
 * total remuneration.
 */
export function gratuityWages(basicPlusDa: number, excludedAllowances: number): { wages: number; addedBack: number } {
  const basic = Math.max(0, basicPlusDa);
  const other = Math.max(0, excludedAllowances);
  const total = basic + other;
  const cap = (total * GRATUITY_RULES.wagesExclusionCapPercent) / 100;
  const addedBack = Math.max(0, Math.round(other - cap));
  return { wages: basic + addedBack, addedBack };
}

export interface GratuityInputs {
  monthlyBasicSalary: number; // Last drawn basic salary (+ DA if applicable)
  /** Monthly allowances excluded from wages (HRA, conveyance, etc.); the part above 50% of pay is added back. */
  monthlyExcludedAllowances?: number;
  /** Permanent (5-year rule) or fixed-term (no minimum service, pro rata). Default permanent. */
  employmentType?: GratuityEmployment;
  tenureYears: number; // full completed years
  tenureMonths?: number; // additional months in the final year (0-11)
  isCoveredUnderAct?: boolean; // default true (Payment of Gratuity Act 1972)
}

export interface GratuityResult {
  monthlyBasicSalary: number;
  inputYears: number;
  inputMonths: number;
  effectiveTenureYears: number;
  isCoveredUnderAct: boolean;
  isEligible: boolean; // 5+ years of continuous service, or any fixed-term service
  employmentType: GratuityEmployment;
  /** Monthly wages used: basic + DA plus any allowances added back under the 50% rule. */
  wagesForGratuity: number;
  allowancesAddedBack: number;

  // Calculations
  totalGratuityCalculated: number;
  taxExemptGratuity: number;
  taxableGratuity: number;
  statutoryLimit: number;
  formulaDescription: string;
}

export function calculateGratuity(inputs: GratuityInputs): GratuityResult {
  const employment: GratuityEmployment = inputs.employmentType === "fixedTerm" ? "fixedTerm" : "permanent";
  const { wages: basic, addedBack } = gratuityWages(inputs.monthlyBasicSalary, inputs.monthlyExcludedAllowances ?? 0);
  const years = Math.max(0, Math.floor(inputs.tenureYears));
  const months = Math.max(0, Math.min(11, Math.floor(inputs.tenureMonths ?? 0)));
  const isCovered = inputs.isCoveredUnderAct ?? true;

  // Tenure calculation:
  // For covered employees: > 6 months rounds up to next full year.
  // For non-covered employees: only completed full years count.
  let effectiveYears = years;
  if (isCovered) {
    if (months > GRATUITY_RULES.roundingThresholdMonths) {
      effectiveYears = years + 1;
    }
  }

  // Minimum eligibility is 5 continuous years of service
  // Note: Even if effective rounded years is 5 (e.g. 4 years 7 months), courts and statutory authorities generally require 5 completed calendar years (4 yrs 240 days under section 2A).
  // Fixed-term employees: s.53(1) second proviso waives the five years.
  const isEligible = employment === "fixedTerm" || years > 4 || (years === 4 && months >= 8); // 4 years 240 days in 5-day week

  let totalGratuityCalculated = 0;
  let formulaDesc = "";

  if (employment === "fixedTerm") {
    // s.53(2) third proviso: fixed-term employees are paid pro rata, so the
    // service counts in months rather than rounded years.
    const serviceYears = years + months / 12;
    effectiveYears = Number(serviceYears.toFixed(2));
    totalGratuityCalculated = Math.round((15 * basic * serviceYears) / 26);
    formulaDesc = `(15 × ₹${basic.toLocaleString("en-IN")} × ${effectiveYears} years, pro rata) ÷ 26 working days`;
  } else if (isCovered) {
    // Statutory formula: (15 * Last Basic * Tenure) / 26
    totalGratuityCalculated = Math.round((15 * basic * effectiveYears) / 26);
    formulaDesc = `(15 × ₹${basic.toLocaleString("en-IN")} × ${effectiveYears} years) ÷ 26 working days`;
  } else {
    // Non-covered formula: (15 * Average Basic * Tenure) / 30 = Half month's salary per completed year
    totalGratuityCalculated = Math.round((15 * basic * years) / 30);
    formulaDesc = `(15 × ₹${basic.toLocaleString("en-IN")} × ${years} completed years) ÷ 30 days`;
  }

  // Tax exemption under Section 10(10): maximum ₹20 Lakhs
  const taxExemptGratuity = Math.min(totalGratuityCalculated, GRATUITY_RULES.statutoryExemptionLimit);
  const taxableGratuity = Math.max(0, totalGratuityCalculated - taxExemptGratuity);

  return {
    monthlyBasicSalary: basic,
    inputYears: years,
    inputMonths: months,
    effectiveTenureYears: isCovered || employment === "fixedTerm" ? effectiveYears : years,
    isCoveredUnderAct: isCovered,
    isEligible,
    employmentType: employment,
    wagesForGratuity: basic,
    allowancesAddedBack: addedBack,
    totalGratuityCalculated,
    taxExemptGratuity,
    taxableGratuity,
    statutoryLimit: GRATUITY_RULES.statutoryExemptionLimit,
    formulaDescription: formulaDesc,
  };
}
