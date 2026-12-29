/**
 * Credit card calculators: the minimum-due trap, paying off several cards,
 * cash withdrawals, foreign currency spends and reward value.
 *
 * Conventions (RBI Master Direction on credit cards, 2022):
 *  - Interest compounds monthly on the outstanding balance; GST is charged on
 *    interest and fees but is never itself capitalised (it is paid with the
 *    bill, not added to the balance that earns interest).
 *  - Once a balance is carried, the interest-free period is lost, so new
 *    purchases attract interest from the day they are made.
 *  - The minimum amount due always covers the month's interest and GST, so
 *    paying it never makes the balance grow.
 */

const MAX_MONTHS = 600;
const round2 = (n: number) => Math.round(n * 100) / 100;
const pos = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);

export interface MinimumDueInput {
  balance: number;
  /** Interest per month, percent (e.g. 3.75). */
  monthlyRate: number;
  /** Minimum due as percent of the bill. */
  minimumPercent: number;
  /** Minimum due floor in rupees. */
  minimumAmount: number;
  /** New purchases each month while a balance is carried. */
  newSpendsPerMonth: number;
  /** "minimum" pays the minimum due each month; a number pays that amount (or the minimum, if higher). */
  payment: "minimum" | number;
  gstRate: number;
}

export interface MinimumDueRow {
  month: number;
  opening: number;
  newSpends: number;
  interest: number;
  gst: number;
  payment: number;
  closing: number;
}

export interface MinimumDueResult {
  rows: MinimumDueRow[];
  /** False when the payment never clears the balance (or it takes longer than 50 years). */
  clears: boolean;
  months: number;
  totalInterest: number;
  totalGst: number;
  totalPaid: number;
  /** Interest charged on new purchases because the interest-free period is lost. */
  interestOnNewSpends: number;
  firstMonthInterest: number;
  firstMonthGst: number;
}

/**
 * Month by month: interest on the balance carried (and on new purchases from
 * the day they are made, taken as half a month on average), GST on that
 * interest, then the payment.
 */
export function simulateMinimumDue(input: MinimumDueInput): MinimumDueResult {
  const r = pos(input.monthlyRate) / 100;
  const g = pos(input.gstRate) / 100;
  const pct = pos(input.minimumPercent) / 100;
  const floor = pos(input.minimumAmount);
  const spends = pos(input.newSpendsPerMonth);
  let balance = pos(input.balance);
  const rows: MinimumDueRow[] = [];
  let totalInterest = 0;
  let totalGst = 0;
  let totalPaid = 0;
  let interestOnNewSpends = 0;
  let clears = balance === 0;

  for (let month = 1; month <= MAX_MONTHS && balance > 0.005; month++) {
    const opening = balance;
    const spendInterest = spends * r * 0.5;
    const interest = opening * r + spendInterest;
    const gst = interest * g;
    const due = opening + spends + interest + gst;
    // Minimum due: the larger of the percentage and the floor, but always at least this month's interest + GST.
    const minimumDue = Math.min(due, Math.max(pct * due, floor, interest + gst));
    const wanted = input.payment === "minimum" ? minimumDue : Math.max(minimumDue, pos(input.payment));
    const payment = Math.min(due, wanted);
    // GST is paid first and never carried; what remains of the payment reduces the balance.
    const closing = round2(due - payment);
    rows.push({
      month,
      opening: round2(opening),
      newSpends: spends,
      interest: round2(interest),
      gst: round2(gst),
      payment: round2(payment),
      closing,
    });
    totalInterest += interest;
    totalGst += gst;
    totalPaid += payment;
    interestOnNewSpends += spendInterest;
    // If the balance is not falling, it never will.
    if (closing >= opening - 0.005 && month > 1) {
      clears = false;
      break;
    }
    balance = closing;
    if (balance <= 0.005) clears = true;
  }
  if (balance > 0.005) clears = false;

  return {
    rows,
    clears,
    months: clears ? rows.length : Infinity,
    totalInterest: round2(totalInterest),
    totalGst: round2(totalGst),
    totalPaid: round2(totalPaid),
    interestOnNewSpends: round2(interestOnNewSpends),
    firstMonthInterest: rows[0]?.interest ?? 0,
    firstMonthGst: rows[0]?.gst ?? 0,
  };
}

export interface CardDebt {
  name: string;
  balance: number;
  /** Annual interest rate, percent. */
  annualRate: number;
  /** Minimum payment each month, rupees. */
  minimumPayment: number;
}

export type PayoffMethod = "avalanche" | "snowball";

export interface PayoffResult {
  method: PayoffMethod;
  clears: boolean;
  months: number;
  totalInterest: number;
  totalGst: number;
  totalPaid: number;
  /** Month each card is cleared, by card name. */
  clearedIn: Record<string, number>;
  /** Total balance at the end of each month. */
  balances: number[];
}

