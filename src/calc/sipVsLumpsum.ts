/**
 * SIP vs lumpsum: the same money, invested all at once today or spread as a
 * monthly SIP over the same period.
 *
 * Two ways to state "the same money":
 *  - "total": you have a sum today. Lumpsum = that sum; SIP = sum / months.
 *  - "monthly": you know your SIP. SIP = that instalment; lumpsum = SIP x months.
 *
 * Assumptions:
 *  - Both sides compound on the same basis: monthly, at annual return / 12.
 *    The SIP side is calculateSip (start-of-month instalments); the lumpsum
 *    side compounds the same monthly rate, so "12% a year" means the same
 *    thing on both sides. (The standalone lumpsum calculator compounds
 *    annually, so its figure for the same inputs is a little lower.)
 *  - One constant return, every month, for both. With a constant positive
 *    return the lumpsum always ends higher for any whole number of years,
 *    because every rupee is invested for longer. A SIP's real advantage, rupee
 *    cost averaging through ups and downs, needs a volatile path and cannot
 *    appear in a constant-return model.
 *  - Money waiting to go into the SIP earns nothing here. Parking it in a
 *    liquid fund instead is what an STP does.
 *  - No expense ratio, exit load or tax.
 */

import { round2 } from "./emi.js";
import { calculateSip } from "./investment.js";

export type SipVsLumpsumMode = "total" | "monthly";

export interface SipVsLumpsumInput {
  mode: SipVsLumpsumMode;
  /** The total sum (mode "total") or the monthly SIP (mode "monthly"), in rupees. */
  amount: number;
  /** Expected annual return in percent. An assumption, not a promise. */
  expectedReturn: number;
  /** Whole years, 1 to 40. */
  years: number;
}

export interface SipVsLumpsumYearRow {
  year: number;
  /** Cumulative SIP instalments paid by the end of this year. */
  sipInvestedToDate: number;
  sipValue: number;
  lumpsumValue: number;
  /** Lumpsum value minus SIP value. */
  difference: number;
}

export interface SipVsLumpsumResult {
  months: number;
  years: number;
  /** The SIP instalment used. */
  monthlyInstalment: number;
  /** The one-time amount used. */
  lumpsumAmount: number;
  /** Total money put in on each side (equal, to the paisa, up to rounding). */
  totalInvested: number;
  sipValue: number;
  sipGain: number;
  lumpsumValue: number;
  lumpsumGain: number;
  /** Lumpsum value minus SIP value at the end. */
  difference: number;
  /** Which side ends higher. "equal" at a 0% return. */
  higher: "lumpsum" | "sip" | "equal";
  yearly: SipVsLumpsumYearRow[];
}

const MAX_YEARS = 40;
const MAX_AMOUNT = 10_000_000_000;

function clean(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(0, value), max);
}

export function calculateSipVsLumpsum(input: SipVsLumpsumInput): SipVsLumpsumResult {
  const mode: SipVsLumpsumMode = input.mode === "monthly" ? "monthly" : "total";
  const amount = clean(input.amount, MAX_AMOUNT);
  const expectedReturn = clean(input.expectedReturn, 100);
  const years = Math.round(clean(input.years, MAX_YEARS));
  const months = years * 12;

  const monthlyInstalment =
    months === 0 ? 0 : mode === "total" ? amount / months : Math.min(amount, 100_000_000);
  const lumpsumAmount = mode === "total" ? amount : monthlyInstalment * months;

  const sip = calculateSip({ monthlyInvestment: monthlyInstalment, expectedReturn, years });
  // Same monthly rate as the SIP engine, so both sides use one compounding basis.
  const monthlyRate = expectedReturn / 1200;
  const lumpValueAt = (m: number) => round2(lumpsumAmount * Math.pow(1 + monthlyRate, m));
  const lump = { totalValue: lumpValueAt(months), estimatedReturns: round2(lumpValueAt(months) - lumpsumAmount) };

  const yearly: SipVsLumpsumYearRow[] = sip.yearly.map((row) => {
    const lumpsumValue = lumpValueAt(row.year * 12);
    return {
      year: row.year,
      sipInvestedToDate: row.investedToDate,
      sipValue: row.value,
      lumpsumValue,
      difference: round2(lumpsumValue - row.value),
    };
  });

  const difference = round2(lump.totalValue - sip.totalValue);
  // Sub-rupee gaps are rounding, not a result.
  const higher = Math.abs(difference) < 1 ? "equal" : difference > 0 ? "lumpsum" : "sip";

  return {
    months,
    years,
    monthlyInstalment: round2(monthlyInstalment),
    lumpsumAmount: round2(lumpsumAmount),
    totalInvested: round2(lumpsumAmount),
    sipValue: sip.totalValue,
    sipGain: sip.estimatedReturns,
    lumpsumValue: lump.totalValue,
    lumpsumGain: lump.estimatedReturns,
    difference,
    higher,
    yearly,
  };
}
