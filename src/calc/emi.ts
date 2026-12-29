/**
 * Deterministic EMI / loan engine.
 *
 * Reducing-balance EMI:
 *   EMI = P x r x (1 + r)^n / ((1 + r)^n - 1)
 * where r is the monthly rate (annual / 12 / 100) and n the number of months.
 *
 * Everything the UI shows is derived from these functions, so the headline
 * numbers always agree with the amortization schedule below them.
 */

export const MAX_SIMULATED_MONTHS = 1200; // 100 years - hard stop for simulations

/**
 * Hard ceiling on generated amortisation rows. No real retail loan in India
 * runs past 40 years; this exists so that a pasted or mistyped tenure can
 * never build an unbounded array on the browser's main thread.
 */
export const MAX_SCHEDULE_MONTHS = 600; // 50 years

export interface LoanInput {
  /** Financed amount in rupees. */
  principal: number;
  /** Annual nominal interest rate in percent, e.g. 8.5 */
  annualRate: number;
  /** Tenure in months. */
  months: number;
}

export interface ScheduleRow {
  month: number;
  openingBalance: number;
  emi: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
  /** Extra principal paid this month on top of the EMI (home loan prepayments). */
  prepayment?: number;
}

export interface YearRow {
  year: number;
  principalPaid: number;
  interestPaid: number;
  totalPaid: number;
  closingBalance: number;
}

