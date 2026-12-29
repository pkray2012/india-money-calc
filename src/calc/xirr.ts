/**
 * XIRR: the annualised return of a series of dated cash flows, the measure
 * mutual fund statements in India use for SIP returns.
 *
 * XIRR is the rate r that makes the net present value of every flow zero:
 *
 *   sum( C_k / (1 + r)^((d_k - d_0) / 365) ) = 0
 *
 * where money invested is negative, money received (or the current value) is
 * positive, d_0 is the earliest date and day counts are actual/365, the
 * spreadsheet XIRR convention.
 *
 * Solved with Newton-Raphson from a 10% guess; if that fails to converge or
 * leaves the valid range, a bracketing bisection takes over. When the flows
 * have no root (all one sign, a single date) or the bracket finds no sign
 * change, the result is ok: false with a reason, never NaN or Infinity.
 *
 * Dates are ISO "YYYY-MM-DD" strings handled in UTC, so the answer does not
 * depend on the reader's time zone.
 */

import { round2 } from "./emi.js";

export interface CashFlow {
  /** ISO date, "YYYY-MM-DD". */
  date: string;
  /** Negative for money invested, positive for money received or current value. */
  amount: number;
}

export interface XirrResult {
  ok: boolean;
  /** Why no rate could be found, when ok is false. */
  reason?: string;
  /** Annualised return in percent (unrounded). 0 when ok is false. */
  xirr: number;
  /** Sum of money invested (the negative flows), as a positive number. */
  totalInvested: number;
  /** Sum of money received plus current value (the positive flows). */
  totalReceived: number;
  /** totalReceived minus totalInvested. */
  gain: number;
  /** Gain as a percent of total invested, ignoring time. */
  absoluteReturn: number;
  /** Days from the first flow to the last. */
  days: number;
  /** Flows actually used, sorted by date. */
  flows: CashFlow[];
}

const DAY_MS = 86_400_000;
export const XIRR_MAX_FLOWS = 1200;

/** Parses "YYYY-MM-DD" to a UTC day number, or null when it is not a real date. */
export function parseIsoDay(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    return null;
  }
  return Math.round(t / DAY_MS);
}

function dayToIso(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Adds whole months to an ISO date, clamping to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonthsIso(date: string, months: number): string {
  const day = parseIsoDay(date);
  if (day === null) return date;
  const d = new Date(day * DAY_MS);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const t = Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay));
  return dayToIso(Math.round(t / DAY_MS));
}

/** Net present value at annual rate r of flows given as [years from start, amount]. */
export function xnpv(rate: number, flows: { t: number; amount: number }[]): number {
  let sum = 0;
  for (const f of flows) sum += f.amount / Math.pow(1 + rate, f.t);
  return sum;
}

function dxnpv(rate: number, flows: { t: number; amount: number }[]): number {
  let sum = 0;
  for (const f of flows) sum += (-f.t * f.amount) / Math.pow(1 + rate, f.t + 1);
  return sum;
}

const LOW = -0.999999;
const HIGH_LIMIT = 1e6; // 100,000,000% a year: anything above is not a meaningful answer

