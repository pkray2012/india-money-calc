/**
 * Flat-rate lending, and how it compares with reducing balance.
 *
 * On a flat rate, interest is charged on the ORIGINAL principal for the whole
 * tenure, regardless of how much you have already repaid. On a reducing
 * balance, interest is charged only on what is still outstanding. The same
 * quoted percentage therefore costs far more on a flat rate.
 */

import { calculateLoan, emiExact, MAX_SCHEDULE_MONTHS, round2 } from "./emi.js";

export interface FlatRateInput {
  principal: number;
  /** Annual flat rate in percent. */
  flatRate: number;
  months: number;
}

export interface FlatRateResult {
  principal: number;
  totalInterest: number;
  totalPayment: number;
  emi: number;
  months: number;
  /**
   * The reducing-balance rate that produces the same EMI. This is the number
   * to compare against a bank's advertised reducing rate.
   */
  equivalentReducingRate: number;
}

/** Flat interest = P x R x T / 100, split evenly across the tenure. */
export function calculateFlatRate(input: FlatRateInput): FlatRateResult {
  const principal = Number.isFinite(input.principal) ? Math.max(0, input.principal) : 0;
  const flatRate = Number.isFinite(input.flatRate) ? Math.max(0, input.flatRate) : 0;
  const requested = Number.isFinite(input.months) ? Math.round(input.months) : 0;
  const months = Math.min(Math.max(0, requested), MAX_SCHEDULE_MONTHS);

  if (principal <= 0 || months <= 0) {
    return {
      principal: round2(principal),
      totalInterest: 0,
      totalPayment: round2(principal),
      emi: 0,
      months,
      equivalentReducingRate: 0,
    };
  }

  const years = months / 12;
  const totalInterest = round2((principal * flatRate * years) / 100);
  const totalPayment = round2(principal + totalInterest);
  const emi = Math.round(totalPayment / months);

  return {
    principal: round2(principal),
    totalInterest,
    totalPayment,
    emi,
    months,
    equivalentReducingRate: equivalentReducingRate(principal, totalPayment / months, months),
  };
}

/**
 * The reducing-balance annual rate whose EMI matches a given instalment.
 * Solved by bisection: the EMI rises monotonically with the rate, so a simple
 * bracket search converges quickly and deterministically.
 */
export function equivalentReducingRate(
  principal: number,
  targetEmi: number,
  months: number,
): number {
  if (!(principal > 0) || !(targetEmi > 0) || !(months > 0)) return 0;
  // An EMI at or below principal/months implies a zero (or negative) rate.
  if (targetEmi <= principal / months) return 0;

  let low = 0;
  let high = 200; // annual percent; far above any real lending rate
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    const emi = emiExact({ principal, annualRate: mid, months });
    if (emi > targetEmi) high = mid;
    else low = mid;
  }
  return round2((low + high) / 2);
}

export interface FlatVsReducingResult {
  flat: FlatRateResult;
  reducing: {
    emi: number;
    totalInterest: number;
    totalPayment: number;
  };
  /** Extra rupees the flat structure costs over the reducing one. */
  extraCost: number;
}

/**
 * Compares a flat-rate quote against a reducing-balance quote on the same
 * loan. Pass the two rates exactly as each lender quotes them.
 */
export function compareFlatVsReducing(input: {
  principal: number;
  flatRate: number;
  reducingRate: number;
  months: number;
}): FlatVsReducingResult {
  const flat = calculateFlatRate({
    principal: input.principal,
    flatRate: input.flatRate,
    months: input.months,
  });
  const loan = calculateLoan({
    principal: input.principal,
    annualRate: input.reducingRate,
    months: input.months,
  });

  return {
    flat,
    reducing: {
      emi: loan.emi,
      totalInterest: loan.totalInterest,
      totalPayment: loan.totalPayment,
    },
    extraCost: round2(flat.totalPayment - loan.totalPayment),
  };
}
