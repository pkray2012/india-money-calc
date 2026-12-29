import { EPF_RULES } from "../rules/tax-rules.js";

export interface EpfInputs {
  currentMonthlyBasicSalary: number; // Basic + DA
  currentAge?: number; // e.g. 25
  retirementAge?: number; // default 58 (standard EPFO superannuation age)
  tenureYears?: number; // alternative to specifying age
  annualSalaryIncrementPercent?: number; // e.g. 5% or 8%
  currentEpfBalance?: number; // existing accumulated corpus (default 0)
  annualInterestRate?: number; // default 8.25%
}

export interface EpfYearlyRow {
  year: number;
  age: number;
  monthlyBasicSalary: number;
  employeeAnnualContribution: number;
  employerAnnualEpfContribution: number;
  totalAnnualContribution: number;
  interestEarnedYear: number;
  closingBalance: number;
}

export interface EpfResult {
  totalMaturityCorpus: number;
  totalEmployeeContribution: number;
  totalEmployerContribution: number;
  totalInterestEarned: number;
  tenureYears: number;
  retirementAge: number;
  currentAge: number;
  interestRate: number;
  initialBalance: number;
  schedule: EpfYearlyRow[];
}

export function calculateEpf(inputs: EpfInputs): EpfResult {
  const initialSalary = Math.max(1000, inputs.currentMonthlyBasicSalary);
  const currentAge = Math.max(18, Math.min(65, inputs.currentAge ?? 25));
  const retirementAge = Math.max(currentAge + 1, Math.min(70, inputs.retirementAge ?? 58));
  const tenure = inputs.tenureYears ?? Math.max(1, retirementAge - currentAge);
  const incrementPct = Math.max(0, Math.min(30, inputs.annualSalaryIncrementPercent ?? 5));
  const initialBalance = Math.max(0, inputs.currentEpfBalance ?? 0);
  const interestRate = inputs.annualInterestRate ?? EPF_RULES.interestRate;
  const monthlyRate = interestRate / 100 / 12;

  let currentSalary = initialSalary;
  let runningBalance = initialBalance;
  let cumEmployee = 0;
  let cumEmployer = 0;
  let cumInterest = 0;

  const schedule: EpfYearlyRow[] = [];

  for (let yr = 1; yr <= tenure; yr++) {
    const age = currentAge + yr;

    // Monthly contributions:
    // Employee: 12% of basic
    const employeeMonthly = Math.round(currentSalary * EPF_RULES.employeeRate);

    // Employer: 12% total.
    // Statutory EPS rule: 8.33% capped at ₹1,250/mo. The remaining goes to EPF.
    const epsMonthly = Math.min(
      EPF_RULES.maxMonthlyEpsContribution,
      Math.round(currentSalary * EPF_RULES.employerEpsRate),
    );
    const employerTotalMonthly = Math.round(currentSalary * EPF_RULES.employerTotalRate);
    const employerEpfMonthly = Math.max(0, employerTotalMonthly - epsMonthly);

    const monthlyTotalDeposit = employeeMonthly + employerEpfMonthly;

    let yearInterest = 0;
    const yearOpeningBalance = runningBalance;
    let monthRunning = yearOpeningBalance;

    // Monthly running balance: a wage month's contribution reaches the
    // account the following month, so it earns interest from then on. April's
    // contribution earns 11 months in its first year; March's earns none.
    for (let m = 1; m <= 12; m++) {
      yearInterest += monthRunning * monthlyRate;
      monthRunning += monthlyTotalDeposit;
    }

    yearInterest = Math.round(yearInterest);
    const yearEmployeeTotal = employeeMonthly * 12;
    const yearEmployerTotal = employerEpfMonthly * 12;
    const yearTotalDeposit = yearEmployeeTotal + yearEmployerTotal;

    runningBalance = yearOpeningBalance + yearTotalDeposit + yearInterest;
    cumEmployee += yearEmployeeTotal;
    cumEmployer += yearEmployerTotal;
    cumInterest += yearInterest;

    schedule.push({
      year: yr,
      age,
      monthlyBasicSalary: currentSalary,
      employeeAnnualContribution: yearEmployeeTotal,
      employerAnnualEpfContribution: yearEmployerTotal,
      totalAnnualContribution: yearTotalDeposit,
      interestEarnedYear: yearInterest,
      closingBalance: runningBalance,
    });

    // Salary increment for next year
    currentSalary = Math.round(currentSalary * (1 + incrementPct / 100));
  }

  return {
    totalMaturityCorpus: runningBalance,
    totalEmployeeContribution: cumEmployee,
    totalEmployerContribution: cumEmployer,
    totalInterestEarned: cumInterest,
    tenureYears: tenure,
    retirementAge,
    currentAge,
    interestRate,
    initialBalance,
    schedule,
  };
}

/**
 * EPF corpus for a flat monthly deposit, the way EPFO credits it: interest is
 * worked out monthly on the running balance but added once a year, so it
 * compounds annually. Each contribution counts from the month after its wage
 * month. Same convention as calculateEpf.
 */
export function epfCorpusYearlyCredit(monthlyDeposit: number, years: number, annualRatePercent: number): number {
  const monthlyRate = annualRatePercent / 100 / 12;
  let balance = 0;
  for (let yr = 1; yr <= years; yr++) {
    let running = balance;
    let interest = 0;
    for (let m = 1; m <= 12; m++) {
      interest += running * monthlyRate;
      running += monthlyDeposit;
    }
    balance = balance + monthlyDeposit * 12 + Math.round(interest);
  }
  return balance;
}
