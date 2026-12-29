import { calculateNewRegimeTax, calculateOldRegimeTax, type RegimeTaxBreakdown } from "./incomeTax.js";

export interface SalaryTdsInputs {
  grossMonthlySalary?: number;
  annualGrossSalary?: number;
  regime: "new" | "old" | "auto";
  monthsRemaining?: number; // 1 to 12, defaults to 12
  tdsAlreadyDeducted?: number; // TDS deducted in earlier months
  // Old regime declaration inputs
  hraExemption?: number;
  deduction80C?: number; // up to 1.5L
  deduction80D?: number; // health insurance
  homeLoanInterest24b?: number; // up to 2L
  nps80CCD1B?: number; // up to 50k
  otherDeductions?: number;
  otherIncomeReported?: number; // savings interest, capital gains, etc.
}

export interface SalaryTdsResult {
  annualGrossSalary: number;
  grossMonthlySalary: number;
  selectedRegime: "new" | "old";
  isRegimeOptimal: boolean;
  monthsRemaining: number;
  tdsAlreadyDeducted: number;
  activeRegimeBreakdown: RegimeTaxBreakdown;
  alternativeRegimeBreakdown: RegimeTaxBreakdown;
  annualTaxLiability: number;
  remainingTaxLiability: number;
  monthlyTdsDeduction: number;
  monthlyNetTakeHome: number;
  annualNetTakeHome: number;
  taxSavingsWithOptimalRegime: number;
  recommendedRegime: "new" | "old" | "either";
  explanation: string;
}

export function calculateSalaryTds(inputs: SalaryTdsInputs): SalaryTdsResult {
  let annualGross = 0;
  if (inputs.annualGrossSalary !== undefined && inputs.annualGrossSalary > 0) {
    annualGross = inputs.annualGrossSalary;
  } else if (inputs.grossMonthlySalary !== undefined && inputs.grossMonthlySalary > 0) {
    annualGross = inputs.grossMonthlySalary * 12;
  }
  annualGross = Math.max(0, annualGross);

  const monthlyGross = Math.round(annualGross / 12);
  const otherIncome = Math.max(0, inputs.otherIncomeReported ?? 0);
  const totalTaxableBase = annualGross + otherIncome;

  const monthsRemaining = Math.min(12, Math.max(1, inputs.monthsRemaining ?? 12));
  const tdsPaid = Math.max(0, inputs.tdsAlreadyDeducted ?? 0);

  // Calculate under New Regime
  const newRegimeTax = calculateNewRegimeTax(totalTaxableBase);

  // Calculate under Old Regime
  const oldRegimeTax = calculateOldRegimeTax({
    grossIncome: totalTaxableBase,
    hraExemption: inputs.hraExemption,
    deduction80C: inputs.deduction80C,
    deduction80D: inputs.deduction80D,
    homeLoanInterest24b: inputs.homeLoanInterest24b,
    nps80CCD1B: inputs.nps80CCD1B,
    otherDeductions: inputs.otherDeductions,
  });

  // Determine optimal regime
  let recommended: "new" | "old" | "either" = "new";
  let taxDiff = 0;

  if (newRegimeTax.totalTax < oldRegimeTax.totalTax) {
    recommended = "new";
    taxDiff = oldRegimeTax.totalTax - newRegimeTax.totalTax;
  } else if (oldRegimeTax.totalTax < newRegimeTax.totalTax) {
    recommended = "old";
    taxDiff = newRegimeTax.totalTax - oldRegimeTax.totalTax;
  } else {
    recommended = "either";
    taxDiff = 0;
  }

  // Selected regime
  let activeRegime: "new" | "old" = "new";
  if (inputs.regime === "auto") {
    activeRegime = recommended === "old" ? "old" : "new";
  } else {
    activeRegime = inputs.regime;
  }

  const activeBreakdown = activeRegime === "new" ? newRegimeTax : oldRegimeTax;
  const altBreakdown = activeRegime === "new" ? oldRegimeTax : newRegimeTax;

  const annualTax = activeBreakdown.totalTax;
  const remainingTax = Math.max(0, annualTax - tdsPaid);
  const monthlyTds = Math.round(remainingTax / monthsRemaining);
  const monthlyTakeHome = Math.max(0, monthlyGross - monthlyTds);
  const annualTakeHome = Math.max(0, annualGross - annualTax);

  const isOptimal = activeRegime === recommended || recommended === "either";

  let explanation = "";
  if (isOptimal) {
    explanation = `Under the ${activeRegime === "new" ? "New" : "Old"} Tax Regime, your annual tax liability is ₹${annualTax.toLocaleString("en-IN")}. Your employer must deduct ₹${monthlyTds.toLocaleString("en-IN")}/month across ${monthsRemaining} month(s) u/s 192.`;
  } else {
    explanation = `You selected the ${activeRegime === "new" ? "New" : "Old"} Regime, but switching to the ${recommended === "new" ? "New" : "Old"} Regime would save ₹${taxDiff.toLocaleString("en-IN")} annually in tax.`;
  }

  return {
    annualGrossSalary: annualGross,
    grossMonthlySalary: monthlyGross,
    selectedRegime: activeRegime,
    isRegimeOptimal: isOptimal,
    monthsRemaining,
    tdsAlreadyDeducted: tdsPaid,
    activeRegimeBreakdown: activeBreakdown,
    alternativeRegimeBreakdown: altBreakdown,
    annualTaxLiability: annualTax,
    remainingTaxLiability: remainingTax,
    monthlyTdsDeduction: monthlyTds,
    monthlyNetTakeHome: monthlyTakeHome,
    annualNetTakeHome: annualTakeHome,
    taxSavingsWithOptimalRegime: taxDiff,
    recommendedRegime: recommended,
    explanation,
  };
}
