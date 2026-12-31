import { INSURANCE_RULES } from "../rules/insurance-rules.js";

export interface TermInsuranceInputs {
  age: number;
  gender: "male" | "female";
  isSmoker: boolean;
  annualIncome: number;
  coverageUptoAge?: number; // e.g. 60, 65, 70
  existingLoansLiabilities?: number;
  existingLifeCover?: number;
  customSumAssured?: number;
}

export interface TermInsuranceResult {
  age: number;
  gender: "male" | "female";
  isSmoker: boolean;
  annualIncome: number;
  coverageUptoAge: number;
  policyTenureYears: number;
  recommendedIncomeMultiplier: number;
  baseIncomeProtectionCover: number;
  existingLoans: number;
  existingLifeCover: number;
  recommendedSumAssured: number;
  selectedSumAssured: number;
  recommendationNotes: string[];
}

export function calculateTermInsurance(inputs: TermInsuranceInputs): TermInsuranceResult {
  const finiteOr = (value: number | undefined, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const age = Math.min(65, Math.max(18, Math.round(finiteOr(inputs.age, 18))));
  const income = Math.max(300000, finiteOr(inputs.annualIncome, 300000));
  const coverUpto = Math.min(
    85,
    Math.max(age + 5, Math.round(finiteOr(inputs.coverageUptoAge ?? 65, 65))),
  );
  const tenure = coverUpto - age;
  const isSmoker = !!inputs.isSmoker;
  const gender = inputs.gender;

  // Determine recommended multiplier based on age
  let multiplier = 15;
  for (const tier of INSURANCE_RULES.recommendedIncomeMultipliers) {
    if (age >= tier.minAge && age <= tier.maxAge) {
      multiplier = tier.recommendedMultiplier;
      break;
    }
  }

  const baseCover = income * multiplier;
  const liabilities = Math.max(0, finiteOr(inputs.existingLoansLiabilities ?? 0, 0));
  const existingCover = Math.max(0, finiteOr(inputs.existingLifeCover ?? 0, 0));

  // Recommended cover = (Income * Multiplier) + Debts - Existing Cover
  const rawSumAssured = Math.max(2500000, baseCover + liabilities - existingCover);
  // Round to nearest 5 Lakhs
  const recommendedCover = Math.round(rawSumAssured / 500000) * 500000;
  const customSumAssured = finiteOr(inputs.customSumAssured, Number.NaN);
  const sumAssured = Number.isFinite(customSumAssured)
    ? customSumAssured
      ? Math.max(1000000, customSumAssured)
      : recommendedCover
    : recommendedCover;

  const notes = [
    `Recommended life cover of ₹${(recommendedCover / 100000).toFixed(0)} Lakhs (${multiplier}x annual income + liabilities).`,
    `Policy coverage until age ${coverUpto} (${tenure} years duration) covers your peak earning and liability years.`,
    `Premiums vary by insurer, age, health and habits; get quotes. In the old regime they count towards the Section 80C limit of ₹1,50,000.`,
    `Death benefit is completely exempt from income tax in the hands of nominees under Section 10(10D).`,
  ];

  return {
    age,
    gender,
    isSmoker,
    annualIncome: income,
    coverageUptoAge: coverUpto,
    policyTenureYears: tenure,
    recommendedIncomeMultiplier: multiplier,
    baseIncomeProtectionCover: baseCover,
    existingLoans: liabilities,
    existingLifeCover: existingCover,
    recommendedSumAssured: recommendedCover,
    selectedSumAssured: sumAssured,
    recommendationNotes: notes,
  };
}
