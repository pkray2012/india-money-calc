/**
 * Debt payoff planner: Avalanche vs Snowball.
 *
 * Every month:
 *   1. interest is added to each open debt at (annual rate / 12) on its balance;
 *   2. the minimum payment is paid on every open debt (or the whole balance, if smaller);
 *   3. whatever is left of the monthly budget goes to the target debt, then the next.
 *
 * The monthly budget is fixed at (sum of all minimum payments + extra amount).
 * When a debt is cleared its minimum is not dropped: it rolls into the budget
 * for the remaining debts. That rollover is what makes both methods work.
 *
 * Avalanche targets the highest interest rate first (lowest total interest).
 * Snowball targets the smallest starting balance first (quickest early wins).
 *
 * Assumptions:
 * - rates stay fixed and interest compounds monthly on the outstanding balance;
 * - minimum payments are fixed amounts as entered (a card's real minimum due
 *   shrinks as the balance falls, so paying a fixed amount is faster than the bank's minimum);
 * - no new spending on any card, no late fees, GST on interest or prepayment charges;
 * - a plan that has not closed every debt within MAX_PAYOFF_MONTHS is reported as never finishing.
 */
import { round2 } from "./emi.js";

export const MAX_PAYOFF_MONTHS = 600; // 50 years
export const MAX_DEBTS = 10;

export type PayoffStrategy = "avalanche" | "snowball";

export interface Debt {
  name: string;
  balance: number;
  /** Annual interest rate in percent. */
  annualRate: number;
  /** Fixed monthly minimum payment / EMI in rupees. */
  minPayment: number;
}

export interface DebtPayoffInput {
  debts: Debt[];
  /** Extra amount paid every month on top of all minimums. */
  extraMonthly: number;
}

export interface DebtPayoffItem {
  /** Position in the input list. */
  index: number;
  name: string;
  startingBalance: number;
  /** Month the debt is fully repaid (1-based), or null if it never clears. */
  paidOffMonth: number | null;
  interestPaid: number;
  totalPaid: number;
}

export interface StrategyResult {
  strategy: PayoffStrategy;
  /** True when every debt reaches zero within MAX_PAYOFF_MONTHS. */
  debtFree: boolean;
  /** Months until the last debt is cleared (MAX_PAYOFF_MONTHS when not debt-free). */
  months: number;
  totalInterest: number;
  totalPaid: number;
  /** Debts in the order they are cleared; uncleared debts last. */
  payoffOrder: DebtPayoffItem[];
  /** Total outstanding at the end of each 12-month block. */
  yearlyBalance: { year: number; balance: number }[];
}

export interface DebtFlag {
  index: number;
  name: string;
  /** First month's interest on this debt. */
  monthlyInterest: number;
  minPayment: number;
}

export interface DebtPayoffResult {
  monthlyBudget: number;
  totalDebt: number;
  /** Debts whose minimum payment does not cover even the first month's interest. */
  minBelowInterest: DebtFlag[];
  avalanche: StrategyResult;
  snowball: StrategyResult;
  /** Avalanche with no extra amount, to show what the extra saves. */
  minimumsOnly: StrategyResult;
}