export interface LoanResult {
  /** EMI rounded to the nearest rupee - the figure a lender would quote. */
  emi: number;
  /** Unrounded EMI, kept for reference and tests. */
  emiExact: number;
  principal: number;
  totalInterest: number;
  totalPayment: number;
  months: number;
  annualRate: number;
  monthlyRate: number;
  schedule: ScheduleRow[];
  yearly: YearRow[];
  /** Last instalment differs slightly because EMI is rounded to rupees. */
  finalInstalment: number;
  /** True when the requested tenure exceeded MAX_SCHEDULE_MONTHS and was clamped. */
  monthsCapped: boolean;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function monthlyRate(annualRate: number): number {
  return annualRate / 12 / 100;
}

/** Unrounded EMI. Returns 0 for non-positive principal or tenure. */
export function emiExact({ principal, annualRate, months }: LoanInput): number {
  if (!Number.isFinite(principal) || !Number.isFinite(annualRate) || !Number.isFinite(months)) return 0;
  if (principal <= 0 || months <= 0) return 0;
  const r = monthlyRate(annualRate);
  if (r === 0) return principal / months;
  const factor = Math.pow(1 + r, months);
  const emi = (principal * r * factor) / (factor - 1);
  return Number.isFinite(emi) ? emi : 0;
}

/**
 * EMI rounded to the nearest rupee. If rounding down would make the instalment
 * smaller than the first month's interest (possible only on very small
 * principals), round up so the loan still amortizes.
 */
export function calculateEMI(input: LoanInput): number {
  const exact = emiExact(input);
  if (exact <= 0) return 0;
  const rounded = Math.round(exact);
  const firstInterest = input.principal * monthlyRate(input.annualRate);
  if (rounded <= firstInterest) return Math.ceil(exact);
  return Math.max(rounded, 1);
}

/**
 * Full loan result: EMI, totals and the month-by-month schedule.
 * The schedule drives the totals, so displayed figures are always consistent.
 */
export function calculateLoan(input: LoanInput): LoanResult {
  // Non-finite or absurd tenures are clamped before any loop runs, so the
  // schedule below can never grow without bound.
  const requestedMonths = Number.isFinite(input.months) ? Math.round(input.months) : 0;
  const months = Math.min(Math.max(0, requestedMonths), MAX_SCHEDULE_MONTHS);
  const monthsCapped = requestedMonths > MAX_SCHEDULE_MONTHS;
  const principal = Number.isFinite(input.principal) ? Math.max(0, input.principal) : 0;
  const annualRate = Number.isFinite(input.annualRate) ? Math.max(0, input.annualRate) : 0;
  const r = monthlyRate(annualRate);
  const exact = emiExact({ principal, annualRate, months });
  const emi = calculateEMI({ principal, annualRate, months });

  const schedule: ScheduleRow[] = [];
  let balance = principal;
  let totalInterest = 0;
  let totalPayment = 0;

  for (let m = 1; m <= months && balance > 0; m++) {
    const interest = round2(balance * r);
    const isLast = m === months;
    let instalment = emi;
    let principalPaid = round2(instalment - interest);

    if (isLast || principalPaid >= balance) {
      principalPaid = round2(balance);
      instalment = round2(principalPaid + interest);
    }

    const closing = round2(balance - principalPaid);
    schedule.push({
      month: m,
      openingBalance: round2(balance),
      emi: instalment,
      principalPaid,
      interestPaid: interest,
      closingBalance: closing <= 0 ? 0 : closing,
    });

    totalInterest = round2(totalInterest + interest);
    totalPayment = round2(totalPayment + instalment);
    balance = closing <= 0 ? 0 : closing;
  }

  return {
    emi,
    emiExact: round2(exact),
    principal: round2(principal),
    totalInterest,
    totalPayment,
    months,
    annualRate,
    monthlyRate: r,
    schedule,
    yearly: toYearly(schedule),
    finalInstalment: schedule.length ? schedule[schedule.length - 1].emi : 0,
    monthsCapped,
  };
}

/** Groups a monthly schedule into financial-year-agnostic 12-month blocks. */
export function toYearly(schedule: ScheduleRow[]): YearRow[] {
  const years: YearRow[] = [];
  schedule.forEach((row, index) => {
    const yearIndex = Math.floor(index / 12);
    if (!years[yearIndex]) {
      years[yearIndex] = {
        year: yearIndex + 1,
        principalPaid: 0,
        interestPaid: 0,
        totalPaid: 0,
        closingBalance: 0,
      };
    }
    const y = years[yearIndex];
    const prepaid = row.prepayment ?? 0;
    y.principalPaid = round2(y.principalPaid + row.principalPaid + prepaid);
    y.interestPaid = round2(y.interestPaid + row.interestPaid);
    y.totalPaid = round2(y.totalPaid + row.emi + prepaid);
    y.closingBalance = row.closingBalance;
  });
  return years;
}

export interface DownPaymentInput {
  price: number;
  downPayment: number;
  annualRate: number;
  months: number;
  /** Exchange / trade-in value deducted like a down payment. */
  exchangeValue?: number;
  /** One-time processing fee, charged upfront (not financed). */
  processingFee?: number;
}

export interface DownPaymentResult extends LoanResult {
  price: number;
  downPayment: number;
  exchangeValue: number;
  processingFee: number;
  financedAmount: number;
  /** Down payment + all instalments + processing fee. */
  totalCost: number;
}

/** Price minus down payment and exchange value, then a normal reducing-balance loan. */
export function calculateWithDownPayment(input: DownPaymentInput): DownPaymentResult {
  const price = Math.max(0, input.price || 0);
  const exchangeValue = clamp(input.exchangeValue ?? 0, 0, price);
  const downPayment = clamp(input.downPayment || 0, 0, Math.max(0, price - exchangeValue));
  const processingFee = Math.max(0, input.processingFee ?? 0);
  const financedAmount = round2(Math.max(0, price - downPayment - exchangeValue));

  const loan = calculateLoan({
    principal: financedAmount,
    annualRate: input.annualRate,
    months: input.months,
  });

  return {
    ...loan,
    price: round2(price),
    downPayment: round2(downPayment),
    exchangeValue: round2(exchangeValue),
    processingFee: round2(processingFee),
    financedAmount,
    totalCost: round2(downPayment + loan.totalPayment + processingFee),
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export interface TenureComparisonRow {
  months: number;
  emi: number;
  totalInterest: number;
  totalPayment: number;
}

/** Same loan across several tenures - powers the comparison tables. */
export function compareTenures(
  base: Omit<LoanInput, "months">,
  tenures: number[],
): TenureComparisonRow[] {
  return tenures
    .filter((m) => Number.isFinite(m) && m > 0)
    .map((months) => {
      const result = calculateLoan({ ...base, months });
      return {
        months,
        emi: result.emi,
        totalInterest: result.totalInterest,
        totalPayment: result.totalPayment,
      };
    });
}

export interface PrepaymentInput {
  outstanding: number;
  emi: number;
  annualRate: number;
  remainingMonths: number;
  prepayment: number;
}

export interface PrepaymentResult {
  ok: boolean;
  error?: string;
  /** Payoff without the prepayment, simulated with the EMI entered. */
  baseMonths: number;
  baseInterest: number;
  baseTotalPaid: number;
  /** Payoff with the prepayment applied today, EMI unchanged. */
  newMonths: number;
  newInterest: number;
  newTotalPaid: number;
  monthsSaved: number;
  interestSaved: number;
  /** Alternative: keep the original tenure, reduce the EMI instead. */
  reducedEmi: number;
  reducedEmiInterest: number;
  reducedEmiInterestSaved: number;
}

/**
 * Prepayment impact. Assumptions:
 * - the prepayment is made today, in one go, and goes fully to principal;
 * - the interest rate stays fixed for the rest of the loan;
 * - no prepayment penalty or fee is included.
 */
export function calculatePrepayment(input: PrepaymentInput): PrepaymentResult {
  const outstanding = Math.max(0, input.outstanding || 0);
  const emi = Math.max(0, input.emi || 0);
  const r = monthlyRate(Math.max(0, input.annualRate || 0));
  const prepayment = clamp(input.prepayment || 0, 0, outstanding);
  const remainingMonths = Math.max(0, Math.round(input.remainingMonths || 0));

  const empty: PrepaymentResult = {
    ok: false,
    baseMonths: 0,
    baseInterest: 0,
    baseTotalPaid: 0,
    newMonths: 0,
    newInterest: 0,
    newTotalPaid: 0,
    monthsSaved: 0,
    interestSaved: 0,
    reducedEmi: 0,
    reducedEmiInterest: 0,
    reducedEmiInterestSaved: 0,
  };

  if (outstanding <= 0 || emi <= 0 || remainingMonths <= 0) {
    return { ...empty, error: "Enter an outstanding balance, EMI and remaining tenure." };
  }
  if (emi <= outstanding * r) {
    return {
      ...empty,
      error: "This EMI is smaller than one month's interest, so the loan would never close. Check the EMI and rate.",
    };
  }

  const base = simulate(outstanding, emi, r);
  const after = simulate(round2(outstanding - prepayment), emi, r);

  const reducedBalance = round2(outstanding - prepayment);
  const reducedEmi = calculateEMI({
    principal: reducedBalance,
    annualRate: input.annualRate,
    months: remainingMonths,
  });
  const reducedLoan = calculateLoan({
    principal: reducedBalance,
    annualRate: input.annualRate,
    months: remainingMonths,
  });

  return {
    ok: true,
    baseMonths: base.months,
    baseInterest: base.interest,
    baseTotalPaid: base.totalPaid,
    newMonths: after.months,
    newInterest: after.interest,
    newTotalPaid: round2(after.totalPaid + prepayment),
    monthsSaved: Math.max(0, base.months - after.months),
    interestSaved: round2(base.interest - after.interest),
    reducedEmi,
    reducedEmiInterest: reducedLoan.totalInterest,
    reducedEmiInterestSaved: round2(base.interest - reducedLoan.totalInterest),
  };
}

/** Runs a fixed EMI against a balance until it clears. */
function simulate(balance: number, emi: number, r: number) {
  let months = 0;
  let interest = 0;
  let totalPaid = 0;
  let remaining = balance;
  while (remaining > 0 && months < MAX_SIMULATED_MONTHS) {
    const monthInterest = round2(remaining * r);
    let principalPaid = round2(emi - monthInterest);
    let paid = emi;
    if (principalPaid >= remaining) {
      principalPaid = remaining;
      paid = round2(remaining + monthInterest);
    }
    if (principalPaid <= 0) break;
    remaining = round2(remaining - principalPaid);
    interest = round2(interest + monthInterest);
    totalPaid = round2(totalPaid + paid);
    months += 1;
  }
  return { months, interest: round2(interest), totalPaid: round2(totalPaid) };
}

export interface AffordabilityInput {
  monthlyIncome: number;
  existingEmis: number;
  annualRate: number;
  months: number;
  /** Share of income lenders typically allow towards all EMIs. */
  foirPercent?: number;
}

export interface AffordabilityResult {
  affordableEmi: number;
  loanAmount: number;
  totalInterest: number;
  totalPayment: number;
  foirPercent: number;
  emiBudget: number;
}

/**
 * Estimates the EMI and loan a given income could support.
 * FOIR (fixed obligations to income ratio) defaults to 50%, a common
 * benchmark; lenders set their own limits.
 */
export function calculateAffordability(input: AffordabilityInput): AffordabilityResult {
  const foirPercent = clamp(input.foirPercent ?? 50, 1, 80);
  const income = Math.max(0, input.monthlyIncome || 0);
  const existing = Math.max(0, input.existingEmis || 0);
  const months = Math.max(0, Math.round(input.months || 0));
  const emiBudget = round2((income * foirPercent) / 100);
  const affordableEmi = round2(Math.max(0, emiBudget - existing));
  const loanAmount = principalFromEMI(affordableEmi, input.annualRate, months);
  const totalPayment = round2(affordableEmi * months);

  return {
    affordableEmi,
    loanAmount,
    totalInterest: round2(Math.max(0, totalPayment - loanAmount)),
    totalPayment,
    foirPercent,
    emiBudget,
  };
}

/** Inverse of the EMI formula: the loan a given EMI can service. */
export function principalFromEMI(emi: number, annualRate: number, months: number): number {
  if (!Number.isFinite(emi) || emi <= 0 || months <= 0) return 0;
  const r = monthlyRate(Math.max(0, annualRate || 0));
  if (r === 0) return round2(emi * months);
  const factor = Math.pow(1 + r, months);
  const principal = (emi * (factor - 1)) / (r * factor);
  return Number.isFinite(principal) ? round2(principal) : 0;
}

export interface CreditCardEmiInput {
  amount: number;
  annualRate: number;
  months: number;
  processingFee?: number;
  /** GST charged on interest and fees. Default 18%. */
  gstPercent?: number;
}

export interface CreditCardEmiResult extends LoanResult {
  processingFee: number;
  gstPercent: number;
  gstAmount: number;
  totalCost: number;
}

/** Card EMI: interest plus an upfront processing fee, with GST on both. */
export function calculateCreditCardEmi(input: CreditCardEmiInput): CreditCardEmiResult {
  const processingFee = Math.max(0, input.processingFee ?? 0);
  const gstPercent = clamp(input.gstPercent ?? 18, 0, 50);
  const loan = calculateLoan({
    principal: Math.max(0, input.amount || 0),
    annualRate: input.annualRate,
    months: input.months,
  });
  const gstAmount = round2(((loan.totalInterest + processingFee) * gstPercent) / 100);
  return {
    ...loan,
    processingFee: round2(processingFee),
    gstPercent,
    gstAmount,
    totalCost: round2(loan.totalPayment + processingFee + gstAmount),
  };
}

export interface ZeroCostEmiInput {
  price: number;
  downPayment: number;
  months: number;
  processingFee?: number;
  /** Discount the merchant would have given on an upfront payment. */
  forgoneDiscount?: number;
}

export interface ZeroCostEmiResult {
  financedAmount: number;
  /** The instalment charged in every month except the last. */
  emi: number;
  /**
   * The last instalment. Dividing a financed amount by a tenure rarely lands
   * on whole rupees, so the remainder is carried into the final instalment -
   * which is what lenders actually do. emi x (n - 1) + finalInstalment always
   * equals the financed amount exactly.
   */
  finalInstalment: number;
  /** True when the final instalment differs from the regular one. */
  hasFinalAdjustment: boolean;
  months: number;
  totalInstalments: number;
  processingFee: number;
  forgoneDiscount: number;
  /** Down payment + instalments + fee + the discount you gave up. */
  effectiveCost: number;
  /** Effective cost minus the sticker price. */
  extraOverPrice: number;
}

/**
 * "Zero cost" EMI as it is actually billed: the instalments add up to the
 * financed amount, but processing fees and a forgone upfront discount still
 * make the purchase cost more than the sticker price.
 */
export function calculateZeroCostEmi(input: ZeroCostEmiInput): ZeroCostEmiResult {
  const price = Math.max(0, input.price || 0);
  const downPayment = clamp(input.downPayment || 0, 0, price);
  const months = Math.max(1, Math.round(input.months || 1));
  const processingFee = Math.max(0, input.processingFee ?? 0);
  const forgoneDiscount = clamp(input.forgoneDiscount ?? 0, 0, price);
  const financedAmount = round2(price - downPayment);

  // Regular instalments are whole rupees; the remainder lands on the last one
  // so the instalments always add up to the financed amount exactly.
  const emi = months > 0 ? Math.floor(financedAmount / months) : 0;
  const finalInstalment =
    months > 0 ? round2(financedAmount - emi * (months - 1)) : 0;
  const totalInstalments = round2(emi * Math.max(0, months - 1) + finalInstalment);

  return {
    financedAmount,
    emi,
    finalInstalment,
    hasFinalAdjustment: months > 1 && round2(finalInstalment) !== emi,
    months,
    totalInstalments,
    processingFee: round2(processingFee),
    forgoneDiscount: round2(forgoneDiscount),
    effectiveCost: round2(price + processingFee + forgoneDiscount),
    extraOverPrice: round2(processingFee + forgoneDiscount),
  };
}
