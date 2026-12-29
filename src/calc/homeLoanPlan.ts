/**
 * Home loan with optional prepayments and an under-construction (pre-EMI)
 * period, on top of the standard reducing-balance engine in ./emi.
 *
 * Prepayments:
 *  - a one-time lump sum paid with the EMI of month N;
 *  - an extra amount every month and/or every 12th month.
 * Each goes fully to principal straight after that month's EMI. Then either:
 *  - "tenure": the EMI stays the same and the loan closes earlier, or
 *  - "emi": the end date stays the same and the EMI is recalculated on the
 *    lower balance over the months that are left.
 *
 * Pre-EMI: while the property is being built, the bank disburses in stages
 * and charges interest only on what has been disbursed. Full EMIs start at
 * possession. The pre-EMI interest does not reduce the loan; it is a cost on
 * top, so it is added to the total cost.
 *
 * Assumptions: the rate stays fixed, and no prepayment charge applies
 * (RBI bars them on floating-rate home loans to individuals).
 */

import {
  MAX_SCHEDULE_MONTHS,
  calculateEMI,
  calculateLoan,
  monthlyRate,
  round2,
  toYearly,
  type LoanResult,
  type ScheduleRow,
  type YearRow,
} from "./emi.js";

export type PrepaymentMode = "tenure" | "emi";

export interface HomeLoanPlanInput {
  principal: number;
  annualRate: number;
  months: number;
  /** One-time prepayment, paid with the EMI of `lumpSumMonth`. */
  lumpSum?: number;
  /** 1-based month of the lump sum. */
  lumpSumMonth?: number;
  /** Extra principal paid with every EMI. */
  extraMonthly?: number;
  /** Extra principal paid with every 12th EMI. */
  extraYearly?: number;
  mode?: PrepaymentMode;
  /** Months of construction before full EMIs start. */
  preEmiMonths?: number;
  /** Average share of the loan disbursed during construction, in percent. */
  preEmiDisbursedPercent?: number;
}

export interface HomeLoanPlanResult {
  /** The same loan with no prepayments - the yardstick for the savings. */
  base: LoanResult;
  hasPrepayments: boolean;
  emi: number;
  /** In "emi" mode, the EMI after the last prepayment. Equals `emi` otherwise. */
  finalEmi: number;
  schedule: ScheduleRow[];
  yearly: YearRow[];
  months: number;
  totalInterest: number;
  totalPrepaid: number;
  /** EMIs plus prepayments. */
  totalPayment: number;
  interestSaved: number;
  monthsSaved: number;
  preEmi: {
    months: number;
    disbursed: number;
    monthlyInterest: number;
    totalInterest: number;
  };
  /** Everything paid to the lender: pre-EMI interest, EMIs and prepayments. */
  totalCost: number;
}

function nonNegative(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, value as number) : 0;
}

export function calculateHomeLoanPlan(input: HomeLoanPlanInput): HomeLoanPlanResult {
  const base = calculateLoan({
    principal: input.principal,
    annualRate: input.annualRate,
    months: input.months,
  });
  const principal = base.principal;
  const months = base.months;
  const r = monthlyRate(base.annualRate);
  const mode: PrepaymentMode = input.mode === "emi" ? "emi" : "tenure";

  const lumpSum = nonNegative(input.lumpSum);
  const lumpSumMonth = Math.round(nonNegative(input.lumpSumMonth));
  const extraMonthly = nonNegative(input.extraMonthly);
  const extraYearly = nonNegative(input.extraYearly);
  const hasPrepayments =
    (lumpSum > 0 && lumpSumMonth >= 1 && lumpSumMonth <= months) || extraMonthly > 0 || extraYearly > 0;

  const preEmiMonths = Math.min(Math.round(nonNegative(input.preEmiMonths)), 120);
  const disbursedShare = Math.min(nonNegative(input.preEmiDisbursedPercent ?? 100), 100) / 100;
  const disbursed = round2(principal * disbursedShare);
  const preEmiMonthly = round2(disbursed * r);
  const preEmi = {
    months: preEmiMonths,
    disbursed,
    monthlyInterest: preEmiMonths > 0 ? preEmiMonthly : 0,
    totalInterest: preEmiMonths > 0 ? round2(preEmiMonthly * preEmiMonths) : 0,
  };

  let schedule: ScheduleRow[] = base.schedule;
  let finalEmi = base.emi;

  if (hasPrepayments && principal > 0 && months > 0) {
    schedule = [];
    let balance = principal;
    let currentEmi = base.emi;
    for (let m = 1; balance > 0 && m <= MAX_SCHEDULE_MONTHS; m++) {
      const interest = round2(balance * r);
      let instalment = currentEmi;
      let principalPaid = round2(instalment - interest);
      if (m >= months || principalPaid >= balance) {
        principalPaid = round2(balance);
        instalment = round2(principalPaid + interest);
      }
      const opening = round2(balance);
      balance = round2(balance - principalPaid);

      let prepayment = 0;
      if (balance > 0) {
        prepayment += extraMonthly;
        if (extraYearly > 0 && m % 12 === 0) prepayment += extraYearly;
        if (lumpSum > 0 && m === lumpSumMonth) prepayment += lumpSum;
        prepayment = round2(Math.min(prepayment, balance));
        balance = round2(balance - prepayment);
      }

      schedule.push({
        month: m,
        openingBalance: opening,
        emi: instalment,
        principalPaid,
        interestPaid: interest,
        closingBalance: balance <= 0 ? 0 : balance,
        ...(prepayment > 0 ? { prepayment } : {}),
      });

      if (mode === "emi" && prepayment > 0 && balance > 0 && m < months) {
        currentEmi = calculateEMI({ principal: balance, annualRate: base.annualRate, months: months - m });
        finalEmi = currentEmi;
      }
    }
  }

  const totalInterest = round2(schedule.reduce((sum, row) => sum + row.interestPaid, 0));
  const totalPrepaid = round2(schedule.reduce((sum, row) => sum + (row.prepayment ?? 0), 0));
  const totalPayment = round2(schedule.reduce((sum, row) => sum + row.emi + (row.prepayment ?? 0), 0));

  return {
    base,
    hasPrepayments,
    emi: base.emi,
    finalEmi,
    schedule,
    yearly: hasPrepayments ? toYearly(schedule) : base.yearly,
    months: schedule.length,
    totalInterest,
    totalPrepaid,
    totalPayment,
    interestSaved: round2(Math.max(0, base.totalInterest - totalInterest)),
    monthsSaved: Math.max(0, base.months - schedule.length),
    preEmi,
    totalCost: round2(totalPayment + preEmi.totalInterest),
  };
}
