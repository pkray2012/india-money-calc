/**
 * Real-estate maths for the Stamp Duty, Property Affordability and Rental
 * Yield calculators.
 *
 * - Stamp duty: flat percentages of the dutiable value (the higher of the
 *   agreement value and any guideline/circle value the user enters), with an
 *   optional rupee cap on the registration fee.
 * - Affordability: the EMI budget and loan come from calculateAffordability
 *   (emi.ts); the RBI loan-to-value ceiling comes from rbiMaxLtvPercent
 *   (goalPlanning.ts). Neither is re-derived here.
 * - Rental yield: pre-tax. The house-property standard deduction is not in
 *   the library's verified tax rules, so no post-tax figure is computed.
 *
 * Every input is guarded: NaN, Infinity and negatives become safe values and
 * every output is finite and non-negative.
 */

import type { LoanRateRecord } from "../types/rate-records.js";
import type { Ownership, StampDutyStateRecord } from "../rules/stamp-duty.js";
import { calculateAffordability, round2 } from "./emi.js";
import { rbiMaxLtvPercent } from "./goalPlanning.js";

function safe(value: number, max = 1e12): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

function money(value: number): number {
  return Number.isFinite(value) ? round2(Math.max(0, value)) : 0;
}

// ---------------------------------------------------------------------------
// Stamp duty and registration
// ---------------------------------------------------------------------------

export interface StampDutyInput {
  /** Price in the sale agreement. */
  agreementValue: number;
  /** Government guideline / circle / ready-reckoner value; 0 when not entered. */
  guidelineValue?: number;
  /** Stamp duty, percent. */
  stampDutyPercent: number;
  /** Surcharge such as metro cess, percent of the same value. */
  surchargePercent?: number;
  /** Registration fee, percent. */
  registrationPercent: number;
  /** Rupee cap on the registration fee; 0 or null for no cap. */
  registrationCap?: number | null;
}

export interface StampDutyResult {
  agreementValue: number;
  /** Value the duty and fee are charged on. */
  dutiableValue: number;
  /** True when the guideline value is higher and is used instead. */
  usesGuidelineValue: boolean;
  stampDuty: number;
  surcharge: number;
  registrationFee: number;
  /** True when the registration cap reduced the fee. */
  registrationCapped: boolean;
  total: number;
  /** Total as a percent of the agreement value. */
  totalPercentOfPrice: number;
  /** Agreement value plus total charges. */
  totalCost: number;
}

export function calculateStampDuty(input: StampDutyInput): StampDutyResult {
  const agreementValue = money(safe(input.agreementValue));
  const guideline = money(safe(input.guidelineValue ?? 0));
  const usesGuidelineValue = guideline > agreementValue;
  const dutiableValue = usesGuidelineValue ? guideline : agreementValue;
  const stampDuty = money((dutiableValue * safe(input.stampDutyPercent, 100)) / 100);
  const surcharge = money((dutiableValue * safe(input.surchargePercent ?? 0, 100)) / 100);
  const uncappedFee = money((dutiableValue * safe(input.registrationPercent, 100)) / 100);
  const cap = safe(input.registrationCap ?? 0);
  const registrationCapped = cap > 0 && uncappedFee > cap;
  const registrationFee = registrationCapped ? money(cap) : uncappedFee;
  const total = money(stampDuty + surcharge + registrationFee);
  return {
    agreementValue,
    dutiableValue,
    usesGuidelineValue,
    stampDuty,
    surcharge,
    registrationFee,
    registrationCapped,
    total,
    totalPercentOfPrice: agreementValue > 0 ? round2((total / agreementValue) * 100) : 0,
    totalCost: money(agreementValue + total),
  };
}

/** One line of a state's charges. `percent` is null for a fixed rupee charge. */
export interface StateChargeLine {
  key: "stamp" | "transfer" | "additional" | "cess" | "registration" | "fixed";
  label: string;
  percent: number | null;
  amount: number;
  /** True when the rate came from the user, not the state's record. */
  entered: boolean;
}

export type EnterableCharge = "stamp" | "transfer" | "cess" | "registration";

