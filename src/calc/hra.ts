import { HRA_RULES } from "../rules/tax-rules.js";

export interface HraInputs {
  basicSalary: number; // annual or monthly based on period
  hraReceived: number;
  rentPaid: number;
  isMetro: boolean; // true for the eight 50% cities in HRA_RULES.fiftyPercentCities; false otherwise
  period?: "monthly" | "annual"; // default "monthly"
}

export interface HraRuleItem {
  ruleName: string;
  amount: number;
  isLimitingFactor: boolean;
}

export interface HraResult {
  period: "monthly" | "annual";
  annualBasicSalary: number;
  annualHraReceived: number;
  annualRentPaid: number;
  isMetro: boolean;

  // Rule 2A 3 statutory limbs (annualized)
  actualHra: HraRuleItem;
  rentMinusTenPercentBasic: HraRuleItem;
  citySalaryLimit: HraRuleItem;

  // Results
  exemptHraAnnual: number;
  exemptHraMonthly: number;
  taxableHraAnnual: number;
  taxableHraMonthly: number;

  // Estimated tax saved (illustrative based on 20% or 30% tax brackets)
  taxSavedAt20Percent: number;
  taxSavedAt30Percent: number;
}

export function calculateHraExemption(inputs: HraInputs): HraResult {
  const period = inputs.period ?? "monthly";
  const multiplier = period === "monthly" ? 12 : 1;

  const annualBasic = Math.max(0, inputs.basicSalary * multiplier);
  const annualHra = Math.max(0, inputs.hraReceived * multiplier);
  const annualRent = Math.max(0, inputs.rentPaid * multiplier);
  const isMetro = Boolean(inputs.isMetro);

  // Condition 1: Actual HRA received
  const cond1 = annualHra;

  // Condition 2: Actual rent paid minus 10% of basic salary
  const tenPercentBasic = annualBasic * HRA_RULES.basicSalaryThresholdPercent;
  const cond2 = Math.max(0, annualRent - tenPercentBasic);

  // Condition 3: 50% of basic (metro) or 40% of basic (non-metro)
  const cityRate = isMetro ? HRA_RULES.metroPercent : HRA_RULES.nonMetroPercent;
  const cond3 = Math.round(annualBasic * cityRate);

  // Exemption is the MINIMUM of the three
  const exemptHraAnnual = Math.min(cond1, cond2, cond3);
  const taxableHraAnnual = Math.max(0, annualHra - exemptHraAnnual);

  const exemptHraMonthly = Math.round(exemptHraAnnual / 12);
  const taxableHraMonthly = Math.round(taxableHraAnnual / 12);

  // Identify which condition was limiting
  const isMin = (val: number) => val === exemptHraAnnual;

  return {
    period,
    annualBasicSalary: annualBasic,
    annualHraReceived: annualHra,
    annualRentPaid: annualRent,
    isMetro,
    actualHra: {
      ruleName: "Actual HRA received from employer",
      amount: cond1,
      isLimitingFactor: isMin(cond1),
    },
    rentMinusTenPercentBasic: {
      ruleName: `Rent paid minus 10% of basic salary (₹${Math.round(annualRent).toLocaleString("en-IN")} - ₹${Math.round(tenPercentBasic).toLocaleString("en-IN")})`,
      amount: cond2,
      isLimitingFactor: isMin(cond2),
    },
    citySalaryLimit: {
      ruleName: `${isMetro ? "50%" : "40%"} of basic salary (${isMetro ? "one of the eight 50% cities" : "any other city"})`,
      amount: cond3,
      isLimitingFactor: isMin(cond3),
    },
    exemptHraAnnual,
    exemptHraMonthly,
    taxableHraAnnual,
    taxableHraMonthly,
    taxSavedAt20Percent: Math.round(exemptHraAnnual * 0.208), // 20% + 4% cess
    taxSavedAt30Percent: Math.round(exemptHraAnnual * 0.312), // 30% + 4% cess
  };
}
