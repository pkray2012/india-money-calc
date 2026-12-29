import { calculateNewRegimeTax, calculateOldRegimeTax } from "./incomeTax.js";
import { PROFESSIONAL_TAX_RULES } from "../rules/tax-rules.js";

export interface SalaryInputs {
  annualCtc: number;
  basicPercent?: number; // e.g. 40 or 50 (% of CTC), default 50
  hraPercent?: number; // e.g. 20 or 25 (% of CTC), default 25
  includeEmployerPfInCtc?: boolean; // default true
  includeGratuityInCtc?: boolean; // default true (~4.81% of basic)
  deductPf?: boolean; // default true (12% of basic)
  annualProfessionalTax?: number; // default ₹2,400
  otherAnnualDeductions?: number; // insurance / perks / misc
  taxRegime?: "new" | "old"; // default "new"
}

export interface SalaryComponent {
  label: string;
  monthly: number;
  annual: number;
  percentOfCtc: number;
}

export interface SalaryBreakdown {
  annualCtc: number;
  monthlyCtc: number;

  // Earnings (Gross)
  basicSalary: SalaryComponent;
  hra: SalaryComponent;
  specialAllowance: SalaryComponent;
  annualGrossSalary: number;
  monthlyGrossSalary: number;

  // Deductions from Employee
  employeePf: SalaryComponent;
  professionalTax: SalaryComponent;
  incomeTaxTds: SalaryComponent;
  otherDeductions: SalaryComponent;
  totalMonthlyDeductions: number;
  totalAnnualDeductions: number;

  // Employer Contributions (part of CTC)
  employerPf: SalaryComponent;
  gratuityComponent: SalaryComponent;
  totalEmployerContributions: number;

  // Net Take-Home Pay
  monthlyTakeHome: number;
  annualTakeHome: number;
  takeHomePercent: number;

  // Tax details
  selectedRegime: "new" | "old";
  annualTaxLiability: number;
  monthlyTaxTds: number;
}

export function calculateSalaryTakeHome(inputs: SalaryInputs): SalaryBreakdown {
  const ctc = Math.max(0, inputs.annualCtc);
  const basicPct = Math.min(100, Math.max(10, inputs.basicPercent ?? 50));
  const hraPct = Math.min(100 - basicPct, Math.max(0, inputs.hraPercent ?? 25));
  const includeEmployerPf = inputs.includeEmployerPfInCtc ?? true;
  const includeGratuity = inputs.includeGratuityInCtc ?? true;
  const deductPf = inputs.deductPf ?? true;
  const pTaxAnnual = Math.min(
    PROFESSIONAL_TAX_RULES.statutoryMaxPerYear,
    Math.max(0, inputs.annualProfessionalTax ?? PROFESSIONAL_TAX_RULES.defaultAnnual),
  );
  const otherDeductionsAnnual = Math.max(0, inputs.otherAnnualDeductions ?? 0);
  const taxRegime = inputs.taxRegime ?? "new";

  const basicAnnual = Math.round((ctc * basicPct) / 100);
  const hraAnnual = Math.round((ctc * hraPct) / 100);

  // PF calculation: 12% of basic
  const annualPfAmount = deductPf ? Math.round(basicAnnual * 0.12) : 0;
  const employerPfAnnual = includeEmployerPf && deductPf ? annualPfAmount : 0;

  // Gratuity provision: (15 / 26) * (Basic / 12) * 12 months = 4.8077% of Basic
  const gratuityAnnual = includeGratuity ? Math.round(basicAnnual * (15 / 26 / 12)) : 0;

  // Special allowance is the balancing figure so that Total Cost to Company = CTC
  // CTC = Basic + HRA + Special Allowance + Employer PF + Gratuity Provision
  const specialAllowanceAnnual = Math.max(
    0,
    ctc - (basicAnnual + hraAnnual + employerPfAnnual + gratuityAnnual),
  );

  // Gross Salary = Basic + HRA + Special Allowance
  const grossAnnual = basicAnnual + hraAnnual + specialAllowanceAnnual;
  const grossMonthly = Math.round(grossAnnual / 12);

  // Income Tax (TDS) based on gross salary under chosen regime
  let annualTax = 0;
  if (taxRegime === "new") {
    annualTax = calculateNewRegimeTax(grossAnnual).totalTax;
  } else {
    // Under Old Regime, employee PF qualifies for Section 80C deduction!
    annualTax = calculateOldRegimeTax({
      grossIncome: grossAnnual,
      deduction80C: annualPfAmount,
      hraExemption: 0,
    }).totalTax;
  }

  const monthlyTax = Math.round(annualTax / 12);
  const employeePfMonthly = Math.round(annualPfAmount / 12);
  const pTaxMonthly = Math.round(pTaxAnnual / 12);
  const otherDeductionsMonthly = Math.round(otherDeductionsAnnual / 12);

  const totalMonthlyDeductions = employeePfMonthly + pTaxMonthly + monthlyTax + otherDeductionsMonthly;
  const totalAnnualDeductions = annualPfAmount + pTaxAnnual + annualTax + otherDeductionsAnnual;

  const monthlyTakeHome = Math.max(0, grossMonthly - totalMonthlyDeductions);
  const annualTakeHome = monthlyTakeHome * 12;
  const takeHomePercent = ctc > 0 ? Number(((annualTakeHome / ctc) * 100).toFixed(1)) : 0;

  const toComponent = (label: string, annualVal: number): SalaryComponent => ({
    label,
    annual: annualVal,
    monthly: Math.round(annualVal / 12),
    percentOfCtc: ctc > 0 ? Number(((annualVal / ctc) * 100).toFixed(1)) : 0,
  });

  return {
    annualCtc: ctc,
    monthlyCtc: Math.round(ctc / 12),
    basicSalary: toComponent("Basic Salary", basicAnnual),
    hra: toComponent("House Rent Allowance (HRA)", hraAnnual),
    specialAllowance: toComponent("Special Allowance", specialAllowanceAnnual),
    annualGrossSalary: grossAnnual,
    monthlyGrossSalary: grossMonthly,
    employeePf: toComponent("Employee EPF (12%)", annualPfAmount),
    professionalTax: toComponent("Professional Tax", pTaxAnnual),
    incomeTaxTds: toComponent("Income Tax (TDS)", annualTax),
    otherDeductions: toComponent("Other Deductions", otherDeductionsAnnual),
    totalMonthlyDeductions,
    totalAnnualDeductions,
    employerPf: toComponent("Employer EPF Contribution", employerPfAnnual),
    gratuityComponent: toComponent("Gratuity Provision", gratuityAnnual),
    totalEmployerContributions: employerPfAnnual + gratuityAnnual,
    monthlyTakeHome,
    annualTakeHome,
    takeHomePercent,
    selectedRegime: taxRegime,
    annualTaxLiability: annualTax,
    monthlyTaxTds: monthlyTax,
  };
}