export interface StateStampDutyInput {
  record: StampDutyStateRecord;
  location: string;
  ownership: Ownership;
  agreementValue: number;
  guidelineValue?: number;
  /** Rates the user typed for parts the record does not verify. NaN = not entered. */
  entered?: Partial<Record<EnterableCharge, number>>;
  /** True when the user says the optional cess applies in their area. */
  cessApplies?: boolean;
  /** Rupee cap the user gives for a registration fee they entered; 0 or absent for none. */
  enteredRegistrationCap?: number;
}

export interface StateStampDutyResult {
  agreementValue: number;
  dutiableValue: number;
  usesGuidelineValue: boolean;
  lines: StateChargeLine[];
  /** Parts whose rate the user still has to enter; the total waits for them. */
  missing: EnterableCharge[];
  registrationCapped: boolean;
  total: number;
  totalPercentOfPrice: number;
  totalCost: number;
}

/**
 * Stamp duty, transfer duty, additional duty, cess and registration fee for a
 * state record, each as its own line. A part the record leaves unverified
 * (null) uses the rate the user entered; until one is entered it is listed in
 * `missing` and never counted as 0.
 */
export function calculateStateStampDuty(input: StateStampDutyInput): StateStampDutyResult {
  const { record, location, ownership } = input;
  const agreementValue = money(safe(input.agreementValue));
  const guideline = money(safe(input.guidelineValue ?? 0));
  const usesGuidelineValue = guideline > agreementValue;
  const dutiableValue = usesGuidelineValue ? guideline : agreementValue;
  const ctx = { location, ownership, value: dutiableValue };
  const entered = input.entered ?? {};
  const lines: StateChargeLine[] = [];
  const missing: EnterableCharge[] = [];

  const resolve = (key: EnterableCharge, rate: number | null): { percent: number; entered: boolean } | null => {
    if (rate !== null) return { percent: rate, entered: false };
    const typed = entered[key];
    if (typed === undefined || !Number.isFinite(typed)) {
      missing.push(key);
      return null;
    }
    return { percent: typed, entered: true };
  };
  const pct = (percent: number) => money((dutiableValue * safe(percent, 100)) / 100);

  const stamp = resolve("stamp", record.stampDuty(ctx));
  if (stamp) lines.push({ key: "stamp", label: "Stamp duty", percent: stamp.percent, amount: pct(stamp.percent), entered: stamp.entered });

  if (record.areaDuty) {
    const area = resolve("transfer", record.areaDuty.rate(ctx));
    if (area && area.percent > 0) {
      lines.push({ key: "transfer", label: record.areaDuty.label, percent: area.percent, amount: pct(area.percent), entered: area.entered });
    }
  }

  const extra = record.additionalDuty;
  if (extra && dutiableValue > extra.aboveValue) {
    lines.push({ key: "additional", label: extra.label, percent: extra.percent, amount: pct(extra.percent), entered: false });
  }

  if (record.optionalCess && input.cessApplies) {
    const cess = resolve("cess", null);
    if (cess) lines.push({ key: "cess", label: record.optionalCess.label, percent: cess.percent, amount: pct(cess.percent), entered: true });
  }

  const reg = record.registration;
  const beyondChecked = reg.verifiedUpTo !== undefined && dutiableValue > reg.verifiedUpTo;
  const registration = resolve("registration", beyondChecked ? null : reg.percent(ctx));
  let registrationCapped = false;
  if (registration) {
    let fee = pct(registration.percent);
    if (!registration.entered && reg.cap !== null && fee > reg.cap) {
      fee = reg.cap;
      registrationCapped = true;
    }
    const userCap = safe(input.enteredRegistrationCap ?? 0);
    if (registration.entered && userCap > 0 && fee > userCap) {
      fee = money(userCap);
      registrationCapped = true;
    }
    if (!registration.entered && reg.min !== undefined) fee = Math.max(fee, reg.min);
    lines.push({ key: "registration", label: "Registration fee", percent: registration.percent, amount: money(fee), entered: registration.entered });
  }
  if (reg.fixed) {
    lines.push({ key: "fixed", label: reg.fixed.label[0].toUpperCase() + reg.fixed.label.slice(1), percent: null, amount: reg.fixed.amount, entered: false });
  }

  const total = money(lines.reduce((sum, l) => sum + l.amount, 0));
  return {
    agreementValue,
    dutiableValue,
    usesGuidelineValue,
    lines,
    missing,
    registrationCapped,
    total,
    totalPercentOfPrice: agreementValue > 0 ? round2((total / agreementValue) * 100) : 0,
    totalCost: money(agreementValue + total),
  };
}