function clean(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function sanitizeDebts(debts: Debt[]): Debt[] {
  return debts.slice(0, MAX_DEBTS).map((d, i) => ({
    name: (d.name ?? "").trim() || `Debt ${i + 1}`,
    balance: round2(clean(d.balance)),
    annualRate: Math.min(clean(d.annualRate), 100),
    minPayment: round2(clean(d.minPayment)),
  }));
}

/** Indices of debts in the order a strategy targets them. */
export function targetOrder(debts: Debt[], strategy: PayoffStrategy): number[] {
  const idx = debts.map((_, i) => i);
  return idx.sort((a, b) => {
    const da = debts[a];
    const db = debts[b];
    if (strategy === "avalanche") {
      return db.annualRate - da.annualRate || da.balance - db.balance || a - b;
    }
    return da.balance - db.balance || db.annualRate - da.annualRate || a - b;
  });
}

export function simulateStrategy(
  rawDebts: Debt[],
  extraMonthly: number,
  strategy: PayoffStrategy,
): StrategyResult {
  const debts = sanitizeDebts(rawDebts);
  const extra = round2(clean(extraMonthly));
  const order = targetOrder(debts, strategy);
  const budget = round2(debts.reduce((s, d) => s + d.minPayment, 0) + extra);

  const balance = debts.map((d) => d.balance);
  const interest = debts.map(() => 0);
  const paid = debts.map(() => 0);
  const paidOffMonth: (number | null)[] = debts.map((d) => (d.balance <= 0 ? 0 : null));
  const yearlyBalance: { year: number; balance: number }[] = [];

  let month = 0;
  const open = () => balance.some((b) => b > 0);

  while (open() && month < MAX_PAYOFF_MONTHS) {
    month += 1;

    // 1. Interest.
    for (let i = 0; i < debts.length; i++) {
      if (balance[i] <= 0) continue;
      const add = round2((balance[i] * debts[i].annualRate) / 1200);
      balance[i] = round2(balance[i] + add);
      interest[i] = round2(interest[i] + add);
    }

    // 2. Minimums.
    let left = budget;
    for (let i = 0; i < debts.length; i++) {
      if (balance[i] <= 0) continue;
      const pay = round2(Math.min(debts[i].minPayment, balance[i], left));
      balance[i] = round2(balance[i] - pay);
      paid[i] = round2(paid[i] + pay);
      left = round2(left - pay);
    }

    // 3. Everything left goes to targets in strategy order.
    for (const i of order) {
      if (left <= 0) break;
      if (balance[i] <= 0) continue;
      const pay = round2(Math.min(left, balance[i]));
      balance[i] = round2(balance[i] - pay);
      paid[i] = round2(paid[i] + pay);
      left = round2(left - pay);
    }

    for (let i = 0; i < debts.length; i++) {
      if (balance[i] <= 0) {
        balance[i] = 0;
        if (paidOffMonth[i] === null) paidOffMonth[i] = month;
      }
    }

    if (month % 12 === 0 || !open()) {
      yearlyBalance.push({
        year: Math.ceil(month / 12),
        balance: round2(balance.reduce((s, b) => s + b, 0)),
      });
    }
  }

  const items: DebtPayoffItem[] = debts.map((d, i) => ({
    index: i,
    name: d.name,
    startingBalance: d.balance,
    paidOffMonth: paidOffMonth[i],
    interestPaid: interest[i],
    totalPaid: paid[i],
  }));
  const payoffOrder = [...items].sort((a, b) => {
    const ma = a.paidOffMonth ?? Infinity;
    const mb = b.paidOffMonth ?? Infinity;
    if (ma !== mb) return ma - mb;
    return order.indexOf(a.index) - order.indexOf(b.index);
  });

  const debtFree = !open();
  return {
    strategy,
    debtFree,
    months: debtFree ? Math.max(0, ...items.map((it) => it.paidOffMonth ?? 0)) : MAX_PAYOFF_MONTHS,
    totalInterest: round2(interest.reduce((s, x) => s + x, 0)),
    totalPaid: round2(paid.reduce((s, x) => s + x, 0)),
    payoffOrder,
    yearlyBalance,
  };
}

export function calculateDebtPayoff(input: DebtPayoffInput): DebtPayoffResult {
  const debts = sanitizeDebts(input.debts);
  const extra = round2(clean(input.extraMonthly));
  const minBelowInterest: DebtFlag[] = [];
  debts.forEach((d, i) => {
    const monthlyInterest = round2((d.balance * d.annualRate) / 1200);
    if (d.balance > 0 && monthlyInterest > 0 && d.minPayment <= monthlyInterest) {
      minBelowInterest.push({ index: i, name: d.name, monthlyInterest, minPayment: d.minPayment });
    }
  });
  return {
    monthlyBudget: round2(debts.reduce((s, d) => s + d.minPayment, 0) + extra),
    totalDebt: round2(debts.reduce((s, d) => s + d.balance, 0)),
    minBelowInterest,
    avalanche: simulateStrategy(debts, extra, "avalanche"),
    snowball: simulateStrategy(debts, extra, "snowball"),
    minimumsOnly: simulateStrategy(debts, 0, "avalanche"),
  };
}
