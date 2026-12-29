/**
 * The tax year every income-tax calculator is labelled with.
 *
 * This is the only place the year is written. Calculator notes and the rule
 * files all read it, so moving the library to the next financial year is a
 * change to this file plus a check that the slabs in tax-rules.ts still hold.
 *
 * From 1 April 2026 the Income-tax Act, 2025 replaces the 1961 Act and the
 * "assessment year" gives way to a single "tax year": income earned in
 * FY 2026-27 is taxed for tax year 2026-27. The new regime is now section 202
 * (old 115BAC) and the rebate section 156 (old 87A).
 *
 * Checked against incometaxindia.gov.in (Finance Bill 2026 / Finance Act 2026
 * First Schedule, and the section 156 page): the individual slabs, the
 * ₹75,000 standard deduction and the ₹60,000 rebate up to ₹12 lakh are the
 * same as for FY 2025-26, so the numbers in tax-rules.ts carry over.
 */
export const TAX_YEAR = {
  /** "FY 2026-27" */
  fy: "FY 2026-27",
  /** The old-Act label for the same year, for people who still search for it. */
  ay: "AY 2027-28",
  /** "FY 2026-27 (tax year 2026-27)" */
  label: "FY 2026-27 (tax year 2026-27)",
} as const;
