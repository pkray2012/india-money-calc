/**
 * Health cover suggestion amounts for the "how much health insurance" calculator.
 *
 * These are this library's planning assumptions, not IRDAI rules or insurer
 * figures. They follow one idea: a base policy should pay for an ordinary
 * hospital stay in your city without dipping into savings, and a super
 * top-up (with a deductible equal to the base cover) handles the rare large
 * bill. Bigger cities have higher hospital charges; larger and older
 * families claim more often. Edit the numbers here and the calculator follows.
 */

export type CityTier = "metro" | "tier2" | "tier3";

export const HEALTH_COVER_CONFIG = {
  /** Base family floater by city, for a family of up to 3 with everyone below 45. */
  baseByCity: { metro: 1000000, tier2: 750000, tier3: 500000 } as Record<
    CityTier,
    number
  >,
  /** Added to the base when the family floater covers 4 or more people. */
  largeFamilyExtra: 500000,
  largeFamilySize: 4,
  /** Added to the base when the eldest person on the floater is this age or older. */
  olderAge: 45,
  olderExtra: 500000,
  /** Super top-up on the floater, by city. Its deductible is the base cover. */
  superTopUpByCity: {
    metro: 2500000,
    tier2: 2000000,
    tier3: 1500000,
  } as Record<CityTier, number>,
  /** Separate policy for parents (claims at older ages would use up a shared floater). */
  parentsBaseByCity: { metro: 1000000, tier2: 750000, tier3: 500000 } as Record<
    CityTier,
    number
  >,
  parentsSuperTopUp: 1500000,
  /** Suggestions are rounded to this. */
  roundTo: 250000,
  basis:
    "Planning assumptions: a base cover sized for an ordinary hospital stay in your city, plus a super top-up for a large bill. They are not insurer or IRDAI figures.",
} as const;

/**
 * Section 80D limits (old tax regime only), as listed on the Income Tax
 * Department's e-filing help page.
 */
export const SECTION_80D = {
  selfFamily: 25000,
  selfFamilySenior: 50000,
  parents: 25000,
  parentsSenior: 50000,
  preventiveCheckup: 5000,
  sourceUrl:
    "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1",
  verifiedOn: "2026-10-21",
} as const;