// ---------------------------------------------------------------------------
// Property affordability
// ---------------------------------------------------------------------------

/**
 * Lowest published home loan starting rate among verified bank records.
 * Realised-range disclosures are skipped: they are rates charged in a past
 * period, not a rate on offer. Null when there is no record. This library
 * ships no bank rate data, so pass your own records (see
 * src/types/rate-records.ts).
 */
export function lowestHomeLoanRate(records: readonly LoanRateRecord[]): LoanRateRecord | null {
  let best: LoanRateRecord | null = null;
  for (const r of records) {
    if (r.product !== "home-loan" || r.realisedPeriod) continue;
    if (!Number.isFinite(r.startingRate) || r.startingRate <= 0) continue;
    if (!best || r.startingRate < best.startingRate) best = r;
  }
  return best;
}

/**
 * Smallest loan needed to buy at `price` with `savings` in hand, when stamp
 * duty and registration (`chargesPct` percent of the price) are paid in cash.
 */
function loanNeeded(price: number, savings: number, chargesPct: number): number {
  return Math.max(0, price * (1 + chargesPct / 100) - savings);
}

/** True when that loan is within RBI's LTV ceiling for its size. */
function withinLtv(price: number, savings: number, chargesPct: number): boolean {
  const loan = loanNeeded(price, savings, chargesPct);
  if (loan <= 0) return true;
  return loan <= (rbiMaxLtvPercent(loan) / 100) * price + 1e-6;
}

/**
 * Highest price the savings can support under the RBI LTV ceiling, with an
 * unlimited loan. The share of the price that must be borrowed rises with the
 * price while the ceiling only falls, so the prices that pass form one
 * interval from zero; bisection finds its top using rbiMaxLtvPercent itself.
 */
export function maxPriceByLtv(savings: number, chargesPct: number): number {
  const s = safe(savings);
  const c = safe(chargesPct, 100);
  if (s <= 0) return 0;
  let lo = 0;
  // Even a 0% LTV purchase cannot exceed this; a 100% loan is never allowed.
  let hi = s * 100;
  for (let i = 0; i < 200 && hi - lo > 0.005; i++) {
    const mid = (lo + hi) / 2;
    if (withinLtv(mid, s, c)) lo = mid;
    else hi = mid;
  }
  // The top of the interval is often a whole rupee (a bracket boundary).
  const up = Math.ceil(lo);
  return withinLtv(up, s, c) ? up : lo;
}

export interface PropertyAffordabilityInput {
  monthlyIncome: number;
  existingEmis: number;
  /** Share of income the lender lets go to all EMIs, percent. A lender policy, not a rule. */
  foirPercent: number;
  annualRate: number;
  tenureYears: number;
  /** Cash available for the down payment and purchase charges. */
  savings: number;
  /** Stamp duty plus registration, percent of the price. */
  chargesPercent: number;
}

export type AffordabilityConstraint = "income" | "savings";

export interface PropertyAffordabilityResult {
  /** EMI budget left after existing EMIs. */
  maxEmi: number;
  /** Largest loan that EMI can service. */
  maxLoan: number;
  /** Highest property price, in whole rupees. */
  maxPrice: number;
  /** Price the income alone would allow if savings were no limit beyond the cash share. */
  priceByIncome: number;
  /** Price the savings allow under the RBI LTV ceiling. */
  priceBySavings: number;
  /** Which limit sets the maximum price. */
  binding: AffordabilityConstraint;
  /** Loan actually used at the maximum price. */
  loanUsed: number;
  downPayment: number;
  charges: number;
  /** Loan as a percent of the price. */
  ltvPercent: number;
  /** RBI LTV ceiling for that loan size. */
  maxLtvPercent: number;
  /** EMI on the loan actually used. */
  emiOnLoanUsed: number;
}

