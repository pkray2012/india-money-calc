/**
 * Stock (share) average calculator.
 *
 * The average buy price of a holding built up over several purchases is a
 * quantity-weighted average: total amount paid / total shares. On top of that,
 * the calculator answers the two follow-up questions people ask when a share
 * has moved since they bought it:
 *  - "If I buy N more at today's price, what is my new average?"
 *  - "How many shares must I buy at today's price to bring my average to X?"
 *
 * Charges (brokerage, STT, stamp duty) are not added: most people want the
 * price average their broker app shows. The brokerage calculator covers charges.
 */

export interface Purchase {
  price: number;
  quantity: number;
}

export interface StockAverageResult {
  /** Purchases with a positive price and quantity; the rest are ignored. */
  validPurchases: number;
  totalShares: number;
  totalCost: number;
  /** Quantity-weighted average buy price; 0 when there are no shares. */
  averagePrice: number;
}

function finite(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

export function round2(n: number): number {
  return Math.round(finite(n) * 100) / 100;
}

/** Weighted average price across purchases. Rows with a non-positive price or quantity are skipped. */
export function calculateStockAverage(purchases: Purchase[]): StockAverageResult {
  let totalShares = 0;
  let totalCost = 0;
  let validPurchases = 0;
  for (const p of purchases) {
    const price = finite(p.price);
    const qty = finite(p.quantity);
    if (price > 0 && qty > 0) {
      totalShares += qty;
      totalCost += price * qty;
      validPurchases += 1;
    }
  }
  return {
    validPurchases,
    totalShares,
    totalCost: round2(totalCost),
    averagePrice: totalShares > 0 ? round2(totalCost / totalShares) : 0,
  };
}

export interface HoldingValue {
  currentValue: number;
  profitLoss: number;
  /** Profit or loss as a percentage of the amount paid; 0 when nothing was paid. */
  profitLossPercent: number;
}

/** Value of the holding and the unrealised profit or loss at a market price. */
export function valueHolding(totalShares: number, totalCost: number, marketPrice: number): HoldingValue {
  const value = finite(totalShares) * Math.max(0, finite(marketPrice));
  const pl = value - finite(totalCost);
  return {
    currentValue: round2(value),
    profitLoss: round2(pl),
    profitLossPercent: totalCost > 0 ? round2((pl / totalCost) * 100) : 0,
  };
}

export interface BuyMoreResult {
  newTotalShares: number;
  newTotalCost: number;
  newAveragePrice: number;
  /** Amount paid for the additional shares. */
  additionalCost: number;
  /** New average minus the old one; negative when averaging down. */
  averageChange: number;
}

/** New average after buying `quantity` more shares at `price`. */
export function buyMore(holding: StockAverageResult, price: number, quantity: number): BuyMoreResult {
  const p = Math.max(0, finite(price));
  const q = Math.max(0, finite(quantity));
  const shares = holding.totalShares + q;
  const cost = holding.totalCost + p * q;
  const avg = shares > 0 ? cost / shares : 0;
  return {
    newTotalShares: shares,
    newTotalCost: round2(cost),
    newAveragePrice: round2(avg),
    additionalCost: round2(p * q),
    averageChange: round2(avg - holding.averagePrice),
  };
}

export type TargetAverageResult =
  | {
      ok: true;
      /** Whole shares to buy; rounding up means the average lands at or just past the target. */
      sharesToBuy: number;
      additionalCost: number;
      newAveragePrice: number;
      newTotalShares: number;
    }
  | {
      ok: false;
      reason: "no-holding" | "price-equals-target" | "target-out-of-reach";
    };

/**
 * Shares to buy at `marketPrice` to move the average to `targetAverage`.
 *
 * From (A·Q + P·n) / (Q + n) = T:  n = Q·(A − T) / (T − P).
 * Reachable only when the target lies strictly between the current average A
 * and the market price P (averaging down when P < A, up when P > A).
 */
export function sharesForTargetAverage(
  holding: StockAverageResult,
  marketPrice: number,
  targetAverage: number,
): TargetAverageResult {
  const Q = holding.totalShares;
  const A = holding.averagePrice;
  const P = finite(marketPrice);
  const T = finite(targetAverage);
  if (!(Q > 0) || !(A > 0)) return { ok: false, reason: "no-holding" };
  if (!(P > 0) || T === P) return { ok: false, reason: "price-equals-target" };
  const between = (P < T && T < A) || (A < T && T < P);
  if (!between) return { ok: false, reason: "target-out-of-reach" };
  const exact = (Q * (A - T)) / (T - P);
  // Guard against floating-point noise just above a whole number.
  const n = Math.ceil(exact - 1e-9);
  const r = buyMore(holding, P, n);
  return { ok: true, sharesToBuy: n, additionalCost: r.additionalCost, newAveragePrice: r.newAveragePrice, newTotalShares: r.newTotalShares };
}