function solve(flows: { t: number; amount: number }[]): number | null {
  const scale = flows.reduce((s, f) => s + Math.abs(f.amount), 0) || 1;
  const tol = 1e-9 * scale;

  // Newton-Raphson.
  let r = 0.1;
  for (let i = 0; i < 100; i++) {
    const f = xnpv(r, flows);
    if (!Number.isFinite(f)) break;
    if (Math.abs(f) < tol) return r;
    const d = dxnpv(r, flows);
    if (!Number.isFinite(d) || d === 0) break;
    const next = r - f / d;
    if (!Number.isFinite(next) || next <= LOW || next > HIGH_LIMIT) break;
    if (Math.abs(next - r) < 1e-12) return next;
    r = next;
  }

  // Bisection: find a bracket with a sign change, then halve it.
  let lo = LOW;
  let hi = 1;
  let flo = xnpv(lo, flows);
  let fhi = xnpv(hi, flows);
  while (Number.isFinite(flo) && Number.isFinite(fhi) && flo * fhi > 0 && hi < HIGH_LIMIT) {
    hi *= 2;
    fhi = xnpv(hi, flows);
  }
  if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) {
    // The low end can overflow to Infinity; walk it up until it is finite.
    lo = -0.99;
    flo = xnpv(lo, flows);
    if (!Number.isFinite(flo) || !Number.isFinite(fhi) || flo * fhi > 0) return null;
  }
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fm = xnpv(mid, flows);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) < tol || hi - lo < 1e-12) return mid;
    if (fm * flo < 0) {
      hi = mid;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

export function calculateXirr(input: CashFlow[]): XirrResult {
  const parsed = (Array.isArray(input) ? input : [])
    .slice(0, XIRR_MAX_FLOWS)
    .map((f) => ({ day: parseIsoDay(f.date), amount: Number.isFinite(f.amount) ? f.amount : 0, date: f.date }))
    .filter((f): f is { day: number; amount: number; date: string } => f.day !== null && f.amount !== 0)
    .sort((a, b) => a.day - b.day);

  const totalInvested = parsed.reduce((s, f) => s + (f.amount < 0 ? -f.amount : 0), 0);
  const totalReceived = parsed.reduce((s, f) => s + (f.amount > 0 ? f.amount : 0), 0);
  const gain = totalReceived - totalInvested;
  const base = {
    totalInvested: round2(totalInvested),
    totalReceived: round2(totalReceived),
    gain: round2(gain),
    absoluteReturn: totalInvested > 0 ? (gain / totalInvested) * 100 : 0,
    days: parsed.length ? parsed[parsed.length - 1].day - parsed[0].day : 0,
    flows: parsed.map((f) => ({ date: f.date, amount: f.amount })),
  };

  if (parsed.length < 2) {
    return { ...base, ok: false, xirr: 0, reason: "Add at least two dated amounts: one invested and one received or current value." };
  }
  if (totalInvested === 0) {
    return { ...base, ok: false, xirr: 0, reason: "Add at least one amount you invested." };
  }
  if (totalReceived === 0) {
    return { ...base, ok: false, xirr: 0, reason: "Add the current value or an amount you received." };
  }
  if (base.days === 0) {
    return { ...base, ok: false, xirr: 0, reason: "The dates must span at least one day for an annual rate to exist." };
  }

  const d0 = parsed[0].day;
  const flows = parsed.map((f) => ({ t: (f.day - d0) / 365, amount: f.amount }));
  const rate = solve(flows);
  if (rate === null || !Number.isFinite(rate)) {
    return {
      ...base,
      ok: false,
      xirr: 0,
      reason: "These cash flows have no single annual rate that balances them. Check the signs and dates.",
    };
  }
  return { ...base, ok: true, xirr: rate * 100 };
}

export interface MonthlySipFlowsInput {
  /** Instalment in rupees. */
  amount: number;
  /** Date of the first instalment, "YYYY-MM-DD". */
  startDate: string;
  /** Number of monthly instalments. */
  months: number;
  /** Value of the holding on the valuation date. */
  currentValue: number;
  /** Valuation date. Defaults to one month after the last instalment. */
  valuationDate?: string;
}

/** Builds the cash-flow list for a plain monthly SIP plus its current value. */
export function monthlySipFlows(input: MonthlySipFlowsInput): CashFlow[] {
  const months = Math.min(Math.max(0, Math.round(Number.isFinite(input.months) ? input.months : 0)), XIRR_MAX_FLOWS - 1);
  const amount = Number.isFinite(input.amount) ? Math.max(0, input.amount) : 0;
  const currentValue = Number.isFinite(input.currentValue) ? Math.max(0, input.currentValue) : 0;
  if (parseIsoDay(input.startDate) === null || months === 0) return [];
  const flows: CashFlow[] = [];
  for (let k = 0; k < months; k++) {
    flows.push({ date: addMonthsIso(input.startDate, k), amount: -amount });
  }
  const valuationDate =
    input.valuationDate && parseIsoDay(input.valuationDate) !== null
      ? input.valuationDate
      : addMonthsIso(input.startDate, months);
  flows.push({ date: valuationDate, amount: currentValue });
  return flows;
}
