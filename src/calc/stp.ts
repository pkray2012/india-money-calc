/**
 * Systematic Transfer Plan (STP): a lumpsum parked in a source fund (usually a
 * liquid or debt fund) with a fixed amount moved every month into a target
 * fund (usually an equity fund).
 *
 * Month-by-month simulation, one month at a time:
 *  1. At the start of each transfer month, the transfer (or whatever is left,
 *     if less) moves from the source fund to the target fund.
 *  2. Both balances then earn one month's return.
 * After the transfer period the two balances simply keep growing until the
 * end of the holding period.
 *
 * Assumptions:
 *  - Monthly rate = annual rate / 12 for both funds, the same convention as
 *    the library's SIP engine, so the target fund is exactly a SIP of the
 *    transfer amount while the source lasts.
 *  - Constant returns. Real liquid-fund returns move with interest rates and
 *    equity returns are volatile; the averaging that an STP buys only shows
 *    up on a volatile path.
 *  - No exit load, expense ratio or tax. Each transfer is a redemption from
 *    the source fund, so gains on it are taxable; that is not modelled.
 */

import { round2 } from "./emi.js";

export interface StpInput {
  /** Lumpsum placed in the source fund at the start, in rupees. */
  lumpsum: number;
  /** Amount transferred to the target fund each month, in rupees. */
  monthlyTransfer: number;
  /** Number of monthly transfers, 1 to 120. */
  transferMonths: number;
  /** Expected annual return of the source (debt/liquid) fund, percent. */
  sourceReturn: number;
  /** Expected annual return of the target (equity) fund, percent. */
  targetReturn: number;
  /** Whole years from the first transfer to the end, 1 to 30. Never shorter than the transfer period. */
  years: number;
}

export interface StpYearRow {
  year: number;
  /** Cumulative amount moved to the target fund by the end of this year. */
  transferredToDate: number;
  sourceBalance: number;
  targetValue: number;
  totalValue: number;
  /** Value had the whole lumpsum stayed in the source fund. */
  sourceOnlyValue: number;
}

export interface StpResult {
  lumpsum: number;
  /** Number of transfers that actually happened (fewer if the source ran dry). */
  transfersMade: number;
  totalTransferred: number;
  /** Interest/returns earned inside the source fund over the whole period. */
  sourceEarnings: number;
  /** Months simulated, which is years x 12 (or the transfer period if longer). */
  months: number;
  finalSourceBalance: number;
  finalTargetValue: number;
  totalValue: number;
  gain: number;
  /** Benchmark: the whole lumpsum left in the source fund. */
  sourceOnlyValue: number;
  /** Benchmark: the whole lumpsum put in the target fund on day one. */
  targetOnlyValue: number;
  /** totalValue minus sourceOnlyValue. */
  advantageOverSource: number;
  /** True when the source ran out before the planned number of transfers. */
  sourceExhausted: boolean;
  yearly: StpYearRow[];
}

const MAX_MONEY = 10_000_000_000;
export const STP_MAX_TRANSFER_MONTHS = 120;
export const STP_MAX_YEARS = 30;

function clean(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

export function calculateStp(input: StpInput): StpResult {
  const lumpsum = clean(input.lumpsum, MAX_MONEY);
  const monthlyTransfer = clean(input.monthlyTransfer, MAX_MONEY);
  const transferMonths = Math.round(clean(input.transferMonths, STP_MAX_TRANSFER_MONTHS));
  const is = clean(input.sourceReturn, 100) / 12 / 100;
  const it = clean(input.targetReturn, 100) / 12 / 100;
  const years = Math.round(clean(input.years, STP_MAX_YEARS));
  const months = Math.max(years * 12, transferMonths);

  let source = lumpsum;
  let target = 0;
  let sourceOnly = lumpsum;
  let targetOnly = lumpsum;
  let transferred = 0;
  let transfersMade = 0;
  let sourceEarnings = 0;
  let sourceExhausted = false;
  const yearly: StpYearRow[] = [];

  for (let m = 1; m <= months; m++) {
    if (m <= transferMonths) {
      // Below a paisa the source is treated as empty.
      if (source >= 0.005 && monthlyTransfer > 0) {
        const move = Math.min(monthlyTransfer, source);
        if (move < monthlyTransfer) sourceExhausted = true;
        source -= move;
        target += move;
        transferred += move;
        transfersMade += 1;
      } else if (monthlyTransfer > 0) {
        sourceExhausted = true;
      }
    }
    const sourceGrowth = source * is;
    sourceEarnings += sourceGrowth;
    source += sourceGrowth;
    target *= 1 + it;
    sourceOnly *= 1 + is;
    targetOnly *= 1 + it;

    if (m % 12 === 0 || m === months) {
      yearly.push({
        year: Math.ceil(m / 12),
        transferredToDate: round2(transferred),
        sourceBalance: round2(source),
        targetValue: round2(target),
        totalValue: round2(source + target),
        sourceOnlyValue: round2(sourceOnly),
      });
    }
  }

  const finalSourceBalance = round2(source);
  const finalTargetValue = round2(target);
  const totalValue = round2(source + target);
  const sourceOnlyValue = round2(sourceOnly);

  return {
    lumpsum: round2(lumpsum),
    transfersMade,
    totalTransferred: round2(transferred),
    sourceEarnings: round2(sourceEarnings),
    months,
    finalSourceBalance,
    finalTargetValue,
    totalValue,
    gain: round2(totalValue - lumpsum),
    sourceOnlyValue,
    targetOnlyValue: round2(targetOnly),
    advantageOverSource: round2(totalValue - sourceOnlyValue),
    sourceExhausted,
    yearly,
  };
}
