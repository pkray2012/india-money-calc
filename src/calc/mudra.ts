/**
 * PMMY (Pradhan Mantri MUDRA Yojana) loan helper.
 *
 * Category limits, as published by MUDRA (https://www.mudra.org.in), checked 2026-10-21:
 *   Shishu       up to ₹50,000
 *   Kishor       ₹50,001 to ₹5,00,000
 *   Tarun        ₹5,00,001 to ₹10,00,000
 *   Tarun Plus   ₹10,00,001 to ₹20,00,000 (for borrowers who have availed and repaid a Tarun loan)
 *
 * Assumptions:
 * - The interest rate is whatever the user enters. PMMY does not fix one rate:
 *   the lending bank sets it under RBI guidelines.
 * - Repayment is a standard reducing-balance EMI at a fixed rate (calculateLoan).
 * - Processing fees, insurance and any other charges are excluded.
 */
import { calculateLoan, type LoanResult } from "./emi.js";

export type MudraCategory = "shishu" | "kishor" | "tarun" | "tarunplus";

export interface MudraCategoryInfo {
  id: MudraCategory;
  name: string;
  /** Smallest amount in the category, in rupees. */
  min: number;
  /** Largest amount in the category, in rupees. */
  max: number;
}

export const MUDRA_CATEGORIES: readonly MudraCategoryInfo[] = [
  { id: "shishu", name: "Shishu", min: 1, max: 50000 },
  { id: "kishor", name: "Kishor", min: 50001, max: 500000 },
  { id: "tarun", name: "Tarun", min: 500001, max: 1000000 },
  { id: "tarunplus", name: "Tarun Plus", min: 1000001, max: 2000000 },
] as const;

export const MUDRA_CATEGORY_IDS: readonly MudraCategory[] = MUDRA_CATEGORIES.map((c) => c.id);

/** Upper limit of all PMMY loans (Tarun Plus). */
export const MUDRA_MAX_LOAN = 2000000;

export function mudraCategory(id: MudraCategory): MudraCategoryInfo {
  return MUDRA_CATEGORIES.find((c) => c.id === id) ?? MUDRA_CATEGORIES[0];
}

/** The category a loan amount falls in, or null when it is outside PMMY (0 or above ₹20 lakh). */
export function categoryForAmount(amount: number): MudraCategoryInfo | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return MUDRA_CATEGORIES.find((c) => amount >= c.min && amount <= c.max) ?? null;
}

/** Keeps an amount inside the chosen category's range. Non-finite input returns the minimum. */
export function clampToCategory(amount: number, id: MudraCategory): number {
  const c = mudraCategory(id);
  if (!Number.isFinite(amount)) return c.min;
  return Math.min(Math.max(amount, c.min), c.max);
}

export function isWithinCategory(amount: number, id: MudraCategory): boolean {
  const c = mudraCategory(id);
  return Number.isFinite(amount) && amount >= c.min && amount <= c.max;
}

export interface MudraLoanInput {
  category: MudraCategory;
  amount: number;
  annualRate: number;
  months: number;
}

export interface MudraLoanResult extends LoanResult {
  category: MudraCategoryInfo;
  /** False when the amount was outside the category and had to be clamped. */
  amountInRange: boolean;
}

/**
 * EMI for a Mudra loan. The amount is clamped to the category range, so the
 * result never describes a loan the chosen category cannot have.
 */
export function calculateMudraLoan(input: MudraLoanInput): MudraLoanResult {
  const category = mudraCategory(input.category);
  const amountInRange = isWithinCategory(input.amount, category.id);
  const principal = clampToCategory(input.amount, category.id);
  const loan = calculateLoan({
    principal,
    annualRate: Number.isFinite(input.annualRate) ? Math.max(0, input.annualRate) : 0,
    months: input.months,
  });
  return { ...loan, category, amountInRange };
}
