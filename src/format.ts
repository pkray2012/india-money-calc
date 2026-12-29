/**
 * Indian-locale number and currency formatting.
 * All display formatting goes through these helpers so that the whole site
 * shows the lakh/crore grouping (1,23,456) rather than 123,456.
 */

/** Returns true when a value is a usable, finite number. */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Guards every display path: NaN/Infinity never reach the UI. */
function safe(value: number): number {
  return isFiniteNumber(value) ? value : 0;
}

/** 1234567 -> "12,34,567" */
export function formatIndianNumber(value: number, fractionDigits = 0): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(safe(value));
}

/** 1234567 -> "₹12,34,567"; -500 -> "-₹500". A value that rounds to zero is "₹0", never "-₹0". */
export function formatINR(value: number, fractionDigits = 0): string {
  const n = Math.round(safe(value) * 100) / 100;
  const text = formatIndianNumber(Math.abs(n), fractionDigits);
  return n < 0 && /[1-9]/.test(text) ? `-₹${text}` : `₹${text}`;
}

/** Short form used in slider captions: ₹12.5 L, ₹1.2 Cr. */
export function formatINRCompact(value: number): string {
  const n = safe(value);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_00_00_000) return `${sign}₹${trimZeros(abs / 1_00_00_000)} Cr`;
  if (abs >= 1_00_000) return `${sign}₹${trimZeros(abs / 1_00_000)} L`;
  if (abs >= 1_000) return `${sign}₹${trimZeros(abs / 1_000)} K`;
  return formatINR(n);
}

function trimZeros(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** 8.5 -> "8.5%" */
export function formatPercent(value: number, fractionDigits = 2): string {
  const n = safe(value);
  const rounded = Math.round(n * 10 ** fractionDigits) / 10 ** fractionDigits;
  return `${rounded}%`;
}

/** 30 -> "2 years 6 months" */
export function formatMonths(months: number): string {
  const total = Math.max(0, Math.round(safe(months)));
  const years = Math.floor(total / 12);
  const rest = total % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "year" : "years"}`);
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? "month" : "months"}`);
  return parts.length ? parts.join(" ") : "0 months";
}

/** Month label for amortization rows, starting from the current month. */
export function monthLabel(index: number, start = new Date()): string {
  const d = new Date(start.getFullYear(), start.getMonth() + index, 1);
  return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

/** "a" or "an" before a word or bank name, by sound: "an SBI FD", "an HDFC Bank FD", "a Kotak FD". */
export function aOrAn(word: string): "a" | "an" {
  const first = word.trim().split(/\s+/)[0] ?? "";
  if (/^[A-Z]{2,}$/.test(first)) return /^[AEFHILMNORSX]/.test(first) ? "an" : "a";
  return /^[aeiou]/i.test(first) ? "an" : "a";
}
