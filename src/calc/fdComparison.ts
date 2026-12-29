/**
 * Fixed Deposit Bank Comparison calculation engine.
 *
 * Compares FD maturity values, total interest earned, and effective annual yield
 * across Indian banks and the Post Office under quarterly compounding standard.
 * The caller passes the banks' FD rate records (FdTenureRecord), read from
 * each bank's official rate page; this library bundles no bank rates.
 */

import { round2 } from "./emi.js";
// Types only: the rate data is passed in by the caller.
import type { FdTenureRecord } from "../types/rate-records.js";
import type { SavingsBankType } from "../types/rate-records.js";

export interface BankComparisonItem {
  bankId: string;
  bankName: string;
  shortName: string;
  category: "public-bank" | "private-bank" | "small-finance-bank" | "post-office" | "nbfc";
  type: SavingsBankType;
  tenureYears: number;
  applicableRate: number;
  isSeniorRateApplied: boolean;
  principal: number;
  maturityValue: number;
  totalInterest: number;
  effectiveAnnualYield: number;
  verifiedDate: string;
  officialSourceUrl: string;
}

export interface FdComparisonInput {
  deposit: number;
  tenureYears: number; // 1, 2, 3, or 5
  isSeniorCitizen?: boolean;
  bankIds?: string[];
  /** Records to compare (e.g. FD_TENURE_RATES). Passed in, never imported here. */
  records: FdTenureRecord[];
}

const CATEGORY: Record<SavingsBankType, BankComparisonItem["category"]> = {
  psu: "public-bank",
  private: "private-bank",
  small_finance: "small-finance-bank",
  payments: "private-bank",
  post_office: "post-office",
  company: "nbfc",
};

export interface FdComparisonResult {
  principal: number;
  tenureYears: number;
  isSeniorCitizen: boolean;
  comparisons: BankComparisonItem[];
  bestBank: BankComparisonItem | null;
  lowestBank: BankComparisonItem | null;
  maxInterestDifference: number;
}

function safe(val: number, max = 1_000_000_000): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(Math.max(0, val), max);
}

export function compareBankFds(input: FdComparisonInput): FdComparisonResult {
  const principal = safe(input.deposit, 100_000_000);
  const tenureYears = [1, 2, 3, 5].includes(input.tenureYears) ? input.tenureYears : 3;
  const isSenior = Boolean(input.isSeniorCitizen);
  const records = input.records;
  const banksToCompare = input.bankIds?.length ? records.filter((b) => input.bankIds!.includes(b.slug)) : records;

  if (principal <= 0) {
    return {
      principal: 0,
      tenureYears,
      isSeniorCitizen: isSenior,
      comparisons: [],
      bestBank: null,
      lowestBank: null,
      maxInterestDifference: 0,
    };
  }

  const items: BankComparisonItem[] = [];

  for (const bank of banksToCompare) {
    const rateSpec = bank.rates.find((r) => r.tenureYears === tenureYears);
    if (!rateSpec) continue;
    // A bank that prints no senior rate for this tenure is left out of the senior view.
    if (isSenior && rateSpec.senior === null) continue;

    const rate = isSenior ? rateSpec.senior! : rateSpec.general;
    // Quarterly compounding: M = P * (1 + r / 400)^(4 * t)
    const totalQuarters = tenureYears * 4;
    const quarterlyRate = rate / 400;
    const maturityValue = round2(principal * Math.pow(1 + quarterlyRate, totalQuarters));
    const totalInterest = round2(maturityValue - principal);
    const effectiveAnnualYield = round2((Math.pow(1 + quarterlyRate, 4) - 1) * 100);

    items.push({
      bankId: bank.slug,
      bankName: bank.name,
      shortName: bank.shortName,
      category: CATEGORY[bank.type],
      type: bank.type,
      tenureYears,
      applicableRate: rate,
      isSeniorRateApplied: isSenior && rateSpec.senior !== rateSpec.general,
      principal,
      maturityValue,
      totalInterest,
      effectiveAnnualYield,
      verifiedDate: bank.lastVerified,
      officialSourceUrl: bank.sourceUrl,
    });
  }

  // Sort descending by maturityValue
  items.sort((a, b) => b.maturityValue - a.maturityValue);

  const bestBank = items.length > 0 ? items[0] : null;
  const lowestBank = items.length > 0 ? items[items.length - 1] : null;
  const maxInterestDifference =
    bestBank && lowestBank ? round2(bestBank.totalInterest - lowestBank.totalInterest) : 0;

  return {
    principal,
    tenureYears,
    isSeniorCitizen: isSenior,
    comparisons: items,
    bestBank,
    lowestBank,
    maxInterestDifference,
  };
}
