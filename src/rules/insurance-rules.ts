/**
 * Statutory benchmarks and underwriting principles for Life, Health, and Term Insurance in India.
 *
 * Sources:
 *  - Insurance Regulatory and Development Authority of India (IRDAI)
 *  - Actuarial Society of India (ASI) Human Life Value standards
 *  - Section 80C, 80D, and 10(10D) of Income Tax Act, 1961
 */

export const INSURANCE_RULES = {
  governingAuthority: "Insurance Regulatory and Development Authority of India (IRDAI)",
  verifiedDate: "2026-10-01",
  sourceUrl: "https://irdai.gov.in",

  // Human Life Value (HLV) & Term Insurance Multipliers by Age
  recommendedIncomeMultipliers: [
    { minAge: 18, maxAge: 35, recommendedMultiplier: 20, minMultiplier: 15 },
    { minAge: 36, maxAge: 45, recommendedMultiplier: 15, minMultiplier: 10 },
    { minAge: 46, maxAge: 55, recommendedMultiplier: 10, minMultiplier: 7 },
    { minAge: 56, maxAge: 65, recommendedMultiplier: 5, minMultiplier: 3 },
  ],

  // Section 80D Deductions
  section80DCaps: {
    selfFamilyNonSenior: 25000,
    selfFamilySenior: 50000,
    parentsNonSenior: 25000,
    parentsSenior: 50000,
    preventiveHealthCheckupSublimit: 5000,
    maxCombinedDeduction: 100000, // Senior self + senior parents
  },

  // Medical Inflation Benchmarks in India
  medicalInflationPercent: 12.0, // Historical 12% - 14% hospitalisation inflation in India

  // Health Cover Base Guidelines by Metro Tier
  healthCoverageTiers: {
    tier1Metros: {
      minRecommendedCover: 1000000, // ₹10 Lakhs base floater
      idealCoverWithSuperTopUp: 2500000, // ₹25 Lakhs - ₹50 Lakhs
    },
    tier2AndOthers: {
      minRecommendedCover: 500000, // ₹5 Lakhs base floater
      idealCoverWithSuperTopUp: 1500000, // ₹15 Lakhs
    },
  },
};
