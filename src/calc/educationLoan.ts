/**
 * Education loan engine: interest during the moratorium (course period +
 * grace period), the EMI on what is owed when repayment starts, and an
 * estimate of the Section 80E deduction on the interest paid.
 *
 * Assumptions:
 *  - the whole amount is disbursed at the start (banks often release it
 *    year by year, so real moratorium interest is usually lower);
 *  - the rate stays the same throughout;
 *  - "simple": interest accrues on the amount disbursed only and is added
 *    to the loan when repayment starts;
 *    "compound": interest is added to the balance every month;
 *    "paid": interest is paid every month during the moratorium, so the
 *    loan does not grow.
 */
import { calculateLoan, monthlyRate, round2, type LoanResult } from "./emi.js";

export type MoratoriumMode = "simple" | "compound" | "paid";

export const MORATORIUM_MODES: MoratoriumMode[] = ["simple", "compound", "paid"];

export interface EducationLoanInput {
  principal: number;
  annualRate: number;
  /** Course length in months. */
  courseMonths: number;
  /** Grace period after the course, in months. */
  graceMonths: number;
  /** Repayment tenure after the moratorium, in months. */
  repaymentMonths: number;
  mode: MoratoriumMode;
}

export interface EducationLoanResult {
  principal: number;
  moratoriumMonths: number;
  /** Interest for the whole moratorium (accrued, or paid if mode is "paid"). */
  moratoriumInterest: number;
  /** Monthly interest payment during the moratorium (mode "paid"), else 0. */
  moratoriumMonthlyPayment: number;
  /** What is owed when EMIs start. */
  principalAtRepayment: number;
  emi: number;
  /** Interest inside the EMIs. */
  repaymentInterest: number;
  /** Moratorium interest + repayment interest. */
  totalInterest: number;
  /** Everything paid: moratorium payments (if any) + all EMIs. */
  totalPayment: number;
  loan: LoanResult;
  /**
   * Interest paid in cash, by 12-month period counted from the first
   * disbursement (index 0 = months 1-12). Interest added to the loan during
   * the moratorium is not "paid" until it is repaid as principal, so it is
   * not counted here.
   */
  interestPaidByYear: number[];
}

/** Interest that accrues over the moratorium on `principal`. */
export function moratoriumInterest(
  principal: number,
  annualRate: number,
  months: number,
  mode: MoratoriumMode,
): number {
  if (!(principal > 0) || !(months > 0) || !(annualRate > 0)) return 0;
  const r = monthlyRate(annualRate);
  if (mode === "compound") return round2(principal * (Math.pow(1 + r, months) - 1));
  // Simple interest and interest paid monthly come to the same total.
  return round2(principal * r * months);
}

export function calculateEducationLoan(input: EducationLoanInput): EducationLoanResult {
  const principal = Number.isFinite(input.principal) ? Math.max(0, input.principal) : 0;
  const annualRate = Number.isFinite(input.annualRate) ? Math.max(0, input.annualRate) : 0;
  const course = Number.isFinite(input.courseMonths) ? Math.max(0, Math.round(input.courseMonths)) : 0;
  const grace = Number.isFinite(input.graceMonths) ? Math.max(0, Math.round(input.graceMonths)) : 0;
  const moratoriumMonths = course + grace;
  const mode = input.mode;

  const morInterest = moratoriumInterest(principal, annualRate, moratoriumMonths, mode);
  const paid = mode === "paid";
  const moratoriumMonthlyPayment = paid && moratoriumMonths > 0 ? round2(principal * monthlyRate(annualRate)) : 0;
  const principalAtRepayment = round2(paid ? principal : principal + morInterest);

  const loan = calculateLoan({ principal: principalAtRepayment, annualRate, months: input.repaymentMonths });

  const interestPaidByYear: number[] = [];
  const add = (month: number, amount: number) => {
    const y = Math.floor((month - 1) / 12);
    while (interestPaidByYear.length <= y) interestPaidByYear.push(0);
    interestPaidByYear[y] = round2(interestPaidByYear[y] + amount);
  };
  if (paid) for (let m = 1; m <= moratoriumMonths; m++) add(m, moratoriumMonthlyPayment);
  for (const row of loan.schedule) add(moratoriumMonths + row.month, row.interestPaid);
  // Months before repayment with nothing paid still occupy their years.
  const totalMonths = moratoriumMonths + loan.schedule.length;
  while (interestPaidByYear.length < Math.ceil(totalMonths / 12)) interestPaidByYear.push(0);

  const moratoriumPaid = paid ? round2(moratoriumMonthlyPayment * moratoriumMonths) : 0;
  const moratoriumTotal = paid ? moratoriumPaid : morInterest;

  return {
    principal,
    moratoriumMonths,
    moratoriumInterest: moratoriumTotal,
    moratoriumMonthlyPayment,
    principalAtRepayment,
    emi: loan.emi,
    repaymentInterest: loan.totalInterest,
    totalInterest: round2(moratoriumTotal + loan.totalInterest),
    totalPayment: round2(moratoriumPaid + loan.totalPayment),
    loan,
    interestPaidByYear,
  };
}

export interface Section80eRow {
  /** 1-based year counted from the first disbursement. */
  year: number;
  interestPaid: number;
  /** Inside the claim window (from the first year interest is paid). */
  claimable: boolean;
  taxSaved: number;
}

export interface Section80eResult {
  rows: Section80eRow[];
  /** First year (1-based) in which any interest is paid, or 0 if none. */
  firstClaimYear: number;
  totalDeduction: number;
  totalTaxSaved: number;
  /** Interest paid after the claim window closes. */
  interestOutsideWindow: number;
}

/**
 * Estimated Section 80E tax saving: interest paid (no rupee cap) times the
 * slab rate plus cess, for `claimYears` consecutive years starting with the
 * first year interest is paid (null = no limit). It does not check that
 * the taxpayer has enough taxable income to absorb the deduction.
 */
export function section80eSaving(
  interestPaidByYear: number[],
  slabPercent: number,
  cessRate: number,
  claimYears: number | null,
): Section80eResult {
  const first = interestPaidByYear.findIndex((v) => v > 0);
  const rate = (Math.max(0, slabPercent) / 100) * (1 + Math.max(0, cessRate));
  let totalDeduction = 0;
  let totalTaxSaved = 0;
  let outside = 0;
  const rows = interestPaidByYear.map((interest, i) => {
    const claimable =
      first >= 0 && i >= first && (claimYears === null || i < first + claimYears) && interest > 0;
    const taxSaved = claimable ? Math.round(interest * rate) : 0;
    if (claimable) {
      totalDeduction += interest;
      totalTaxSaved += taxSaved;
    } else if (interest > 0) {
      outside += interest;
    }
    return { year: i + 1, interestPaid: interest, claimable, taxSaved };
  });
  return {
    rows,
    firstClaimYear: first + 1,
    totalDeduction: round2(totalDeduction),
    totalTaxSaved,
    interestOutsideWindow: round2(outside),
  };
}
