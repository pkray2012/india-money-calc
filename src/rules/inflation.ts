/**
 * Latest official inflation and policy rate, for "real return" figures. Read from the RBI's Monetary Policy Statement of
 * 7 October 2026 (MOSPI's site could not be loaded from where this was checked;
 * the RBI statement quotes MOSPI's CPI figure).
 */
export const LATEST_CPI_INFLATION = {
  /** Year-on-year CPI (Combined) inflation, percent. */
  rate: 4.8,
  month: "August 2026",
  source: "RBI Monetary Policy Statement, 7 October 2026",
  sourceUrl:
    "https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=63742",
  lastVerified: "2026-10-21",
} as const;

export const POLICY_REPO_RATE = {
  rate: 5.5,
  effectiveFrom: "2026-10-07",
  source: "RBI Monetary Policy Statement, 7 October 2026",
  sourceUrl:
    "https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=63742",
  lastVerified: "2026-10-21",
} as const;

/** Rate after income tax at the slab rate plus 4% cess, percent. */
export function postTaxRate(rate: number, slabRate: number): number {
  return rate * (1 - (slabRate * 1.04) / 100);
}

/** Real return: what the post-tax rate is worth after inflation, percent (can be negative). */
export function realReturn(
  rate: number,
  slabRate: number,
  inflation: number = LATEST_CPI_INFLATION.rate,
): number {
  return (
    ((1 + postTaxRate(rate, slabRate) / 100) / (1 + inflation / 100) - 1) * 100
  );
}
