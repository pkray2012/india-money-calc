import { GOVERNMENT_RATES } from "../rules/government-rates.js";

export interface NscInputs {
  deposit: number;
  annualRate?: number; // default from GOVERNMENT_RATES.nsc.rate
}

export interface NscYearlyAccrual {
  year: number;
  openingBalance: number;
  interestAccrued: number;
  closingBalance: number;
  isDeemedReinvested80C: boolean; // Years 1-4 eligible for 80C deduction; Year 5 is taxable
}

export interface NscResult {
  deposit: number;
  annualRate: number;
  tenureYears: number;
  maturityValue: number;
  totalInterest: number;
  effectiveAnnualYield: number; // CAGR percentage
  reinvestedInterest80C: number; // Years 1 to 4
  finalYearTaxableInterest: number; // Year 5
  yearlySchedule: NscYearlyAccrual[];
}

export function calculateNsc(inputs: NscInputs): NscResult {
  const deposit = Math.max(1000, inputs.deposit);
  const rate = inputs.annualRate ?? GOVERNMENT_RATES.nsc.rate;
  const rateDecimal = rate / 100;
  const tenureYears = 5;

  let balance = deposit;
  let cumReinvested = 0;
  let finalYearInterest = 0;
  const yearlySchedule: NscYearlyAccrual[] = [];

  for (let yr = 1; yr <= tenureYears; yr++) {
    const opening = balance;
    const interest = Math.round(opening * rateDecimal);
    balance = opening + interest;

    const isReinvested = yr < tenureYears;
    if (isReinvested) {
      cumReinvested += interest;
    } else {
      finalYearInterest = interest;
    }

    yearlySchedule.push({
      year: yr,
      openingBalance: opening,
      interestAccrued: interest,
      closingBalance: balance,
      isDeemedReinvested80C: isReinvested,
    });
  }

  const maturityValue = balance;
  const totalInterest = maturityValue - deposit;
  const effectiveYield = Number((((maturityValue / deposit) ** (1 / tenureYears) - 1) * 100).toFixed(2));

  return {
    deposit,
    annualRate: rate,
    tenureYears,
    maturityValue,
    totalInterest,
    effectiveAnnualYield: effectiveYield,
    reinvestedInterest80C: cumReinvested,
    finalYearTaxableInterest: finalYearInterest,
    yearlySchedule,
  };
}
