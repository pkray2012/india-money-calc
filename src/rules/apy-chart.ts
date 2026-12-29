/**
 * PFRDA Official Atal Pension Yojana (APY) Contribution Chart
 * Source: Pension Fund Regulatory and Development Authority (PFRDA)
 * Official Master Schedule: https://www.pfrda.org.in
 * Verified as of 2026-10-20.
 *
 * All rates and corpus figures are statutory minimums guaranteed by Govt. of India.
 */

export interface ApyContributionEntry {
  age: number;
  yearsOfContribution: number;
  monthlyContributions: {
    1000: number;
    2000: number;
    3000: number;
    4000: number;
    5000: number;
  };
}

export const APY_RETURN_CORPUS: Record<number, number> = {
  1000: 170000,
  2000: 340000,
  3000: 510000,
  4000: 680000,
  5000: 850000,
};

export const APY_CONTRIBUTION_TABLE: ApyContributionEntry[] = [
  { age: 18, yearsOfContribution: 42, monthlyContributions: { 1000: 42, 2000: 84, 3000: 126, 4000: 168, 5000: 210 } },
  { age: 19, yearsOfContribution: 41, monthlyContributions: { 1000: 46, 2000: 92, 3000: 137, 4000: 183, 5000: 228 } },
  { age: 20, yearsOfContribution: 40, monthlyContributions: { 1000: 50, 2000: 100, 3000: 150, 4000: 198, 5000: 248 } },
  { age: 21, yearsOfContribution: 39, monthlyContributions: { 1000: 54, 2000: 108, 3000: 162, 4000: 215, 5000: 269 } },
  { age: 22, yearsOfContribution: 38, monthlyContributions: { 1000: 59, 2000: 117, 3000: 177, 4000: 234, 5000: 292 } },
  { age: 23, yearsOfContribution: 37, monthlyContributions: { 1000: 64, 2000: 127, 3000: 191, 4000: 254, 5000: 318 } },
  { age: 24, yearsOfContribution: 36, monthlyContributions: { 1000: 70, 2000: 139, 3000: 208, 4000: 277, 5000: 346 } },
  { age: 25, yearsOfContribution: 35, monthlyContributions: { 1000: 76, 2000: 151, 3000: 226, 4000: 301, 5000: 376 } },
  { age: 26, yearsOfContribution: 34, monthlyContributions: { 1000: 82, 2000: 164, 3000: 246, 4000: 327, 5000: 409 } },
  { age: 27, yearsOfContribution: 33, monthlyContributions: { 1000: 90, 2000: 178, 3000: 268, 4000: 356, 5000: 446 } },
  { age: 28, yearsOfContribution: 32, monthlyContributions: { 1000: 97, 2000: 194, 3000: 292, 4000: 388, 5000: 485 } },
  { age: 29, yearsOfContribution: 31, monthlyContributions: { 1000: 106, 2000: 212, 3000: 318, 4000: 423, 5000: 529 } },
  { age: 30, yearsOfContribution: 30, monthlyContributions: { 1000: 116, 2000: 231, 3000: 347, 4000: 462, 5000: 577 } },
  { age: 31, yearsOfContribution: 29, monthlyContributions: { 1000: 126, 2000: 252, 3000: 379, 4000: 504, 5000: 630 } },
  { age: 32, yearsOfContribution: 28, monthlyContributions: { 1000: 138, 2000: 276, 3000: 414, 4000: 551, 5000: 689 } },
  { age: 33, yearsOfContribution: 27, monthlyContributions: { 1000: 151, 2000: 302, 3000: 453, 4000: 602, 5000: 752 } },
  { age: 34, yearsOfContribution: 26, monthlyContributions: { 1000: 165, 2000: 330, 3000: 495, 4000: 659, 5000: 824 } },
  { age: 35, yearsOfContribution: 25, monthlyContributions: { 1000: 181, 2000: 362, 3000: 543, 4000: 722, 5000: 902 } },
  { age: 36, yearsOfContribution: 24, monthlyContributions: { 1000: 198, 2000: 396, 3000: 594, 4000: 792, 5000: 990 } },
  { age: 37, yearsOfContribution: 23, monthlyContributions: { 1000: 218, 2000: 436, 3000: 654, 4000: 870, 5000: 1087 } },
  { age: 38, yearsOfContribution: 22, monthlyContributions: { 1000: 240, 2000: 480, 3000: 720, 4000: 957, 5000: 1196 } },
  { age: 39, yearsOfContribution: 21, monthlyContributions: { 1000: 264, 2000: 528, 3000: 792, 4000: 1054, 5000: 1318 } },
  { age: 40, yearsOfContribution: 20, monthlyContributions: { 1000: 291, 2000: 582, 3000: 873, 4000: 1164, 5000: 1454 } },
];