/**
 * Pay every card's minimum, then put whatever is left of the monthly budget
 * on one card: the highest rate first (avalanche) or the smallest balance
 * first (snowball). A cleared card's payment rolls on to the next.
 */
export function simulatePayoff(cards: CardDebt[], monthlyBudget: number, method: PayoffMethod, gstRate: number): PayoffResult {
  const g = pos(gstRate) / 100;
  const state = cards.filter((c) => pos(c.balance) > 0).map((c) => ({ ...c, balance: pos(c.balance) }));
  const clearedIn: Record<string, number> = {};
  const balances: number[] = [];
  let totalInterest = 0;
  let totalGst = 0;
  let totalPaid = 0;
  let month = 0;
  const budget = pos(monthlyBudget);

  while (state.some((c) => c.balance > 0.005) && month < MAX_MONTHS) {
    month++;
    const before = state.reduce((s, c) => s + c.balance, 0);
    let left = budget;
    // Interest and GST for the month; GST is due with the bill.
    for (const c of state) {
      if (c.balance <= 0.005) continue;
      const interest = c.balance * (pos(c.annualRate) / 1200);
      const gst = interest * g;
      c.balance += interest;
      totalInterest += interest;
      totalGst += gst;
      left -= gst;
      totalPaid += gst;
    }
    // Minimums first.
    for (const c of state) {
      if (c.balance <= 0.005 || left <= 0) continue;
      const pay = Math.min(c.balance, pos(c.minimumPayment), left);
      c.balance -= pay;
      left -= pay;
      totalPaid += pay;
    }
    // The rest goes to the target card(s), in order.
    const order = state
      .filter((c) => c.balance > 0.005)
      .sort((a, b) => (method === "avalanche" ? b.annualRate - a.annualRate || a.balance - b.balance : a.balance - b.balance || b.annualRate - a.annualRate));
    for (const c of order) {
      if (left <= 0) break;
      const pay = Math.min(c.balance, left);
      c.balance -= pay;
      left -= pay;
      totalPaid += pay;
    }
    for (const c of state) if (c.balance <= 0.005 && clearedIn[c.name] === undefined) clearedIn[c.name] = month;
    const after = state.reduce((s, c) => s + Math.max(0, c.balance), 0);
    balances.push(round2(after));
    if (after >= before - 0.005) break; // budget does not cover interest: never clears
  }
  const clears = state.every((c) => c.balance <= 0.005);
  return {
    method,
    clears,
    months: clears ? month : Infinity,
    totalInterest: round2(totalInterest),
    totalGst: round2(totalGst),
    totalPaid: round2(totalPaid),
    clearedIn,
    balances,
  };
}

/** Smallest monthly budget (to the rupee) that clears all cards within `months`; null if none up to the total balance. */
export function budgetToClearIn(cards: CardDebt[], months: number, method: PayoffMethod, gstRate: number): number | null {
  const target = Math.max(1, Math.round(months));
  const total = cards.reduce((s, c) => s + pos(c.balance), 0);
  if (total <= 0) return 0;
  let lo = 0;
  let hi = total * 2 + 1000;
  if (simulatePayoff(cards, hi, method, gstRate).months > target) return null;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (simulatePayoff(cards, mid, method, gstRate).months <= target) hi = mid;
    else lo = mid;
  }
  return hi;
}

export interface CashWithdrawalInput {
  amount: number;
  feePercent: number;
  minimumFee: number;
  /** Interest per month, percent. */
  monthlyRate: number;
  days: number;
  gstRate: number;
}

export interface CashWithdrawalResult {
  fee: number;
  interest: number;
  gst: number;
  totalCost: number;
  /** Total cost as an annual percentage of the amount, for the days held. */
  effectiveAnnualCost: number;
}

/** Cash has no interest-free period: interest runs daily from the day of withdrawal. */
export function cashWithdrawalCost(input: CashWithdrawalInput): CashWithdrawalResult {
  const amount = pos(input.amount);
  const days = Math.max(1, Math.round(pos(input.days)));
  const fee = amount > 0 ? Math.max((pos(input.feePercent) / 100) * amount, pos(input.minimumFee)) : 0;
  const interest = amount * ((pos(input.monthlyRate) * 12) / 100) * (days / 365);
  const gst = (fee + interest) * (pos(input.gstRate) / 100);
  const totalCost = fee + interest + gst;
  return {
    fee: round2(fee),
    interest: round2(interest),
    gst: round2(gst),
    totalCost: round2(totalCost),
    effectiveAnnualCost: amount > 0 ? round2((totalCost / amount) * (365 / days) * 100) : 0,
  };
}

