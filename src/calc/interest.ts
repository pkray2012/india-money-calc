/** Simple and compound interest. Deterministic, no side effects. */

import { round2 } from "./emi.js";

export interface SimpleInterestInput {
  principal: number;
  annualRate: number;
  years: number;
}

export interface SimpleInterestResult {
  principal: number;
  interest: number;
  total: number;
}

/** SI = P x R x T / 100 */
export function calculateSimpleInterest(input: SimpleInterestInput): SimpleInterestResult {
  const principal = Math.max(0, input.principal || 0);
  const rate = Math.max(0, input.annualRate || 0);
  const years = Math.max(0, input.years || 0);
  const interest = round2((principal * rate * years) / 100);
  return { principal: round2(principal), interest, total: round2(principal + interest) };
}

export type CompoundFrequency = 1 | 2 | 4 | 12;

export interface CompoundInterestInput {
  principal: number;
  annualRate: number;
  years: number;
  /** Compounding periods per year: 1 yearly, 2 half-yearly, 4 quarterly, 12 monthly. */
  frequency: CompoundFrequency;
}

export interface CompoundInterestResult {
  principal: number;
  interest: number;
  total: number;
  /** Year-end balances, used for the growth breakdown. */
  yearly: { year: number; balance: number; interest: number }[];
}

/** A = P x (1 + r/n)^(n x t) */
export function calculateCompoundInterest(input: CompoundInterestInput): CompoundInterestResult {
  const principal = Math.max(0, input.principal || 0);
  const rate = Math.max(0, input.annualRate || 0);
  const years = Math.max(0, input.years || 0);
  const n = input.frequency || 1;
  const periodRate = rate / 100 / n;

  const amount = principal * Math.pow(1 + periodRate, n * years);
  const total = Number.isFinite(amount) ? round2(amount) : round2(principal);

  const yearly: CompoundInterestResult["yearly"] = [];
  const wholeYears = Math.min(Math.floor(years), 100);
  for (let y = 1; y <= wholeYears; y++) {
    const balance = principal * Math.pow(1 + periodRate, n * y);
    if (!Number.isFinite(balance)) break;
    yearly.push({
      year: y,
      balance: round2(balance),
      interest: round2(balance - principal),
    });
  }

  return {
    principal: round2(principal),
    interest: round2(Math.max(0, total - principal)),
    total,
    yearly,
  };
}
