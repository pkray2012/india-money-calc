/**
 * Investing calculators: mutual fund returns, stock returns, dividend yield,
 * asset allocation and rebalancing, and equity trade charges.
 *
 * Tax uses the library's capital gains engine and rules; trade charges
 * read the statutory rates in src/rules/trading-charges.ts. Nothing here
 * hard-codes a tax rate or a statutory charge.
 */
import { calculateCapitalGains, type CapitalGainsResult } from "./capitalGains.js";
import { calculateCagr } from "./investment.js";
import {
  GST_ON_BROKING,
  SEBI_TURNOVER_FEE,
  stampDutyPercent,
  sttPercents,
  type TradeSegment,
} from "../rules/trading-charges.js";

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function nonNeg(value: number): number {
  return Math.max(0, finite(value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** CAGR in percent from a start and end value over a number of years; null when undefined. */
function cagrOrNull(start: number, end: number, years: number): number | null {
  if (!(start > 0) || !(years > 0)) return null;
  const r = calculateCagr({ initialValue: start, finalValue: Math.max(0, end), years });
  return r.ok ? r.cagr : null;
}

// ---------------------------------------------------------------------------
// Mutual fund returns
// ---------------------------------------------------------------------------

export type FundType = "equity" | "debt";

export interface MutualFundReturnsInput {
  /** "amount": the rupees invested are given; "units": the units held are given. */
  mode: "amount" | "units";
  amountInvested: number;
  units: number;
  purchaseNav: number;
  currentNav: number;
  holdingMonths: number;
  /** Exit load as a percentage of the redemption value, entered by the user. */
  exitLoadPercent: number;
  fundType: FundType;
  /** Marginal slab rate for gains taxed at slab rates (debt funds). */
  slabRatePercent: number;
}

export interface MutualFundReturnsResult {
  units: number;
  invested: number;
  currentValue: number;
  exitLoad: number;
  /** Value after exit load. */
  redemptionValue: number;
  gain: number;
  absoluteReturnPercent: number;
  /** Annualised return on the redemption value; null under a zero period. */
  cagrPercent: number | null;
  years: number;
  tax: CapitalGainsResult;
  postTaxValue: number;
  postTaxGain: number;
  postTaxCagrPercent: number | null;
}

export function calculateMutualFundReturns(input: MutualFundReturnsInput): MutualFundReturnsResult {
  const purchaseNav = nonNeg(input.purchaseNav);
  const currentNav = nonNeg(input.currentNav);
  let units: number;
  let invested: number;
  if (input.mode === "units") {
    units = nonNeg(input.units);
    invested = units * purchaseNav;
  } else {
    invested = nonNeg(input.amountInvested);
    units = purchaseNav > 0 ? invested / purchaseNav : 0;
  }
  const currentValue = units * currentNav;
  const loadPct = Math.min(100, nonNeg(input.exitLoadPercent));
  const exitLoad = (currentValue * loadPct) / 100;
  const redemptionValue = currentValue - exitLoad;
  const gain = redemptionValue - invested;
  const months = nonNeg(input.holdingMonths);
  const years = months / 12;

  const tax = calculateCapitalGains({
    assetType: input.fundType === "equity" ? "equity" : "debtMutualFund",
    purchasePrice: invested,
    salePrice: currentValue,
    holdingPeriodMonths: months,
    transferExpenses: exitLoad,
    slabRatePercent: input.slabRatePercent,
  });

  const postTaxValue = redemptionValue - tax.totalTax;

  return {
    units: Math.round(units * 1000) / 1000,
    invested: round2(invested),
    currentValue: round2(currentValue),
    exitLoad: round2(exitLoad),
    redemptionValue: round2(redemptionValue),
    gain: round2(gain),
    absoluteReturnPercent: invested > 0 ? round2((gain / invested) * 100) : 0,
    cagrPercent: cagrOrNull(invested, redemptionValue, years),
    years,
    tax,
    postTaxValue: round2(postTaxValue),
    postTaxGain: round2(postTaxValue - invested),
    postTaxCagrPercent: cagrOrNull(invested, postTaxValue, years),
  };
}

// ---------------------------------------------------------------------------
// Stock return
// ---------------------------------------------------------------------------

export interface StockReturnInput {
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  /** Total dividends received over the holding period, in rupees. */
  dividends: number;
  holdingMonths: number;
  /** Rupees paid in brokerage and charges when buying and when selling. */
  buyCharges: number;
  sellCharges: number;
}

export interface StockReturnResult {
  cost: number;
  proceeds: number;
  priceReturn: number;
  dividendReturn: number;
  totalReturn: number;
  priceReturnPercent: number;
  dividendReturnPercent: number;
  totalReturnPercent: number;
  /** Annualised total return; null under a zero period. */
  cagrPercent: number | null;
  years: number;
}

/**
 * Cost = buy price x quantity + buy charges; proceeds = sell price x quantity -
 * sell charges. Price return = proceeds - cost; total = price return + dividends.
 * CAGR treats dividends as received at the end and not reinvested.
 */
export function calculateStockReturn(input: StockReturnInput): StockReturnResult {
  const qty = nonNeg(input.quantity);
  const cost = nonNeg(input.buyPrice) * qty + nonNeg(input.buyCharges);
  const proceeds = nonNeg(input.sellPrice) * qty - nonNeg(input.sellCharges);
  const priceReturn = proceeds - cost;
  const dividendReturn = nonNeg(input.dividends);
  const totalReturn = priceReturn + dividendReturn;
  const years = nonNeg(input.holdingMonths) / 12;
  const pct = (v: number) => (cost > 0 ? round2((v / cost) * 100) : 0);
  return {
    cost: round2(cost),
    proceeds: round2(proceeds),
    priceReturn: round2(priceReturn),
    dividendReturn: round2(dividendReturn),
    totalReturn: round2(totalReturn),
    priceReturnPercent: pct(priceReturn),
    dividendReturnPercent: pct(dividendReturn),
    totalReturnPercent: pct(totalReturn),
    cagrPercent: cagrOrNull(cost, cost + totalReturn, years),
    years,
  };
}

// ---------------------------------------------------------------------------
// Dividend yield
// ---------------------------------------------------------------------------

export interface DividendYieldInput {
  /** "perShare": dividend per share is given; "total": total dividends and shares held are given. */
  mode: "perShare" | "total";
  dividendPerShare: number;
  totalDividends: number;
  sharesHeld: number;
  sharePrice: number;
  /** Amount you plan to invest at the share price. */
  investment: number;
}

export interface DividendYieldResult {
  dividendPerShare: number;
  yieldPercent: number;
  /** Annual income from the investment at this yield. */
  annualIncome: number;
  monthlyIncome: number;
  /** Whole shares the investment buys, and the dividend on them. */
  wholeShares: number;
  wholeShareIncome: number;
}

export function calculateDividendYield(input: DividendYieldInput): DividendYieldResult {
  const price = nonNeg(input.sharePrice);
  const dps =
    input.mode === "total"
      ? nonNeg(input.sharesHeld) > 0
        ? nonNeg(input.totalDividends) / nonNeg(input.sharesHeld)
        : 0
      : nonNeg(input.dividendPerShare);
  const yieldFraction = price > 0 ? dps / price : 0;
  const investment = nonNeg(input.investment);
  const annualIncome = investment * yieldFraction;
  const wholeShares = price > 0 ? Math.floor(investment / price + 1e-9) : 0;
  return {
    dividendPerShare: round2(dps),
    yieldPercent: round2(yieldFraction * 100),
    annualIncome: round2(annualIncome),
    monthlyIncome: round2(annualIncome / 12),
    wholeShares,
    wholeShareIncome: round2(wholeShares * dps),
  };
}

// ---------------------------------------------------------------------------
// Asset allocation and rebalancing
// ---------------------------------------------------------------------------

export const ASSET_CLASSES = ["equity", "debt", "gold", "cash"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export type Holdings = Record<AssetClass, number>;

export interface AssetAllocationInput {
  holdings: Holdings;
  /** Target percentages; should add to 100. */
  targetPercent: Holdings;
  /** Fresh money to invest, used by the new-money-only plan. */
  newMoney: number;
}

export interface AssetAllocationRow {
  asset: AssetClass;
  current: number;
  currentPercent: number;
  targetPercent: number;
  /** Target amount on today's total. */
  targetAmount: number;
  /** Positive = buy, negative = sell, to reach the target today. */
  change: number;
  /** New-money plan: amount of the new money to put in this class. */
  newMoneyAdd: number;
  afterNewMoney: number;
  afterNewMoneyPercent: number;
}

export interface AssetAllocationResult {
  total: number;
  targetSum: number;
  rows: AssetAllocationRow[];
  /** Total that has to move (sum of buys, equal to the sum of sells). */
  amountToMove: number;
  totalAfterNewMoney: number;
  /** True when the new money alone brings every class to its target. */
  newMoneyFullyRebalances: boolean;
  /** New money that would bring every class exactly to target without selling. */
  newMoneyNeededForFullRebalance: number;
}

/** Equity percentage from the "100 minus age" rule of thumb, kept between 0 and 100. */
export function hundredMinusAge(age: number): number {
  return Math.min(100, Math.max(0, Math.round(100 - finite(age))));
}

/**
 * Splits new money so that, without selling, the under-weight classes are
 * topped up towards their targets. The money goes to whichever classes sit
 * furthest below target, so every class that receives money ends at the
 * same fraction of its target ("water filling"). If the money is more than
 * enough to reach every target, the rest is split by the target mix.
 */
export function allocateNewMoney(holdings: number[], targets: number[], newMoney: number): number[] {
  const n = holdings.length;
  const add = new Array<number>(n).fill(0);
  const money = nonNeg(newMoney);
  const t = targets.map((x) => nonNeg(x));
  const tSum = t.reduce((a, b) => a + b, 0);
  if (money <= 0 || tSum <= 0) return add;
  const w = t.map((x) => x / tSum);
  const h = holdings.map((x) => nonNeg(x));

  // Money needed to bring every class up to the highest ratio of holding to target.
  const idx = w.map((_, i) => i).filter((i) => w[i] > 0);
  const ratio = (i: number) => h[i] / w[i];
  idx.sort((a, b) => ratio(a) - ratio(b));
  const maxRatio = Math.max(...idx.map(ratio));
  const fullNeed = idx.reduce((s, i) => s + Math.max(0, w[i] * maxRatio - h[i]), 0);

  if (money >= fullNeed) {
    // Bring everything to the common level, then split the rest by target.
    const rest = money - fullNeed;
    for (const i of idx) add[i] = Math.max(0, w[i] * maxRatio - h[i]) + rest * w[i];
    return add;
  }

  // Find level L with sum over classes below L of (w_i L - h_i) = money.
  let sumH = 0;
  let sumW = 0;
  let level = 0;
  for (let k = 0; k < idx.length; k++) {
    sumH += h[idx[k]];
    sumW += w[idx[k]];
    level = (money + sumH) / sumW;
    const next = k + 1 < idx.length ? ratio(idx[k + 1]) : Infinity;
    if (level <= next) break;
  }
  for (const i of idx) add[i] = Math.max(0, w[i] * level - h[i]);
  return add;
}

export function calculateAssetAllocation(input: AssetAllocationInput): AssetAllocationResult {
  const h = ASSET_CLASSES.map((a) => nonNeg(input.holdings[a]));
  const t = ASSET_CLASSES.map((a) => nonNeg(input.targetPercent[a]));
  const total = h.reduce((a, b) => a + b, 0);
  const targetSum = t.reduce((a, b) => a + b, 0);
  const newMoney = nonNeg(input.newMoney);
  const adds = allocateNewMoney(h, t, newMoney);
  const totalAfter = total + newMoney;

  const rows: AssetAllocationRow[] = ASSET_CLASSES.map((asset, i) => {
    const targetAmount = targetSum > 0 ? (total * t[i]) / targetSum : 0;
    const after = h[i] + adds[i];
    return {
      asset,
      current: round2(h[i]),
      currentPercent: total > 0 ? round2((h[i] / total) * 100) : 0,
      targetPercent: t[i],
      targetAmount: round2(targetAmount),
      change: round2(targetAmount - h[i]),
      newMoneyAdd: round2(adds[i]),
      afterNewMoney: round2(after),
      afterNewMoneyPercent: totalAfter > 0 ? round2((after / totalAfter) * 100) : 0,
    };
  });

  const amountToMove = round2(rows.reduce((s, r) => s + Math.max(0, r.change), 0));

  // New money needed so no class has to be sold: lift the total until the
  // most over-weight class is exactly at its target share.
  let neededTotal = total;
  if (targetSum > 0) {
    for (let i = 0; i < h.length; i++) {
      if (t[i] > 0) neededTotal = Math.max(neededTotal, h[i] / (t[i] / targetSum));
      else if (h[i] > 0) neededTotal = Infinity;
    }
  }
  const needed = Number.isFinite(neededTotal) ? round2(neededTotal - total) : Infinity;

  return {
    total: round2(total),
    targetSum: round2(targetSum),
    rows,
    amountToMove,
    totalAfterNewMoney: round2(totalAfter),
    newMoneyFullyRebalances: Number.isFinite(needed) && newMoney + 0.005 >= needed,
    newMoneyNeededForFullRebalance: needed,
  };
}

// ---------------------------------------------------------------------------
// Brokerage and statutory charges
// ---------------------------------------------------------------------------

export interface BrokerageInput {
  segment: TradeSegment;
  /** Price per share, or per unit of the contract; for options, the premium. */
  buyPrice: number;
  sellPrice: number;
  quantity: number;
  brokerageType: "flat" | "percent";
  /** Flat brokerage per executed order (one buy order and one sell order). */
  flatPerOrder: number;
  /** Brokerage as % of the order value, capped at `capPerOrder` (0 = no cap). */
  brokeragePercent: number;
  capPerOrder: number;
  /** Exchange transaction charges (and IPFT, if any), entered by the user, in ₹ per lakh of turnover. */
  exchangeChargePerLakh: number;
  /** Any other charges entered by the user, e.g. a DP charge on a delivery sale. */
  otherCharges: number;
}

export interface BrokerageResult {
  buyValue: number;
  sellValue: number;
  turnover: number;
  brokerage: number;
  stt: number;
  exchangeCharges: number;
  sebiFee: number;
  stampDuty: number;
  gst: number;
  otherCharges: number;
  totalCharges: number;
  grossPnl: number;
  netPnl: number;
  /** Price move per unit needed to cover all charges. */
  breakEvenMove: number;
  /** Total charges as a share of turnover. */
  chargesPercentOfTurnover: number;
}

function brokerageOn(value: number, input: BrokerageInput): number {
  if (value <= 0) return 0;
  if (input.brokerageType === "flat") return nonNeg(input.flatPerOrder);
  const pct = (value * nonNeg(input.brokeragePercent)) / 100;
  const cap = nonNeg(input.capPerOrder);
  return cap > 0 ? Math.min(pct, cap) : pct;
}

/**
 * Statutory rates come from trading-charges.ts: STT by segment, stamp duty on
 * the buy side, SEBI turnover fee on both sides, and GST on brokerage +
 * exchange charges + SEBI fee. For options every value is premium x quantity.
 */
export function calculateBrokerage(input: BrokerageInput): BrokerageResult {
  const qty = nonNeg(input.quantity);
  const buyValue = nonNeg(input.buyPrice) * qty;
  const sellValue = nonNeg(input.sellPrice) * qty;
  const turnover = buyValue + sellValue;

  const brokerage = brokerageOn(buyValue, input) + brokerageOn(sellValue, input);
  const sttRates = sttPercents(input.segment);
  const stt = (buyValue * sttRates.buy + sellValue * sttRates.sell) / 100;
  const exchangeCharges = (turnover / 100000) * nonNeg(input.exchangeChargePerLakh);
  const sebiFee = (turnover * SEBI_TURNOVER_FEE.percentOfTurnover) / 100;
  const stampDuty = (buyValue * stampDutyPercent(input.segment)) / 100;
  const gst = ((brokerage + exchangeCharges + sebiFee) * GST_ON_BROKING.ratePercent) / 100;
  const other = nonNeg(input.otherCharges);
  const totalCharges = brokerage + stt + exchangeCharges + sebiFee + stampDuty + gst + other;
  const grossPnl = sellValue - buyValue;

  return {
    buyValue: round2(buyValue),
    sellValue: round2(sellValue),
    turnover: round2(turnover),
    brokerage: round2(brokerage),
    stt: round2(stt),
    exchangeCharges: round2(exchangeCharges),
    sebiFee: round2(sebiFee),
    stampDuty: round2(stampDuty),
    gst: round2(gst),
    otherCharges: round2(other),
    totalCharges: round2(totalCharges),
    grossPnl: round2(grossPnl),
    netPnl: round2(grossPnl - totalCharges),
    breakEvenMove: qty > 0 ? round2(totalCharges / qty) : 0,
    chargesPercentOfTurnover: turnover > 0 ? Math.round((totalCharges / turnover) * 100 * 10000) / 10000 : 0,
  };
}
