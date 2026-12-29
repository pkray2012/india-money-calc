import { calculateTermInsurance } from "./termInsurance.js";

export interface LifeInsuranceComparisonInputs {
  age: number;
  annualBudgetOrPremium: number; // e.g. ₹1,00,000/yr
  tenureYears?: number; // e.g. 25 years
  endowmentEstimatedReturnRate?: number; // default 5.0%
  mutualFundReturnRate?: number; // default 11.5%
}

export interface LifeStrategyResult {
  strategyName: string;
  annualExpenditure: number;
  totalOutflowOverTenure: number;
  lifeCoverAmount: number;
  maturityCorpusAtEnd: number;
  deathBenefitAvailable: number;
  internalRateOfReturnPercent: number;
  taxStatusMaturity: string;
  keyVerdict: string;
}

export interface LifeInsuranceComparisonResult {
  age: number;
  tenureYears: number;
  annualAmount: number;
  termPlusSip: LifeStrategyResult;
  endowmentPlan: LifeStrategyResult;
  maturityWealthDifference: number;
  lifeCoverMultiplierAdvantage: number;
  recommendationSummary: string;
}

export function calculateLifeInsuranceComparison(
  inputs: LifeInsuranceComparisonInputs,
): LifeInsuranceComparisonResult {
  const age = Math.min(60, Math.max(18, Math.round(inputs.age)));
  const annualAmount = Math.max(20000, inputs.annualBudgetOrPremium);
  const tenure = Math.min(40, Math.max(10, Math.round(inputs.tenureYears ?? 25)));

  const endowmentIrr = inputs.endowmentEstimatedReturnRate ?? 5.0;
  const mfRate = inputs.mutualFundReturnRate ?? 11.5;

  // 1. Traditional Endowment / Money-Back Model
  // Traditional plans in India typically offer 10x to 12x annual premium as Sum Assured
  const endowmentCover = annualAmount * 10;
  const totalOutflow = annualAmount * tenure;

  // Maturity calculation for endowment at 5% compounding
  const rEndow = endowmentIrr / 100;
  const endowmentMaturity = Math.round(
    rEndow > 0 ? annualAmount * (((Math.pow(1 + rEndow, tenure) - 1) / rEndow) * (1 + rEndow)) : annualAmount * tenure,
  );

  // 2. Buy Term + Invest the Difference (BTID) Model
  // Provide ₹1 Crore (or at least 5x endowment cover) pure term plan
  const termCover = Math.max(10000000, endowmentCover * 5);
  const termResult = calculateTermInsurance({
    age,
    gender: "male",
    isSmoker: false,
    annualIncome: annualAmount * 10,
    coverageUptoAge: age + tenure,
    customSumAssured: termCover,
  });

  const termAnnualPremium = Math.min(annualAmount * 0.35, roughTermPremium(age, termResult.selectedSumAssured, termResult.policyTenureYears));
  const balanceInvestedInMf = Math.max(0, annualAmount - termAnnualPremium);

  // Monthly SIP into Mutual Fund from remaining annual amount
  const monthlySip = Math.round(balanceInvestedInMf / 12);
  const rMfMonthly = mfRate / 1200;
  const totalMonths = tenure * 12;
  const mfMaturity = Math.round(
    rMfMonthly > 0 ? monthlySip * (((Math.pow(1 + rMfMonthly, totalMonths) - 1) / rMfMonthly) * (1 + rMfMonthly)) : monthlySip * totalMonths,
  );

  const endowmentStrategy: LifeStrategyResult = {
    strategyName: "Traditional Endowment / Money-Back Plan",
    annualExpenditure: annualAmount,
    totalOutflowOverTenure: totalOutflow,
    lifeCoverAmount: endowmentCover,
    maturityCorpusAtEnd: endowmentMaturity,
    deathBenefitAvailable: endowmentCover,
    internalRateOfReturnPercent: endowmentIrr,
    taxStatusMaturity: "Exempt u/s 10(10D) if premium <= 10% sum assured / ₹5L cap.",
    keyVerdict: "Sub-par returns that barely beat inflation, bundled with inadequate life cover.",
  };

  const termPlusSipStrategy: LifeStrategyResult = {
    strategyName: "Term Insurance + Mutual Fund SIP (BTID)",
    annualExpenditure: annualAmount,
    totalOutflowOverTenure: totalOutflow,
    lifeCoverAmount: termCover,
    maturityCorpusAtEnd: mfMaturity,
    deathBenefitAvailable: termCover + mfMaturity,
    internalRateOfReturnPercent: mfRate,
    taxStatusMaturity: "LTCG taxed at 12.5% on mutual fund gains above ₹1.25 Lakhs.",
    keyVerdict: "Maximum financial protection for family combined with superior long-term wealth creation.",
  };

  const wealthDiff = Math.max(0, mfMaturity - endowmentMaturity);
  const coverMultiplier = Math.round(termCover / endowmentCover);

  const recommendation = `By splitting your ₹${annualAmount.toLocaleString("en-IN")}/year budget into Pure Term Insurance (₹${termAnnualPremium.toLocaleString("en-IN")}/year for ₹${(termCover / 10000000).toFixed(1)} Crore cover) and investing the remaining ₹${balanceInvestedInMf.toLocaleString("en-IN")}/year in Mutual Funds, you secure ${coverMultiplier}x higher life cover and build ₹${wealthDiff.toLocaleString("en-IN")} more wealth at maturity than an endowment policy.`;

  return {
    age,
    tenureYears: tenure,
    annualAmount,
    termPlusSip: termPlusSipStrategy,
    endowmentPlan: endowmentStrategy,
    maturityWealthDifference: wealthDiff,
    lifeCoverMultiplierAdvantage: coverMultiplier,
    recommendationSummary: recommendation,
  };
}

/**
 * A rough term premium used only to split the budget in the term + SIP
 * comparison above. It is a modelling assumption, not sourced insurer data:
 * about ₹6,500 per ₹1 crore at age 25, rising 6% a year of age, 15% more for
 * terms over 35 years, plus 18% GST. Real quotes vary by insurer and health.
 */
function roughTermPremium(age: number, sumAssured: number, tenureYears: number): number {
  let perCrore = 6500 * Math.pow(1.06, age - 25);
  if (tenureYears > 35) perCrore *= 1.15;
  return Math.round(perCrore * (sumAssured / 10000000) * 1.18);
}