export function calculatePropertyAffordability(input: PropertyAffordabilityInput): PropertyAffordabilityResult {
  const savings = money(safe(input.savings));
  const chargesPct = safe(input.chargesPercent, 100);
  const months = Math.round(safe(input.tenureYears, 50) * 12);
  const aff = calculateAffordability({
    monthlyIncome: safe(input.monthlyIncome),
    existingEmis: safe(input.existingEmis),
    annualRate: safe(input.annualRate, 100),
    months,
    foirPercent: safe(input.foirPercent, 100),
  });
  const maxEmi = aff.affordableEmi;
  const maxLoan = aff.loanAmount;

  // With the full loan and all savings: price x (1 + charges) = loan + savings.
  const priceByIncome = (maxLoan + savings) / (1 + chargesPct / 100);
  const priceBySavings = maxPriceByLtv(savings, chargesPct);
  const binding: AffordabilityConstraint = priceByIncome <= priceBySavings ? "income" : "savings";
  const maxPrice = Math.max(0, Math.floor(Math.min(priceByIncome, priceBySavings) + 1e-6));

  const loanUsed = money(Math.min(maxLoan, loanNeeded(maxPrice, savings, chargesPct)));
  const charges = money((maxPrice * chargesPct) / 100);
  const downPayment = money(maxPrice - loanUsed);
  const emiOnLoanUsed = maxLoan > 0 ? money((maxEmi * loanUsed) / maxLoan) : 0;

  return {
    maxEmi,
    maxLoan,
    maxPrice,
    priceByIncome: money(priceByIncome),
    priceBySavings: money(priceBySavings),
    binding,
    loanUsed,
    downPayment,
    charges,
    ltvPercent: maxPrice > 0 ? round2((loanUsed / maxPrice) * 100) : 0,
    maxLtvPercent: rbiMaxLtvPercent(loanUsed),
    emiOnLoanUsed,
  };
}

// ---------------------------------------------------------------------------
// Rental yield
// ---------------------------------------------------------------------------

export interface RentalYieldInput {
  propertyPrice: number;
  /** Purchase costs on top of the price (stamp duty, registration, brokerage). */
  purchaseCosts?: number;
  monthlyRent: number;
  /** Months a year the property is expected to sit empty. */
  vacancyMonths: number;
  /** Annual society maintenance and repairs paid by the owner. */
  maintenance: number;
  propertyTax: number;
  insurance: number;
  /** Annual letting costs: brokerage, agreement registration, agent fees. */
  lettingCosts: number;
  /** FD rate to compare with, percent a year. */
  fdRate: number;
}

export interface RentalYieldResult {
  /** Price plus purchase costs: the money tied up. */
  totalInvestment: number;
  /** Twelve months of rent. */
  annualRent: number;
  /** Rent for the months actually let. */
  rentCollected: number;
  vacancyLoss: number;
  annualCosts: number;
  /** Rent collected minus costs. Can be negative. */
  netIncome: number;
  /** Twelve months of rent / total investment, percent. */
  grossYield: number;
  /** Net income / total investment, percent. Can be negative. */
  netYield: number;
  /** Interest an FD of the same amount would pay in a year, before tax. */
  fdIncome: number;
  /** Net income minus FD income. Can be negative. */
  differenceVsFd: number;
  /** True when the net rent beats the FD. */
  beatsFd: boolean;
  /** Net income per month, averaged over the year. */
  netMonthly: number;
}

export function calculateRentalYield(input: RentalYieldInput): RentalYieldResult {
  const price = money(safe(input.propertyPrice));
  const totalInvestment = money(price + safe(input.purchaseCosts ?? 0));
  const rent = money(safe(input.monthlyRent));
  const vacancy = safe(input.vacancyMonths, 12);
  const annualRent = money(rent * 12);
  const rentCollected = money(rent * (12 - vacancy));
  const vacancyLoss = money(annualRent - rentCollected);
  const annualCosts = money(
    safe(input.maintenance) + safe(input.propertyTax) + safe(input.insurance) + safe(input.lettingCosts),
  );
  const netIncome = round2(rentCollected - annualCosts);
  const pct = (v: number) => (totalInvestment > 0 ? round2((v / totalInvestment) * 100) : 0);
  const fdIncome = money((totalInvestment * safe(input.fdRate, 100)) / 100);
  const differenceVsFd = round2(netIncome - fdIncome);
  return {
    totalInvestment,
    annualRent,
    rentCollected,
    vacancyLoss,
    annualCosts,
    netIncome,
    grossYield: pct(annualRent),
    netYield: pct(netIncome),
    fdIncome,
    differenceVsFd,
    beatsFd: differenceVsFd > 0,
    netMonthly: round2(netIncome / 12),
  };
}
