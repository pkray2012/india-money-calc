/** General-purpose maths used by the utility calculators. */

import { round2 } from "./emi.js";

export interface PercentageResults {
  /** x% of y */
  percentOf: number;
  /** x is what percent of y */
  isWhatPercentOf: number;
  /** percentage change from x to y */
  change: number;
  /** x increased by y% */
  increasedBy: number;
  /** x decreased by y% */
  decreasedBy: number;
}

export function calculatePercentages(x: number, y: number): PercentageResults {
  const a = Number.isFinite(x) ? x : 0;
  const b = Number.isFinite(y) ? y : 0;
  return {
    percentOf: round2((a / 100) * b),
    isWhatPercentOf: b === 0 ? 0 : round2((a / b) * 100),
    change: a === 0 ? 0 : round2(((b - a) / Math.abs(a)) * 100),
    increasedBy: round2(a + (a * b) / 100),
    decreasedBy: round2(a - (a * b) / 100),
  };
}

export interface AverageResult {
  count: number;
  sum: number;
  mean: number;
  median: number;
  mode: number[];
  min: number;
  max: number;
  range: number;
}

/** Parses a free-text list of numbers: commas, spaces or newlines. */
export function parseNumberList(raw: string): number[] {
  return raw
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map(Number)
    .filter((n) => Number.isFinite(n));
}

export function calculateAverage(values: number[]): AverageResult {
  const nums = values.filter((n) => Number.isFinite(n));
  if (nums.length === 0) {
    return { count: 0, sum: 0, mean: 0, median: 0, mode: [], min: 0, max: 0, range: 0 };
  }

  const sorted = [...nums].sort((a, b) => a - b);
  const sum = nums.reduce((acc, n) => acc + n, 0);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  const counts = new Map<number, number>();
  nums.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1));
  const maxCount = Math.max(...counts.values());
  const mode = maxCount > 1 ? [...counts.entries()].filter(([, c]) => c === maxCount).map(([n]) => n).sort((a, b) => a - b) : [];

  return {
    count: nums.length,
    sum: round2(sum),
    mean: round2(sum / nums.length),
    median: round2(median),
    mode,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    range: round2(sorted[sorted.length - 1] - sorted[0]),
  };
}
