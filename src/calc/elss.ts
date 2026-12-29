/**
 * ELSS (Equity Linked Savings Scheme) mutual fund: growth, the Section 80C
 * (old regime) deduction, the 3-year lock-in and an indicative LTCG figure.
 *
 * Growth reuses the library's engines so figures reconcile with the SIP and
 * lumpsum calculators: calculateSip (start-of-month instalments, monthly rate
 * = annual / 12) and calculateLumpsum (annual compounding).
 *
 * Tax rules used (well-established):
 *  - Section 80C (old regime): ELSS investments count towards a combined
 *    ₹1,50,000 deduction per financial year, shared with EPF, PPF, life
 *    insurance premium and the rest. Under the new regime, which applies
 *    unless you opt out, there is no such deduction: tax saved is zero.
 *  - Tax saved = deduction x your slab rate x 1.04 (4% health and education
 *    cess). Assumes the whole deduction comes off income taxed at that slab;
 *    surcharge and rebate are ignored.
 *  - Lock-in: each investment, and so each SIP instalment, is locked for
 *    3 years from its own date.
 *  - LTCG on listed equity funds held over 12 months: 12.5% on gains above
 *    ₹1,25,000 in a financial year, plus cess. Computed here only for the
 *    part that is unlocked at the end, as if redeemed in one financial year
 *    with no other equity gains that year.
 *
 * Assumption: each 12-month investment year falls in one financial year.
 */

import { round2 } from "./emi.js";
import { calculateLumpsum, calculateSip } from "./investment.js";
import { CAPITAL_GAINS_RULES, OLD_TAX_REGIME_RULES } from "../rules/tax-rules.js";

export type ElssMode = "sip" | "lumpsum";
export type ElssRegime = "old" | "new";
export type ElssSlab = 5 | 20 | 30;

export const ELSS_80C_LIMIT = OLD_TAX_REGIME_RULES.deductionCaps.section80C;
export const ELSS_CESS = OLD_TAX_REGIME_RULES.cessRate;
export const ELSS_LOCK_IN_MONTHS = 36;
export const EQUITY_LTCG_RATE = CAPITAL_GAINS_RULES.equity.ltcgRate;
export const EQUITY_LTCG_EXEMPTION = CAPITAL_GAINS_RULES.equity.annualExemptionLimit;

export interface ElssInput {
  mode: ElssMode;
  /** Monthly SIP (mode "sip") or one-time amount (mode "lumpsum"), in rupees. */
  amount: number;
  /** Expected annual return in percent. An assumption, not a promise. */
  expectedReturn: number;
  /** Whole years, 3 to 40. */
  years: number;
  regime: ElssRegime;
  /** Old-regime slab rate the deduction comes off. */
  slab: ElssSlab;
  /** Other Section 80C investments in the same year (EPF, PPF, premiums...). */
  other80C?: number;
}

export interface ElssYearRow {
  year: number;
  investedInYear: number;
  investedToDate: number;
  value: number;
  /** Section 80C deduction claimed for this year's investment. */
  deduction: number;
  /** Tax saved for this year's investment, including cess. */
  taxSaved: number;
  /** Value still inside the 3-year lock-in at the end of this year. */
  lockedValue: number;
}

export interface ElssResult {
  mode: ElssMode;
  regime: ElssRegime;
  years: number;
  invested: number;
  maturityValue: number;
  gain: number;
  /** Investment per year that counts towards 80C (SIP x 12, or the lumpsum in year 1). */
  annualInvestment: number;
  /** 80C room left after other investments. */
  room80C: number;
  /** Deduction for a full year of investment (year 1). */
  deductionPerYear: number;
  /** Tax saved for a full year of investment (year 1), with cess. */
  taxSavedPerYear: number;
  /** Tax saved over every year of investment, with cess. Not compounded. */
  totalTaxSaved: number;
  /** Part of the investment that gets no deduction because of the ₹1,50,000 cap. */
  investedAbove80C: number;
  /** Value still locked at the end (SIP instalments from the last 3 years). */
  lockedValue: number;
  unlockedValue: number;
  unlockedCost: number;
  /** Indicative LTCG on redeeming the unlocked part at the end. */
  ltcgGain: number;
  ltcgTaxable: number;
  ltcgTax: number;
  /** For a SIP: months after the start when the last instalment unlocks. */
  fullyUnlockedAfterMonths: number;
  yearly: ElssYearRow[];
}

