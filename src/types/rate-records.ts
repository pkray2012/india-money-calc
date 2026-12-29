/**
 * Shapes of bank rate records that some calculators accept as input.
 *
 * This library ships no bank rate data: the calculators that compare banks
 * (FD comparison, lowest loan rate) take the records as arguments, so callers
 * bring their own data, read from each bank's official rate page.
 */

/** Kind of institution behind a rate record. */
export type SavingsBankType =
  | "psu"
  | "private"
  | "small_finance"
  | "payments"
  | "post_office"
  /** Company (NBFC / housing finance company) deposits: not covered by DICGC insurance. */
  | "company";

export type LoanProduct =
  | "home-loan"
  | "personal-loan"
  | "car-loan"
  | "education-loan"
  | "gold-loan"
  | "used-car-loan"
  | "two-wheeler-loan";

/** One lender's published "starting from" rate for one loan product. */
export interface LoanRateRecord {
  slug: string;
  name: string;
  shortName: string;
  type: SavingsBankType;
  product: LoanProduct;
  /** Lowest published annual rate, percent. */
  startingRate: number;
  /** Highest published rate, where the bank shows a range. */
  maxRate: number | null;
  /** Note on what the starting rate depends on. */
  rateNote?: string;
  /**
   * Set when the bank publishes no card rate and the figures are its
   * disclosed range of rates actually charged in a past period (RBI's
   * rate-range disclosure). The value names that period. "Lowest rate"
   * helpers skip these records.
   */
  realisedPeriod?: string;
  /** Shown beside the rate when the bank's page lags a change in its benchmark. */
  benchmarkNote?: string;
  /** The bank's own wording for the processing fee, where published. */
  processingFee?: string;
  sourceUrl: string;
  feeSourceUrl?: string;
  effectiveFrom: string | null;
  lastVerified: string;
  previous?: { startingRate: number; lastVerified: string };
  /** Where the summary rate applies, for education loans. */
  educationScope?: "india" | "abroad" | "both";
}

export type FdTenure = 1 | 2 | 3 | 5;

export interface FdTenureRate {
  tenureYears: number;
  general: number;
  /** Null when the bank does not print a senior rate for this tenure. */
  senior: number | null;
  /** The bank's own wording for the bucket used. */
  bucket: string;
}

/** One bank's fixed deposit rates by tenure (retail deposits below ₹3 crore). */
export interface FdTenureRecord {
  slug: string;
  name: string;
  shortName: string;
  type: SavingsBankType;
  rates: FdTenureRate[];
  /** 5-year tax-saver FD (Section 80C, old regime), where the bank prints a rate. */
  taxSaver5y: { general: number | null; senior: number | null } | null;
  /** Odd-tenure offers (e.g. 444 days), for information only. */
  specials: {
    days: number;
    general: number | null;
    senior: number | null;
    name?: string;
  }[];
  sourceUrl: string;
  effectiveFrom: string | null;
  lastVerified: string;
  note?: string;
  previous?: { rates: FdTenureRate[]; lastVerified: string };
}
