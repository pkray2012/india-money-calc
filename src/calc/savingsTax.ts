/**
 * Savings and tax tools:
 *  - tax saving: room left in each old-regime deduction limit and
 *    the tax effect of filling it, against the new regime.
 *  - PPF loan and withdrawal: PPF balance, loan and partial-withdrawal
 *    limits year by year under the PPF Scheme, 2019.
 *  - emergency fund: target fund, gap and months to reach it.
 *
 * Every statutory figure is imported from src/rules; nothing is retyped.
 */

import { OLD_TAX_REGIME_RULES } from "../rules/tax-rules.js";
import { PPF_LOAN_WITHDRAWAL_RULES } from "../rules/ppf-loan-withdrawal.js";
import {
  calculateNewRegimeTax,
  calculateOldRegimeTax,
  type AgeGroup,
  type IncomeTaxInputs,
  type RegimeTaxBreakdown,
} from "./incomeTax.js";

/* ------------------------------------------------------------------ */
/* Tax saving (old regime deductions vs new regime)                    */
/* ------------------------------------------------------------------ */

const CAPS = OLD_TAX_REGIME_RULES.deductionCaps;

/** The items people usually put towards the 80C limit. */
export const SECTION_80C_ITEMS = [
  { key: "ppf", label: "PPF deposits" },
  { key: "elss", label: "ELSS mutual funds" },
  { key: "epf", label: "EPF (your own share)" },
  { key: "lifeInsurance", label: "Life insurance premiums" },
  { key: "homeLoanPrincipal", label: "Home loan principal repaid" },
  { key: "tuition", label: "Children's tuition fees" },
  { key: "nsc", label: "NSC" },
  { key: "ssy", label: "Sukanya Samriddhi deposits" },
  { key: "taxSaverFd", label: "5-year tax-saver FD" },
] as const;

export type Section80CKey = (typeof SECTION_80C_ITEMS)[number]["key"];

export interface TaxSavingInputs {
  grossIncome: number;
  salaried?: boolean;
  ageGroup?: AgeGroup;
  /** Amounts already paid or planned this year, by 80C item. */
  investments80C: Partial<Record<Section80CKey, number>>;
  /** Health insurance premium for yourself, spouse and children. */
  healthInsuranceSelf: number;
  /** Health insurance premium for parents aged 60 or more. */
  healthInsuranceSeniorParents: number;
  /** Your own extra NPS contribution (the 80CCD(1B) limit). */
  npsExtra: number;
  /** Interest paid on a home loan for a self-occupied home. */
  homeLoanInterest: number;
}

export type LimitKey = "80C" | "80D-self" | "80D-parents" | "80CCD(1B)" | "24(b)";

export interface LimitRow {
  key: LimitKey;
  label: string;
  /** What you entered. */
  paid: number;
  cap: number;
  /** min(paid, cap): what counts. */
  claimed: number;
  /** cap - claimed. */
  room: number;
  /** Old-regime tax saved if only this room were filled. */
  taxSavedIfFilled: number;
  /** True for limits you fill by investing (80C, NPS), not by spending. */
  investable: boolean;
}

export interface TaxSavingResult {
  total80C: number;
  limits: LimitRow[];
  oldRegime: RegimeTaxBreakdown;
  newRegime: RegimeTaxBreakdown;
  /** Lower of the two today; "either" on a tie. */
  betterNow: "old" | "new" | "either";
  /** |old - new| today. */
  differenceNow: number;
  /** Extra investment that would fill the 80C and NPS rooms. */
  extraInvestmentToFill: number;
  /** Old-regime tax with the 80C and NPS rooms filled. */
  oldRegimeIfInvestmentsFilled: RegimeTaxBreakdown;
  /** Old-regime tax saved by that extra investment. */
  taxSavedByFilling: number;
  /** Lower regime after filling; "either" on a tie. */
  betterAfterFilling: "old" | "new" | "either";
  /** Tax saved per ₹100 of extra 80C/NPS investment (0 when there is no room). */
  savingPer100: number;
}

function clampMoney(v: number | undefined): number {
  return Number.isFinite(v) ? Math.max(0, v as number) : 0;
}

function oldInputs(
  base: Pick<TaxSavingInputs, "grossIncome" | "salaried" | "ageGroup">,
  c80: number,
  d80: number,
  nps: number,
  interest: number,
): IncomeTaxInputs {
  return {
    grossIncome: base.grossIncome,
    salaried: base.salaried ?? true,
    ageGroup: base.ageGroup ?? "general",
    deduction80C: c80,
    deduction80D: d80,
    nps80CCD1B: nps,
    homeLoanInterest24b: interest,
  };
}

function better(oldTax: number, newTax: number): "old" | "new" | "either" {
  if (oldTax < newTax) return "old";
  if (newTax < oldTax) return "new";
  return "either";
}