export interface ForexInput {
  foreignAmount: number;
  /** Rupees per unit of foreign currency (entered by the user). */
  exchangeRate: number;
  markupPercent: number;
  /** Extra markup when the merchant converts to rupees (dynamic currency conversion). */
  dccPercent: number;
  gstRate: number;
}

export interface ForexResult {
  base: number;
  markup: number;
  dcc: number;
  gst: number;
  total: number;
  effectiveRate: number;
  /** What the same spend costs on a card with no markup (and no DCC). */
  zeroMarkupTotal: number;
  extraCost: number;
}

export function forexCost(input: ForexInput): ForexResult {
  const base = pos(input.foreignAmount) * pos(input.exchangeRate);
  const markup = (base * pos(input.markupPercent)) / 100;
  const dcc = (base * pos(input.dccPercent)) / 100;
  const gst = ((markup + dcc) * pos(input.gstRate)) / 100;
  const total = base + markup + dcc + gst;
  return {
    base: round2(base),
    markup: round2(markup),
    dcc: round2(dcc),
    gst: round2(gst),
    total: round2(total),
    effectiveRate: input.foreignAmount > 0 ? round2(total / input.foreignAmount) : 0,
    zeroMarkupTotal: round2(base),
    extraCost: round2(total - base),
  };
}

export interface RewardCategory {
  name: string;
  monthlySpend: number;
  /** Reward points earned per ₹100 spent in this category. */
  pointsPer100: number;
  /** Most points this category can earn in a month (0 = no cap). */
  monthlyCap: number;
}

export interface RewardsInput {
  categories: RewardCategory[];
  /** Rupee value of one point. */
  pointValue: number;
  annualFee: number;
  /** Yearly spend at which the fee is waived (0 = never waived). */
  waiverSpend: number;
  gstRate: number;
}

export interface RewardsResult {
  yearlySpend: number;
  yearlyPoints: number;
  yearlyValue: number;
  feeWaived: boolean;
  /** Fee plus GST, or 0 when waived. */
  feeCost: number;
  netValue: number;
  /** Yearly spend (at the same mix) at which rewards equal the fee; null if rewards are zero. */
  breakEvenSpend: number | null;
  byCategory: { name: string; points: number; value: number; capped: boolean }[];
}

export function rewardsValue(input: RewardsInput): RewardsResult {
  const value = pos(input.pointValue);
  const byCategory = input.categories.map((c) => {
    const raw = (pos(c.monthlySpend) / 100) * pos(c.pointsPer100);
    const monthly = c.monthlyCap > 0 ? Math.min(raw, c.monthlyCap) : raw;
    return { name: c.name, points: round2(monthly * 12), value: round2(monthly * 12 * value), capped: c.monthlyCap > 0 && raw > c.monthlyCap };
  });
  const yearlySpend = input.categories.reduce((s, c) => s + pos(c.monthlySpend) * 12, 0);
  const yearlyPoints = byCategory.reduce((s, c) => s + c.points, 0);
  const yearlyValue = byCategory.reduce((s, c) => s + c.value, 0);
  const feeWaived = input.waiverSpend > 0 && yearlySpend >= input.waiverSpend;
  const feeCost = feeWaived ? 0 : pos(input.annualFee) * (1 + pos(input.gstRate) / 100);
  const valuePerRupee = yearlySpend > 0 ? yearlyValue / yearlySpend : 0;
  return {
    yearlySpend: round2(yearlySpend),
    yearlyPoints: round2(yearlyPoints),
    yearlyValue: round2(yearlyValue),
    feeWaived,
    feeCost: round2(feeCost),
    netValue: round2(yearlyValue - feeCost),
    breakEvenSpend: valuePerRupee > 0 ? round2((pos(input.annualFee) * (1 + pos(input.gstRate) / 100)) / valuePerRupee) : null,
    byCategory,
  };
}

export interface UtilizationResult {
  totalLimit: number;
  totalBalance: number;
  percentUsed: number;
  /** Payment needed to bring use down to the target percent (0 if already there). */
  paymentToTarget: number;
}

export function creditUtilization(cards: { limit: number; balance: number }[], targetPercent = 30): UtilizationResult {
  const totalLimit = cards.reduce((s, c) => s + pos(c.limit), 0);
  const totalBalance = cards.reduce((s, c) => s + pos(c.balance), 0);
  const percentUsed = totalLimit > 0 ? (totalBalance / totalLimit) * 100 : 0;
  const allowed = (totalLimit * targetPercent) / 100;
  return {
    totalLimit,
    totalBalance,
    percentUsed: round2(percentUsed),
    paymentToTarget: round2(Math.max(0, totalBalance - allowed)),
  };
}
