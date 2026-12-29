/**
 * FD suggestion by amount: which banks pay the most for this amount and
 * tenure, how to split the money so every rupee stays within DICGC deposit
 * insurance, an optional ladder, and per-bank TDS.
 *
 * Rates always come from the caller (the official FD rates data, or mocked
 * rates in tests); nothing here is hard-coded except the statutory limits,
 * each with its source.
 */
import { calculateFd } from "./investment.js";

/**
 * DICGC cover per depositor per bank, principal and interest together, all
 * branches of a bank added up (dicgc.org.in, "A Guide to Deposit Insurance").
 */
export const DICGC_LIMIT = 500000;

/**
 * TDS under Section 194A on interest paid by a bank, per bank per financial
 * year (Finance Act 2025, from 1 April 2025).
 */
export const FD_TDS_THRESHOLD = { general: 50000, senior: 100000 } as const;

/** Health and Education Cess on income tax (Finance Act). */
const CESS = 0.04;

/** Banks compound cumulative FDs quarterly. */
const QUARTERLY = 4;

export type FdPayout = "maturity" | "monthly" | "quarterly";

export interface FdOptionRate {
  slug: string;
  name: string;
  shortName: string;
  type: string;
  /** Annual rate for this tenure and age, in percent. */
  rate: number;
  lastVerified: string;
  sourceUrl: string;
}

export interface FdSuggestionInput {
  amount: number;
  /** Tenure in whole years; must be one the rates are published for. */
  years: number;
  senior: boolean;
  payout: FdPayout;
  /** Marginal income-tax slab rate in percent (0, 5, 10, ...), before cess. */
  slabRate: number;
  needEarly: boolean;
  /** Banks with their rate for `years` (already filtered by type and age). */
  banks: FdOptionRate[];
  /** Rates for the ladder tenures, keyed by years. */
  ladderRates?: Record<number, FdOptionRate[]>;
  /**
   * Government-backed options (Post Office Time Deposit) ranked alongside the
   * banks in the top list. They are not bank deposits, so DICGC does not apply
   * and they are never part of the insured split.
   */
  govtOptions?: FdOptionRate[];
}

export interface FdPlacement {
  bank: FdOptionRate;
  principal: number;
  years: number;
  maturity: number;
  interest: number;
  postTaxInterest: number;
  payoutPerPeriod: number;
  /** Interest this bank pays in a full year, compared with the TDS threshold. */
  yearlyInterest: number;
  tdsLikely: boolean;
  insured: number;
}

export interface FdPlan {
  label: string;
  parts: FdPlacement[];
  principal: number;
  maturity: number;
  interest: number;
  postTaxInterest: number;
  insured: number;
  uninsured: number;
  /** Principal-weighted average rate. */
  blendedRate: number;
}

export interface FdSuggestionResult {
  top: FdPlacement[];
  allInOne: FdPlan | null;
  split: FdPlan | null;
  ladder: FdPlan | null;
  /** True when the amount plus interest would exceed the cover in one bank. */
  needsSplit: boolean;
  /** Banks needed and still not enough: the rest is uninsured. */
  splitShort: boolean;
  tdsThreshold: number;
  taxRate: number;
}

const round = (n: number) => Math.round(n);

function periodsFor(payout: FdPayout): 1 | 4 | 12 {
  return payout === "monthly" ? 12 : payout === "quarterly" ? 4 : 1;
}

/** Combined tax rate on interest: slab plus 4% cess. */
export function interestTaxRate(slabRate: number): number {
  return Math.max(0, slabRate) * (1 + CESS);
}

/**
 * Largest principal (in whole ₹1,000) that stays within the DICGC cover at
 * its highest point: the maturity value for a cumulative FD, or the deposit
 * plus one period's unpaid interest for a payout FD.
 */
export function maxInsuredPrincipal(
  rate: number,
  years: number,
  payout: FdPayout = "maturity",
): number {
  const r = rate / 100;
  const peak =
    payout === "maturity"
      ? Math.pow(1 + r / QUARTERLY, QUARTERLY * years)
      : 1 + r / periodsFor(payout);
  return Math.floor(DICGC_LIMIT / peak / 1000) * 1000;
}

export function placeFd(
  bank: FdOptionRate,
  principal: number,
  years: number,
  payout: FdPayout,
  slabRate: number,
  senior: boolean,
): FdPlacement {
  const isPayout = payout !== "maturity";
  const fd = calculateFd({
    deposit: principal,
    annualRate: bank.rate,
    months: years * 12,
    frequency: isPayout ? periodsFor(payout) : QUARTERLY,
    payout: isPayout,
  });
  const yearlyInterest = isPayout
    ? principal * (bank.rate / 100)
    : principal * (Math.pow(1 + bank.rate / 100 / QUARTERLY, QUARTERLY) - 1);
  const peak = isPayout
    ? principal + principal * (bank.rate / 100 / periodsFor(payout))
    : fd.maturityValue;
  return {
    bank,
    principal,
    years,
    maturity: isPayout ? principal + fd.interestEarned : fd.maturityValue,
    interest: fd.interestEarned,
    postTaxInterest: round(
      fd.interestEarned * (1 - interestTaxRate(slabRate) / 100),
    ),
    payoutPerPeriod: fd.payoutPerPeriod,
    yearlyInterest: round(yearlyInterest),
    tdsLikely:
      yearlyInterest >
      (senior ? FD_TDS_THRESHOLD.senior : FD_TDS_THRESHOLD.general),
    insured: Math.min(peak, DICGC_LIMIT),
  };
}