export function calculateTaxSaving(inputs: TaxSavingInputs): TaxSavingResult {
  const base = {
    grossIncome: clampMoney(inputs.grossIncome),
    salaried: inputs.salaried ?? true,
    ageGroup: inputs.ageGroup ?? "general",
  };
  const total80C = SECTION_80C_ITEMS.reduce((s, it) => s + clampMoney(inputs.investments80C[it.key]), 0);

  const paid = {
    "80C": total80C,
    "80D-self": clampMoney(inputs.healthInsuranceSelf),
    "80D-parents": clampMoney(inputs.healthInsuranceSeniorParents),
    "80CCD(1B)": clampMoney(inputs.npsExtra),
    "24(b)": clampMoney(inputs.homeLoanInterest),
  } as const;
  const caps: Record<LimitKey, number> = {
    "80C": CAPS.section80C,
    // The higher limit applies when the taxpayer is a senior citizen.
    "80D-self": base.ageGroup === "general" ? CAPS.section80D_Self : CAPS.section80D_SelfSenior,
    "80D-parents": CAPS.section80D_SeniorParents,
    "80CCD(1B)": CAPS.section80CCD1B_NPS,
    "24(b)": CAPS.section24bHomeLoanInterest,
  };
  const claimed = (k: LimitKey) => Math.min(paid[k], caps[k]);

  const taxWith = (over: Partial<Record<LimitKey, number>>) => {
    const v = (k: LimitKey) => over[k] ?? claimed(k);
    return calculateOldRegimeTax(
      oldInputs(base, v("80C"), v("80D-self") + v("80D-parents"), v("80CCD(1B)"), v("24(b)")),
    );
  };

  const oldRegime = taxWith({});
  const newRegime = calculateNewRegimeTax(base.grossIncome, base.salaried);

  const meta: { key: LimitKey; label: string; investable: boolean }[] = [
    { key: "80C", label: "80C (PPF, ELSS, EPF, insurance and others)", investable: true },
    { key: "80D-self", label: "80D health insurance: self and family", investable: false },
    { key: "80D-parents", label: "80D health insurance: parents aged 60+", investable: false },
    { key: "80CCD(1B)", label: "80CCD(1B) extra NPS contribution", investable: true },
    { key: "24(b)", label: "24(b) home loan interest (self-occupied)", investable: false },
  ];

  const limits: LimitRow[] = meta.map(({ key, label, investable }) => {
    const room = caps[key] - claimed(key);
    const filled = room > 0 ? taxWith({ [key]: caps[key] }).totalTax : oldRegime.totalTax;
    return {
      key,
      label,
      paid: paid[key],
      cap: caps[key],
      claimed: claimed(key),
      room,
      taxSavedIfFilled: oldRegime.totalTax - filled,
      investable,
    };
  });

  const room80C = caps["80C"] - claimed("80C");
  const roomNps = caps["80CCD(1B)"] - claimed("80CCD(1B)");
  const extraInvestmentToFill = room80C + roomNps;
  const oldRegimeIfInvestmentsFilled = taxWith({ "80C": caps["80C"], "80CCD(1B)": caps["80CCD(1B)"] });
  const taxSavedByFilling = oldRegime.totalTax - oldRegimeIfInvestmentsFilled.totalTax;

  return {
    total80C,
    limits,
    oldRegime,
    newRegime,
    betterNow: better(oldRegime.totalTax, newRegime.totalTax),
    differenceNow: Math.abs(oldRegime.totalTax - newRegime.totalTax),
    extraInvestmentToFill,
    oldRegimeIfInvestmentsFilled,
    taxSavedByFilling,
    betterAfterFilling: better(oldRegimeIfInvestmentsFilled.totalTax, newRegime.totalTax),
    savingPer100: extraInvestmentToFill > 0 ? (taxSavedByFilling / extraInvestmentToFill) * 100 : 0,
  };
}

/* ------------------------------------------------------------------ */
/* PPF loan and partial withdrawal by year                             */
/* ------------------------------------------------------------------ */

const PPF = PPF_LOAN_WITHDRAWAL_RULES;

export interface PpfLoanWithdrawalInputs {
  /** Calendar year the opening financial year starts in: 2021 means FY 2021-22. */
  openingFyStart: number;
  /** Deposit each financial year, assumed made by 5 April so it earns the full year's interest. */
  yearlyDeposit: number;
  /** PPF interest rate, % a year, applied to every year. */
  ratePercent: number;
  /** Optional balance you know, at the end of the financial year starting in knownFyStart. */
  knownBalance?: { fyStart: number; balance: number } | null;
  /** Months until a loan is repaid in full, for the interest-cost column. */
  loanRepayMonths?: number;
}

export type PpfBalanceSource = "projected" | "entered" | "estimated";

