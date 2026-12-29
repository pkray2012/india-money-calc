/**
 * Loan against property (LAP) helper: the loan a property could support at a
 * given loan-to-value (LTV) ratio.
 *
 * Assumptions:
 * - LTV is applied to the lender's assessed market value, which can be lower
 *   than the price you expect. Lenders commonly lend around 50-70% of that
 *   value, depending on the lender, the property and the borrower; this is a
 *   typical range, not a rule.
 * - The lender may still sanction less, based on income and repayment capacity.
 */
import { round2 } from "./emi.js";

export interface LapLtvInput {
  propertyValue: number;
  /** Loan-to-value ratio in percent, e.g. 60. */
  ltvPercent: number;
}

export interface LapLtvResult {
  propertyValue: number;
  ltvPercent: number;
  /** Largest loan the LTV allows. */
  maxLoan: number;
  /** The share of the value the lender does not finance. */
  margin: number;
}

export function estimateLapLoan(input: LapLtvInput): LapLtvResult {
  const propertyValue =
    Number.isFinite(input.propertyValue) && input.propertyValue > 0 ? input.propertyValue : 0;
  const ltv = Number.isFinite(input.ltvPercent) ? Math.min(Math.max(input.ltvPercent, 0), 100) : 0;
  const maxLoan = round2((propertyValue * ltv) / 100);
  return {
    propertyValue: round2(propertyValue),
    ltvPercent: ltv,
    maxLoan,
    margin: round2(propertyValue - maxLoan),
  };
}