function plan(label: string, parts: FdPlacement[]): FdPlan {
  const principal = parts.reduce((s, p) => s + p.principal, 0);
  const maturity = parts.reduce((s, p) => s + p.maturity, 0);
  const interest = parts.reduce((s, p) => s + p.interest, 0);
  // Cover is per bank: add up everything placed in the same bank first.
  const perBank = new Map<string, number>();
  for (const p of parts)
    perBank.set(
      p.bank.slug,
      (perBank.get(p.bank.slug) ?? 0) +
        (p.payoutPerPeriod ? p.principal : p.maturity),
    );
  const exposure = [...perBank.values()].reduce((s, v) => s + v, 0);
  const insured = [...perBank.values()].reduce(
    (s, v) => s + Math.min(v, DICGC_LIMIT),
    0,
  );
  return {
    label,
    parts,
    principal,
    maturity,
    interest,
    postTaxInterest: parts.reduce((s, p) => s + p.postTaxInterest, 0),
    insured,
    uninsured: Math.max(0, exposure - insured),
    blendedRate: principal
      ? Math.round(
          (parts.reduce((s, p) => s + p.bank.rate * p.principal, 0) /
            principal) *
            100,
        ) / 100
      : 0,
  };
}

/** Highest rate first; ties keep the order given (stable sort). */
export function rankBanks(banks: FdOptionRate[]): FdOptionRate[] {
  return [...banks].sort((a, b) => b.rate - a.rate);
}

/**
 * Fill the highest-rate banks first, each with the largest principal that
 * stays within the cover at maturity, until the whole amount is placed.
 * Returns the parts and any amount that could not be placed insured.
 */
export function dicgcSplit(
  amount: number,
  banks: FdOptionRate[],
  years: number,
  payout: FdPayout = "maturity",
): { parts: { bank: FdOptionRate; principal: number }[]; leftover: number } {
  const parts: { bank: FdOptionRate; principal: number }[] = [];
  let remaining = Math.max(0, Math.round(amount));
  for (const bank of rankBanks(banks)) {
    if (remaining <= 0) break;
    const cap = maxInsuredPrincipal(bank.rate, years, payout);
    if (cap <= 0) continue;
    const principal = Math.min(remaining, cap);
    parts.push({ bank, principal });
    remaining -= principal;
  }
  return { parts, leftover: remaining };
}

/** Split an amount into equal rungs (whole rupees) that add up exactly. */
export function ladderAmounts(amount: number, rungs: number): number[] {
  const total = Math.max(0, Math.round(amount));
  const n = Math.max(1, Math.floor(rungs));
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) =>
    i === n - 1 ? total - base * (n - 1) : base,
  );
}

/** Ladder tenures: 1, 2, 3 years, plus 5 when the chosen tenure is 5 years. */
export function ladderTenures(years: number): number[] {
  return years >= 5 ? [1, 2, 3, 5] : [1, 2, 3];
}

export function suggestFd(input: FdSuggestionInput): FdSuggestionResult {
  const amount = Math.max(0, Math.round(input.amount || 0));
  const { years, senior, payout, slabRate } = input;
  const tdsThreshold = senior
    ? FD_TDS_THRESHOLD.senior
    : FD_TDS_THRESHOLD.general;
  const ranked = rankBanks(input.banks);
  const empty: FdSuggestionResult = {
    top: [],
    allInOne: null,
    split: null,
    ladder: null,
    needsSplit: false,
    splitShort: false,
    tdsThreshold,
    taxRate: interestTaxRate(slabRate),
  };
  if (!amount || !ranked.length) return empty;

  const top = rankBanks([...ranked, ...(input.govtOptions ?? [])])
    .slice(0, 5)
    .map((b) => placeFd(b, amount, years, payout, slabRate, senior));
  const allInOne = plan("All in one bank", [
    placeFd(ranked[0], amount, years, payout, slabRate, senior),
  ]);
  const needsSplit = allInOne.uninsured > 0;

  let split: FdPlan | null = null;
  let splitShort = false;
  if (needsSplit) {
    const { parts, leftover } = dicgcSplit(amount, ranked, years, payout);
    const placed = parts.map((p) =>
      placeFd(p.bank, p.principal, years, payout, slabRate, senior),
    );
    if (leftover > 0 && placed.length) {
      // Not enough banks to insure everything: the rest goes to the best bank, uninsured.
      splitShort = true;
      const extra = placeFd(
        ranked[0],
        leftover,
        years,
        payout,
        slabRate,
        senior,
      );
      placed.push(extra);
    }
    split = plan("Split to stay insured", placed);
  }

  let ladder: FdPlan | null = null;
  if ((input.needEarly || amount > DICGC_LIMIT) && input.ladderRates) {
    const tenures = ladderTenures(years).filter(
      (t) => (input.ladderRates?.[t] ?? []).length,
    );
    if (tenures.length >= 2) {
      const amounts = ladderAmounts(amount, tenures.length);
      const used = new Set<string>();
      const parts = tenures.map((t, i) => {
        // Prefer a bank not already used, so each rung has its own cover.
        const options = rankBanks(input.ladderRates![t]);
        const bank = options.find((b) => !used.has(b.slug)) ?? options[0];
        used.add(bank.slug);
        return placeFd(bank, amounts[i], t, payout, slabRate, senior);
      });
      ladder = plan(`${tenures.length}-part ladder`, parts);
    }
  }

  return {
    top,
    allInOne,
    split,
    ladder,
    needsSplit,
    splitShort,
    tdsThreshold,
    taxRate: interestTaxRate(slabRate),
  };
}