export interface PpfYearRow {
  year: number;
  fyStart: number;
  fyLabel: string;
  deposit: number;
  interest: number;
  closingBalance: number;
  source: PpfBalanceSource;
  loanAllowed: boolean;
  maxLoan: number;
  withdrawalAllowed: boolean;
  maxWithdrawal: number;
  /** Interest charged on the account's loan rule for maxLoan over loanRepayMonths. */
  loanInterest: number;
  /** PPF interest the borrowed amount does not earn while it is out (approximate, simple). */
  loanLostPpfInterest: number;
  loanTotalCost: number;
}

export interface PpfLoanWithdrawalResult {
  rows: PpfYearRow[];
  loanRatePercent: number;
  loanRepayMonths: number;
  /** Effective yearly cost of a loan: loan interest rate plus the PPF rate given up. */
  effectiveLoanCostPercent: number;
  maturityBalance: number;
  maturityFyLabel: string;
  firstLoanFyLabel: string;
  lastLoanFyLabel: string;
  firstWithdrawalFyLabel: string;
}

export function fyLabel(fyStart: number): string {
  return `${fyStart}-${String((fyStart + 1) % 100).padStart(2, "0")}`;
}

/** PPF loan interest for a loan repaid in one go after `months` months. */
export function ppfLoanInterest(principal: number, months: number): { ratePercent: number; interest: number } {
  const p = Math.max(0, principal);
  const m = Math.max(0, months);
  const ratePercent = m > PPF.loanRepaymentMonths ? PPF.loanPenalInterestPercent : PPF.loanInterestPercent;
  return { ratePercent, interest: Math.round((p * ratePercent * m) / 1200) };
}

export function maxPpfLoan(balanceEndOfSecondPrecedingYear: number): number {
  return Math.floor(Math.max(0, balanceEndOfSecondPrecedingYear) * PPF.loanLimitShare);
}

export function maxPpfWithdrawal(balanceEndOfFourthPrecedingYear: number, balanceEndOfPrecedingYear: number): number {
  return Math.floor(
    Math.max(0, Math.min(balanceEndOfFourthPrecedingYear, balanceEndOfPrecedingYear)) * PPF.withdrawalLimitShare,
  );
}

export function calculatePpfLoanWithdrawal(inputs: PpfLoanWithdrawalInputs): PpfLoanWithdrawalResult {
  const deposit = Math.max(0, inputs.yearlyDeposit);
  const r = Math.max(0, inputs.ratePercent) / 100;
  const months = Math.max(1, Math.round(inputs.loanRepayMonths ?? PPF.loanRepaymentMonths));
  const years = PPF.maturityYear;

  // closing[n] for n = 1..years; closing[0] = 0 (before opening).
  const closing: number[] = new Array(years + 1).fill(0);
  const source: PpfBalanceSource[] = new Array(years + 1).fill("projected");
  const interest: number[] = new Array(years + 1).fill(0);

  const knownIdx =
    inputs.knownBalance && Number.isFinite(inputs.knownBalance.balance)
      ? inputs.knownBalance.fyStart - inputs.openingFyStart + 1
      : 0;
  const hasKnown = knownIdx >= 1 && knownIdx <= years;

  const step = (open: number) => {
    const base = open + deposit;
    const i = Math.round(base * r);
    return { close: base + i, i };
  };

  if (hasKnown) {
    const known = Math.max(0, inputs.knownBalance!.balance);
    closing[knownIdx] = known;
    source[knownIdx] = "entered";
    // Back-estimate earlier years: close_n = (close_{n-1} + D)(1 + r).
    for (let n = knownIdx - 1; n >= 1; n--) {
      closing[n] = Math.max(0, Math.round(closing[n + 1] / (1 + r) - deposit));
      source[n] = "estimated";
    }
    for (let n = 1; n <= knownIdx; n++) {
      // Interest shown for the known/estimated years is what the model implies.
      const base = closing[n - 1] + deposit;
      interest[n] = Math.max(0, closing[n] - base);
    }
    for (let n = knownIdx + 1; n <= years; n++) {
      const s = step(closing[n - 1]);
      closing[n] = s.close;
      interest[n] = s.i;
    }
  } else {
    for (let n = 1; n <= years; n++) {
      const s = step(closing[n - 1]);
      closing[n] = s.close;
      interest[n] = s.i;
    }
  }

  const rows: PpfYearRow[] = [];
  for (let n = 1; n <= years; n++) {
    const fyStart = inputs.openingFyStart + n - 1;
    const loanAllowed = n >= PPF.loanFirstYear && n <= PPF.loanLastYear;
    const withdrawalAllowed = n >= PPF.withdrawalFirstYear;
    const maxLoan = loanAllowed ? maxPpfLoan(closing[n - PPF.loanReferenceLag]) : 0;
    const maxWithdrawal = withdrawalAllowed
      ? maxPpfWithdrawal(closing[n - PPF.withdrawalLagLong], closing[n - PPF.withdrawalLagShort])
      : 0;
    const li = ppfLoanInterest(maxLoan, months).interest;
    const lost = Math.round((maxLoan * r * months) / 12);
    rows.push({
      year: n,
      fyStart,
      fyLabel: fyLabel(fyStart),
      deposit,
      interest: interest[n],
      closingBalance: closing[n],
      source: source[n],
      loanAllowed,
      maxLoan,
      withdrawalAllowed,
      maxWithdrawal,
      loanInterest: li,
      loanLostPpfInterest: lost,
      loanTotalCost: li + lost,
    });
  }

  const loanRatePercent = ppfLoanInterest(1, months).ratePercent;
  return {
    rows,
    loanRatePercent,
    loanRepayMonths: months,
    effectiveLoanCostPercent: loanRatePercent + r * 100,
    maturityBalance: closing[years],
    maturityFyLabel: fyLabel(inputs.openingFyStart + years - 1),
    firstLoanFyLabel: fyLabel(inputs.openingFyStart + PPF.loanFirstYear - 1),
    lastLoanFyLabel: fyLabel(inputs.openingFyStart + PPF.loanLastYear - 1),
    firstWithdrawalFyLabel: fyLabel(inputs.openingFyStart + PPF.withdrawalFirstYear - 1),
  };
}

