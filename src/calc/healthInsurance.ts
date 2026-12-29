import { INSURANCE_RULES } from "../rules/insurance-rules.js";

export type CityTier = "tier1" | "tier2";

export interface HealthInsuranceInputs {
  eldestMemberAge: number;
  hasSpouse?: boolean;
  childrenCount?: number; // 0 to 4
  dependentParentsCount?: number; // 0, 1, or 2
  parentsAge?: number;
  cityTier?: CityTier;
  existingEmployerCover?: number;
  taxSlabPercent?: number; // default 30%
  /** Premium the user has been quoted for the family policies, a year. Never estimated. */
  quotedPremium?: number;
  quotedParentsPremium?: number;
}

export interface PolicyTierEstimate {
  planType: string;
  sumInsured: number;
  deductible: number;
  /** Section 80D limit for this policy's premium (old regime). */
  deductionCap80D: number;
  purpose: string;
}

export interface HealthInsuranceResult {
  eldestAge: number;
  totalFamilyMembersCovered: number;
  cityTier: CityTier;
  recommendedBaseFloaterCover: number;
  recommendedSuperTopUpCover: number;
  totalEffectiveHealthcareCover: number;
  plans: PolicyTierEstimate[];
  totalAnnualPremium: number;
  total80dDeductionEligible: number;
  annualTaxSavings: number;
  netCostAfterTax: number;
  underwritingAdvice: string[];
}

export function calculateHealthInsurance(inputs: HealthInsuranceInputs): HealthInsuranceResult {
  const eldestAge = Math.min(75, Math.max(18, Math.round(inputs.eldestMemberAge)));
  const hasSpouse = inputs.hasSpouse !== false;
  const kids = Math.min(4, Math.max(0, inputs.childrenCount ?? 1));
  const parentsCount = Math.min(2, Math.max(0, inputs.dependentParentsCount ?? 0));
  const parentsAge = Math.min(90, Math.max(50, Math.round(inputs.parentsAge ?? 62)));
  const city = inputs.cityTier ?? "tier1";
  const taxSlab = Math.max(0, inputs.taxSlabPercent ?? 30);
  const effectiveSlabWithCess = (taxSlab * 1.04) / 100;

  // Family floater member count (excluding parents - best practice is separate senior policy)
  const floaterMembers = 1 + (hasSpouse ? 1 : 0) + kids;

  // Recommended base cover based on city tier
  const baseCover =
    city === "tier1"
      ? INSURANCE_RULES.healthCoverageTiers.tier1Metros.minRecommendedCover // ₹10L
      : INSURANCE_RULES.healthCoverageTiers.tier2AndOthers.minRecommendedCover; // ₹5L

  // Super top-up cover: ₹25L or ₹50L with deductible equal to base cover
  const superTopUpCover = city === "tier1" ? 2500000 : 1500000;
  const deductible = baseCover;

  // This library has no sourced premium data, so premiums are never estimated here.
  // When the user enters premiums they have been quoted, Section 80D is worked out on them.
  const quoted = Math.max(0, inputs.quotedPremium ?? 0);
  const quotedParents = parentsCount > 0 ? Math.max(0, inputs.quotedParentsPremium ?? 0) : 0;
  const isSeniorParents = parentsAge >= 60;
  const selfFamilyCap = eldestAge >= 60 ? INSURANCE_RULES.section80DCaps.selfFamilySenior : INSURANCE_RULES.section80DCaps.selfFamilyNonSenior;
  const parentsCap = isSeniorParents ? INSURANCE_RULES.section80DCaps.parentsSenior : INSURANCE_RULES.section80DCaps.parentsNonSenior;
  const selfFamily80D = Math.min(selfFamilyCap, quoted);
  const parents80D = Math.min(parentsCap, quotedParents);

  const plans: PolicyTierEstimate[] = [
    {
      planType: "Family Floater (Base Policy)",
      sumInsured: baseCover,
      deductible: 0,
      deductionCap80D: selfFamilyCap,
      purpose: "Covers hospital stays, day-care procedures, ICU charges and pre/post hospitalisation expenses.",
    },
    {
      planType: "Super Top-Up",
      sumInsured: superTopUpCover,
      deductible: deductible,
      deductionCap80D: selfFamilyCap,
      purpose: "Pays once the year's medical bills cross the deductible, for a large hospital bill.",
    },
  ];
  if (parentsCount > 0) {
    plans.push({
      planType: `Separate Policy for ${parentsCount === 1 ? "a Parent" : "Parents"}`,
      sumInsured: 500000,
      deductible: 0,
      deductionCap80D: parentsCap,
      purpose: "Keeps parents' claims from using up your family floater.",
    });
  }

  const totalPremium = quoted + quotedParents;
  const totalEligible80D = selfFamily80D + parents80D;
  const taxSaved = Math.round(totalEligible80D * effectiveSlabWithCess);
  const netCost = totalPremium - taxSaved;

  const advice = [
    `Always keep parents on a separate standalone policy rather than adding them to your family floater. The floater premium is priced on the eldest member's age.`,
    `Combine a ₹${(baseCover / 100000).toFixed(0)} Lakh base policy with a ₹${(superTopUpCover / 100000).toFixed(0)} Lakh Super Top-Up to get ₹${((baseCover + superTopUpCover) / 100000).toFixed(0)} Lakhs total cover for a fraction of base policy cost.`,
    `Employer group health insurance lapses immediately when changing jobs or upon retirement. Having a personal retail policy maintains uninterrupted waiting periods.`,
    `Section 80D (old regime) allows up to ₹${selfFamilyCap.toLocaleString("en-IN")} for your family's premiums${parentsCount > 0 ? ` and up to ₹${parentsCap.toLocaleString("en-IN")} for parents` : ""}. Premiums vary by insurer and health; get quotes.`,
  ];

  return {
    eldestAge,
    totalFamilyMembersCovered: floaterMembers + parentsCount,
    cityTier: city,
    recommendedBaseFloaterCover: baseCover,
    recommendedSuperTopUpCover: superTopUpCover,
    totalEffectiveHealthcareCover: baseCover + superTopUpCover,
    plans,
    totalAnnualPremium: totalPremium,
    total80dDeductionEligible: totalEligible80D,
    annualTaxSavings: taxSaved,
    netCostAfterTax: netCost,
    underwritingAdvice: advice,
  };
}
