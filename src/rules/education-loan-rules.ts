/**
 * Government rules the education loan calculator shows: the Section 80E
 * deduction for interest on a higher-education loan, and the PM-Vidyalaxmi
 * scheme. Every figure here was read on a government site (incometax.gov.in,
 * pib.gov.in) on `lastVerified`; nothing is taken from news or blogs.
 *
 * What could NOT be confirmed on an official page that loaded:
 *  - the 8-year limit on the 80E deduction, and the definitions of
 *    "relative" and "higher education" (they sit in the Act's own text;
 *    incometaxindia.gov.in returned 403 and the e-Gazette copy failed);
 *  - the section number under the Income-tax Act, 2025.
 * The 8-year window is therefore shown as "per the Act, not verified here"
 * and can be switched off; no new-Act section number is shown.
 */

export const SECTION_80E = {
  lastVerified: "2026-10-21",
  /** Confirmed: the deduction is the total interest paid, with no rupee cap. */
  rupeeCap: null,
  /** Confirmed: listed only under "Tax deductions available to a taxpayer opting for the Old Tax Regime". */
  oldRegimeOnly: true,
  /**
   * NOT confirmed on an official page we could load. The commonly cited
   * limit, shown with a "not verified" label and switchable off.
   */
  claimYears: 8,
  claimYearsVerified: false,
  quotes: {
    limit:
      "Section 80E Deduction towards interest payments made on loan for higher education of Self or relative | Total amount paid towards interest on loan taken",
    lender:
      "amount paid during the year by way of interest on loan taken from any financial institution or approved charitable institution for the purpose of pursuing higher education of self or relative which is eligible for deduction u/s 80E",
    huf: "Deduction u/s 80E is not allowed to HUF.",
    newAct: "The 1961 Act stands repealed on the 01.04.2026",
  },
  sources: {
    portal: "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1",
    itrInstructions:
      "https://www.incometax.gov.in/iec/foportal/sites/default/files/2021-05/Instructions_ITR4_AY2020_21.pdf",
    itr2Instructions:
      "https://www.incometax.gov.in/iec/foportal/sites/default/files/2021-05/Instructions_ITR2_AY2020_21_V1_0.pdf",
    newAct: "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/objective-and-scope-new-act",
  },
} as const;

export const PM_VIDYALAXMI = {
  lastVerified: "2026-10-21",
  /** Interest subvention, percent a year, during the moratorium. */
  subventionPercent: 3,
  /** On loans up to this amount. */
  subventionLoanCap: 1000000,
  /** For students with annual family income up to this amount. */
  subventionIncomeCap: 800000,
  /** Credit guarantee share of outstanding default, for loans up to the cap below. */
  guaranteePercent: 75,
  guaranteeLoanCap: 750000,
  /** Related CSIS scheme: full subvention during moratorium for family income up to this amount. */
  csisIncomeCap: 450000,
  csisLoanCap: 1000000,
  /** Rate cap: the bank's EBLR plus this spread. */
  rateCapSpreadOverEblr: 0.5,
  /** Repayment up to this many years, excluding the moratorium (course + 1 year). */
  maxRepaymentYears: 15,
  quotes: {
    subvention:
      "for students having an annual family income of up to ₹ 8 lakhs, and not eligible for benefits under any other government scholarship or interest subvention schemes, 3 percent interest subvention for loan up to ₹ 10 lakhs will also be provided during moratorium period",
    guarantee: "For loan amount up to ₹ 7.5 lakhs, the student will also be eligible for a credit guarantee of 75% of outstanding default",
    collateral:
      "collateral free, guarantor free loan from banks and financial institutions to cover full amount of tuition fees and other expenses related to the course",
    institutions:
      "all HEIs, government and private, that are ranked within the top 100 in NIRF in overall, category-specific and domain specific rankings; state government HEIs ranked in 101-200 in NIRF and all central government governed institutions",
    rateCap:
      "The interest rates charged on the educational loan under the scheme will be capped at the individual bank's Externally Benchmarked Lending Rate (EBLR) + 0.5%.",
    repayment: "The repayment period of the education loan would be up to 15 years excluding the moratorium period (course period + 1 year)",
    academic:
      "The release of interest subvention under the Scheme from 2nd year onwards is subject to satisfactory academic performance of the student",
    csis:
      "students with annual family income up to ₹ 4.5 lakhs and pursuing technical/ professional courses from approved institutions get full interest subvention during moratorium period for education loans up to ₹ 10 lakhs",
  },
  sources: {
    cabinet: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2071131",
    lokSabha: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2290079",
    pressNote: "https://www.pib.gov.in/PressNoteDetails.aspx?NoteId=159363&ModuleId=3&reg=3&lang=1",
    /** Official portal (named in the PIB reply). It did not load from our checker, so no figure is taken from it. */
    portal: "https://pmvidyalaxmi.co.in",
  },
} as const;
