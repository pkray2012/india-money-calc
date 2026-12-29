/**
 * Statutory rules and regulatory parameters for Indian Retirement and Pension systems.
 *
 * Sources:
 *  - Pension Fund Regulatory and Development Authority (PFRDA)
 *  - Ministry of Finance (National Pension System regulations)
 *  - Employees' Provident Fund Organisation (EPFO)
 *  - Income Tax Act, 1961 (Sections 80CCD(1), 80CCD(1B), 80CCD(2), 10(12A), 10(12B))
 */

/**
 * NPS exit rules from the PFRDA (Exits and Withdrawals under the National
 * Pension System) (Amendment) Regulations, 2025: Gazette of India
 * Extraordinary Part III Sec 4, No. 808, 15 December 2025, notification of
 * 12 December 2025, F. No. PFRDA/16/14/06/0009/2018-REG-EXIT, in force from
 * publication. Regulation 3 covers government sector subscribers,
 * regulation 4 non-government (All Citizen, corporate) subscribers.
 *
 *  - Normal exit (60 / superannuation; non-govt also after 15 years):
 *    govt "at least forty per cent" to annuity (unchanged);
 *    non-govt "at least twenty percent" to annuity.
 *  - Both: corpus not above ₹8 lakh can be withdrawn in full; above ₹8 lakh
 *    up to ₹12 lakh, up to ₹6 lakh lump sum and the rest as systematic unit
 *    redemption over at least six years or an annuity.
 *  - Premature exit: "at least eighty per cent" to annuity; full withdrawal
 *    if the corpus is ₹5 lakh or less.
 *  - Subscribers may stay in, or defer annuity or lump sum, until age 85.
 *
 * The tax exemption on the lump sum is income-tax law, not PFRDA's: the
 * amendment does not change it, so it stays at 60% of the corpus.
 */
export const NPS_EXIT_RULES = {
  minAnnuityPercent: { government: 40, nonGovernment: 20 },
  fullWithdrawalUpTo: 800000,
  partialBand: { upTo: 1200000, maxLumpSum: 600000, minPayoutYears: 6 },
  premature: { minAnnuityPercent: 80, fullWithdrawalUpTo: 500000 },
  maxAge: 85,
  taxFreeLumpSumPercent: 60,
  source: {
    label:
      "PFRDA (Exits and Withdrawals under the NPS) (Amendment) Regulations, 2025, Gazette of India No. 808, 15 December 2025",
    url: "https://www.pfrda.org.in/documents/33652/184762/Gazette+PFRDA+Exit+and+Withdrawals+under+the+NPS+Amendment+Regulations+2025.pdf",
    verified: "2026-10-21",
  },
} as const;

export type NpsSector = "government" | "nonGovernment";

export const NPS_RULES = {
  governingAuthority: "Pension Fund Regulatory and Development Authority (PFRDA)",
  entryAgeMin: 18,
  entryAgeMax: 85, // PFRDA press release, 19 Dec 2025: entry and exit age raised to 85
  retirementAgeDefault: 60,
  extensionAgeMax: NPS_EXIT_RULES.maxAge,

  // Tax Deductions
  section80CCD1B_Limit: 50000, // Exclusive additional deduction under Old Regime
  section80CCD2_EmployerLimitPrivate: 0.14, // 14% of Basic + DA for every employer under the new regime (Finance (No. 2) Act 2024)
  section80CCD2_CorporateMaxPercent: 0.10, // 10% for private employers under the old regime

  // Historical Asset Class Return Benchmarks (PFRDA reported multi-year averages)
  defaultExpectedReturns: {
    equitySchemeE: 12.0, // Historical 10-yr CAGR ~12-14%
    corporateDebtSchemeC: 8.5, // Corporate bonds
    governmentBondsSchemeG: 7.5, // G-Secs
    alternativeAssetsSchemeA: 8.0,
    balancedDefault: 10.0, // Standard 50E:30C:20G blend
  },

  // Annuity Service Provider (ASP) Benchmarks (LIC, SBI Life, HDFC Life, ICICI Pru)
  benchmarkAnnuityRates: {
    lifeWithReturnOfPurchasePrice: 6.25, // Most popular: pension for life + full corpus returned to nominee
    lifeWithoutReturn: 7.50, // Higher pension, but principal is retained by insurer on death
    jointLifeWithReturn: 6.00, // Pension continues to spouse, then corpus returned to children
  },

  verifiedDate: "2026-10-01",
  sourceUrl: "https://www.pfrda.org.in",
};

export const RETIREMENT_PLANNING_BENCHMARKS = {
  inflationRateDefault: 6.0, // Historical long-term CPI in India
  postRetirementLifeExpectancyYears: 25, // Assuming retirement at 60 and living until 85
  preRetirementReturnDefault: 11.0, // Well-diversified equity/debt accumulation
  postRetirementReturnDefault: 7.5, // Conservative fixed income / annuity / SCSS / SWP blend
  safeWithdrawalRatePercent: 4.0,
};