/* ------------------------------------------------------------------ */
/* Emergency fund                                                      */
/* ------------------------------------------------------------------ */

export interface EmergencyExpenses {
  rent: number;
  emis: number;
  groceries: number;
  utilities: number;
  insurance: number;
  schoolFees: number;
  other: number;
}

export interface EmergencyFundInputs {
  expenses: EmergencyExpenses;
  monthsOfCover: number;
  existingSavings: number;
  monthlySaving: number;
  /** Assumed return on the fund (sweep FD or liquid fund), % a year, compounded monthly. */
  annualReturn: number;
  /** Months of expenses kept in a savings account for instant access. */
  instantAccessMonths: number;
}

export interface EmergencyFundResult {
  monthlyEssential: number;
  target: number;
  gap: number;
  /** Months of saving to reach the target; 0 if already there; null if it never gets there. */
  monthsToTarget: number | null;
  /** Fund balance at the end of each month from today until the target (month 0 = today). */
  path: { month: number; balance: number; savedToDate: number }[];
  savingsAccountPart: number;
  sweepOrLiquidPart: number;
  /** Months of expenses existing savings already cover. */
  monthsCoveredNow: number;
}

const MAX_MONTHS = 600;

export function monthsToReach(target: number, start: number, monthly: number, annualReturn: number): number | null {
  const goal = Math.max(0, target);
  let bal = Math.max(0, start);
  if (bal >= goal) return 0;
  const i = Math.max(0, annualReturn) / 1200;
  const s = Math.max(0, monthly);
  if (s === 0 && (i === 0 || bal === 0)) return null;
  for (let m = 1; m <= MAX_MONTHS; m++) {
    bal = bal * (1 + i) + s;
    if (bal >= goal - 1e-6) return m;
  }
  return null;
}

export function calculateEmergencyFund(inputs: EmergencyFundInputs): EmergencyFundResult {
  const e = inputs.expenses;
  const monthlyEssential = [e.rent, e.emis, e.groceries, e.utilities, e.insurance, e.schoolFees, e.other]
    .map(clampMoney)
    .reduce((a, b) => a + b, 0);
  const months = Math.max(0, inputs.monthsOfCover);
  const target = Math.round(monthlyEssential * months);
  const existing = clampMoney(inputs.existingSavings);
  const gap = Math.max(0, target - existing);
  const monthly = clampMoney(inputs.monthlySaving);
  const monthsToTarget = monthsToReach(target, existing, monthly, inputs.annualReturn);

  const i = Math.max(0, inputs.annualReturn) / 1200;
  const path: EmergencyFundResult["path"] = [{ month: 0, balance: existing, savedToDate: 0 }];
  if (monthsToTarget && monthsToTarget > 0) {
    let bal = existing;
    for (let m = 1; m <= monthsToTarget; m++) {
      bal = bal * (1 + i) + monthly;
      path.push({ month: m, balance: Math.round(bal), savedToDate: monthly * m });
    }
  }

  const instant = Math.max(0, Math.min(months, inputs.instantAccessMonths));
  const savingsAccountPart = Math.min(target, Math.round(monthlyEssential * instant));

  return {
    monthlyEssential,
    target,
    gap,
    monthsToTarget,
    path,
    savingsAccountPart,
    sweepOrLiquidPart: target - savingsAccountPart,
    monthsCoveredNow: monthlyEssential > 0 ? existing / monthlyEssential : 0,
  };
}
