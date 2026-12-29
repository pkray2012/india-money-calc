import { GOVERNMENT_RATES } from "../rules/government-rates.js";

export interface KvpInputs {
  deposit: number;
  annualRate?: number; // default from GOVERNMENT_RATES.kvp.rate
}

export interface KvpPrematureRow {
  periodLabel: string;
  monthsCompleted: number;
  redemptionValuePerThousand: number;
  totalRedemptionValue: number;
  interestEarned: number;
}

export interface KvpResult {
  deposit: number;
  annualRate: number;
  doublingMonths: number;
  doublingYearsDescription: string;
  maturityValue: number;
  totalInterest: number;
  lockInMonths: number;
  prematureSchedule: KvpPrematureRow[];
}

/**
 * Official Gazette statutory redemption table per ₹1,000 deposit for KVP (at 7.5% p.a., 115 months maturity).
 */
const STATUTORY_REDEMPTION_TABLE = [
  { periodLabel: "2 years 6 months to < 3 years", months: 30, perThousand: 1154 },
  { periodLabel: "3 years to < 3 years 6 months", months: 36, perThousand: 1200 },
  { periodLabel: "3 years 6 months to < 4 years", months: 42, perThousand: 1247 },
  { periodLabel: "4 years to < 4 years 6 months", months: 48, perThousand: 1296 },
  { periodLabel: "4 years 6 months to < 5 years", months: 54, perThousand: 1347 },
  { periodLabel: "5 years to < 5 years 6 months", months: 60, perThousand: 1400 },
  { periodLabel: "5 years 6 months to < 6 years", months: 66, perThousand: 1455 },
  { periodLabel: "6 years to < 6 years 6 months", months: 72, perThousand: 1512 },
  { periodLabel: "6 years 6 months to < 7 years", months: 78, perThousand: 1572 },
  { periodLabel: "7 years to < 7 years 6 months", months: 84, perThousand: 1634 },
  { periodLabel: "7 years 6 months to < 8 years", months: 90, perThousand: 1698 },
  { periodLabel: "8 years to < 8 years 6 months", months: 96, perThousand: 1765 },
  { periodLabel: "8 years 6 months to < 9 years", months: 102, perThousand: 1835 },
  { periodLabel: "9 years to < 9 years 7 months", months: 108, perThousand: 1908 },
  { periodLabel: "Maturity (115 months / 9 yrs 7 mos)", months: 115, perThousand: 2000 },
];

export function calculateKvp(inputs: KvpInputs): KvpResult {
  const deposit = Math.max(1000, inputs.deposit);
  const official = GOVERNMENT_RATES.kvp.rate;
  const rate = inputs.annualRate ?? official;
  // At the notified rate the deposit doubles in 115 months (annual compounding).
  // At any other rate, work the doubling period out the same way.
  const atOfficialRate = Math.abs(rate - official) < 1e-9;
  const doublingMonths = atOfficialRate || rate <= 0 ? 115 : Math.round((12 * Math.log(2)) / Math.log(1 + rate / 100));
  const lockInMonths = 30;

  const maturityValue = deposit * 2;
  const totalInterest = deposit;

  const multiplier = deposit / 1000;
  // The statutory encashment table is for the notified rate only.
  const prematureSchedule: KvpPrematureRow[] = (atOfficialRate ? STATUTORY_REDEMPTION_TABLE : []).map((item) => {
    const totalRedemption = Math.round(item.perThousand * multiplier);
    return {
      periodLabel: item.periodLabel,
      monthsCompleted: item.months,
      redemptionValuePerThousand: item.perThousand,
      totalRedemptionValue: totalRedemption,
      interestEarned: totalRedemption - deposit,
    };
  });

  return {
    deposit,
    annualRate: rate,
    doublingMonths,
    doublingYearsDescription: `${Math.floor(doublingMonths / 12)} Years ${doublingMonths % 12} Months (${doublingMonths} Months)`,
    maturityValue,
    totalInterest,
    lockInMonths,
    prematureSchedule,
  };
}