function clean(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

/**
 * Value at the end of month n of the SIP instalments still inside the lock-in.
 * Instalment k is invested at the start of month k (time k - 1) and unlocks
 * 36 months later, at time k + 35. At the end of month n (time n) it is still
 * locked when k + 35 > n, so the locked instalments are k = n - 34 ... n.
 */
export function lockedSipValue(instalment: number, monthlyRate: number, n: number): number {
  let locked = 0;
  for (let k = Math.max(1, n - ELSS_LOCK_IN_MONTHS + 2); k <= n; k++) {
    locked += instalment * Math.pow(1 + monthlyRate, n - k + 1);
  }
  return locked;
}

export function calculateElss(input: ElssInput): ElssResult {
  const mode: ElssMode = input.mode === "lumpsum" ? "lumpsum" : "sip";
  const regime: ElssRegime = input.regime === "new" ? "new" : "old";
  const slab: ElssSlab = input.slab === 5 || input.slab === 20 ? input.slab : 30;
  const amount = clean(input.amount, mode === "sip" ? 10_000_000 : 1_000_000_000);
  const expectedReturn = clean(input.expectedReturn, 100);
  const years = Math.round(clean(input.years, 40));
  const room80C = Math.max(0, ELSS_80C_LIMIT - clean(input.other80C ?? 0, 1_000_000_000));
  const taxFactor = regime === "old" ? (slab / 100) * (1 + ELSS_CESS) : 0;

  const yearly: ElssYearRow[] = [];
  let invested: number;
  let maturityValue: number;
  let lockedValue: number;
  let annualInvestment: number;
  let fullyUnlockedAfterMonths: number;

  if (mode === "sip") {
    const sip = calculateSip({ monthlyInvestment: amount, expectedReturn, years });
    invested = sip.investedAmount;
    maturityValue = sip.totalValue;
    annualInvestment = amount * 12;
    const months = years * 12;
    lockedValue = lockedSipValue(amount, sip.monthlyRate, months);
    fullyUnlockedAfterMonths = months > 0 ? months - 1 + ELSS_LOCK_IN_MONTHS : 0;
    for (const row of sip.yearly) {
      const deduction = regime === "old" ? Math.min(row.invested, room80C) : 0;
      yearly.push({
        year: row.year,
        investedInYear: row.invested,
        investedToDate: row.investedToDate,
        value: row.value,
        deduction: round2(deduction),
        taxSaved: round2(deduction * taxFactor),
        lockedValue: round2(lockedSipValue(amount, sip.monthlyRate, row.year * 12)),
      });
    }
  } else {
    const lump = calculateLumpsum({ investment: amount, expectedReturn, years });
    invested = lump.investedAmount;
    maturityValue = lump.totalValue;
    annualInvestment = amount;
    lockedValue = years * 12 >= ELSS_LOCK_IN_MONTHS ? 0 : maturityValue;
    fullyUnlockedAfterMonths = ELSS_LOCK_IN_MONTHS;
    for (const row of lump.yearly) {
      const isFirst = row.year === 1;
      const deduction = isFirst && regime === "old" ? Math.min(amount, room80C) : 0;
      yearly.push({
        year: row.year,
        investedInYear: isFirst ? round2(amount) : 0,
        investedToDate: round2(amount),
        value: row.value,
        deduction: round2(deduction),
        taxSaved: round2(deduction * taxFactor),
        lockedValue: row.year * 12 < ELSS_LOCK_IN_MONTHS ? row.value : 0,
      });
    }
  }

  const deductionPerYear = regime === "old" ? Math.min(annualInvestment, room80C) : 0;
  const totalTaxSaved = yearly.reduce((sum, r) => sum + r.taxSaved, 0);
  const totalDeduction = yearly.reduce((sum, r) => sum + r.deduction, 0);

  // Cost of what is unlocked at the end: SIP instalments older than the lock-in.
  const months = years * 12;
  const lockedInstalments =
    mode === "sip" ? Math.min(months, Math.max(0, ELSS_LOCK_IN_MONTHS - 1)) : lockedValue > 0 ? 1 : 0;
  const unlockedCost =
    mode === "sip" ? Math.max(0, months - lockedInstalments) * amount : lockedValue > 0 ? 0 : amount;
  const unlockedValue = Math.max(0, maturityValue - lockedValue);
  const ltcgGain = Math.max(0, unlockedValue - unlockedCost);
  const ltcgTaxable = Math.max(0, ltcgGain - EQUITY_LTCG_EXEMPTION);
  const ltcgTax = ltcgTaxable * (EQUITY_LTCG_RATE / 100) * (1 + CAPITAL_GAINS_RULES.cessRate);

  return {
    mode,
    regime,
    years,
    invested: round2(invested),
    maturityValue: round2(maturityValue),
    gain: round2(maturityValue - invested),
    annualInvestment: round2(annualInvestment),
    room80C: round2(room80C),
    deductionPerYear: round2(deductionPerYear),
    taxSavedPerYear: round2(deductionPerYear * taxFactor),
    totalTaxSaved: round2(totalTaxSaved),
    investedAbove80C: round2(Math.max(0, invested - totalDeduction)),
    lockedValue: round2(lockedValue),
    unlockedValue: round2(unlockedValue),
    unlockedCost: round2(unlockedCost),
    ltcgGain: round2(ltcgGain),
    ltcgTaxable: round2(ltcgTaxable),
    ltcgTax: round2(ltcgTax),
    fullyUnlockedAfterMonths,
    yearly,
  };
}
