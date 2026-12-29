/**
 * Calculation engines for several smaller calculators:
 * - Central Government Dearness Allowance (DA)
 * - EPS-95 Employees' Pension Scheme
 * - 8th Pay Commission Pay and Pension Projections
 * - Section 10(10AA) Leave Encashment Exemption
 * - Atal Pension Yojana (APY)
 * - Post Office Recurring Deposit (PO RD)
 * - Post Office Time Deposit (PO TD / FD)
 * - Goods and Services Tax (GST)
 * - Gold Jewellery and Bullion Pricing
 * - Indian CPI & Future Inflation Projection
 *
 * All rates and formulas adhere to official notifications from RBI, CBDT,
 * EPFO, PFRDA, Department of Posts, and Ministry of Finance.
 */

import { CENTRAL_RATES } from "../rules/rates.js";
import { APY_CONTRIBUTION_TABLE, APY_RETURN_CORPUS } from "../rules/apy-chart.js";
import { MOSPI_CPI_SERIES, CBDT_CII_SERIES } from "../rules/cpi-india.js";

export function round2(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

// ---------------------------------------------------------------------------
// 1. DA (Dearness Allowance) Calculator
// ---------------------------------------------------------------------------
export interface DaInputs {
  basicPay: number;
  currentDaPct?: number;
  revisedDaPct?: number;
  arrearsMonths?: number;
}

export interface DaResult {
  basicPay: number;
  currentDaPct: number;
  revisedDaPct: number;
  currentMonthlyDa: number;
  revisedMonthlyDa: number;
  currentMonthlyGross: number;
  revisedMonthlyGross: number;
  monthlyIncrease: number;
  arrearsMonths: number;
  totalArrears: number;
}

export function calculateDa(inputs: DaInputs): DaResult {
  const basic = Math.max(0, inputs.basicPay || 0);
  const curPct = inputs.currentDaPct ?? CENTRAL_RATES.daRateCurrent.value;
  const revPct = inputs.revisedDaPct ?? curPct + 3;
  const months = Math.max(0, inputs.arrearsMonths ?? 3);

  const curDa = round2((basic * curPct) / 100);
  const revDa = round2((basic * revPct) / 100);
  const monthlyInc = round2(revDa - curDa);
  const totalArrears = round2(monthlyInc * months);

  return {
    basicPay: basic,
    currentDaPct: curPct,
    revisedDaPct: revPct,
    currentMonthlyDa: curDa,
    revisedMonthlyDa: revDa,
    currentMonthlyGross: round2(basic + curDa),
    revisedMonthlyGross: round2(basic + revDa),
    monthlyIncrease: monthlyInc,
    arrearsMonths: months,
    totalArrears,
  };
}

// ---------------------------------------------------------------------------
// 2. EPS-95 Pension Calculator
// ---------------------------------------------------------------------------
export interface EpsInputs {
  pensionableSalary: number; // monthly average of last 60 months (capped at statutory ₹15k or actual if higher option)
  pensionableServiceYears: number; // total years of contributory service
  retirementAge?: number; // 58 normal superannuation, 50-57 early pension
  isHigherPension?: boolean; // whether opted for higher EPS pension on actual salary
}

export interface EpsResult {
  pensionableSalary: number;
  statutoryWageCeiling: number;
  effectiveSalary: number;
  inputServiceYears: number;
  bonusYears: number;
  effectiveServiceYears: number;
  retirementAge: number;
  earlyPensionReductionPct: number;
  standardMonthlyPension: number;
  finalMonthlyPension: number;
  isMinimumPensionApplied: boolean;
  statutoryMinPension: number;
}

export function calculateEpsPension(inputs: EpsInputs): EpsResult {
  const salary = Math.max(0, inputs.pensionableSalary || 0);
  const rawYears = Math.max(0, inputs.pensionableServiceYears || 0);
  const age = inputs.retirementAge ?? 58;
  const isHigher = Boolean(inputs.isHigherPension);

  const ceiling = CENTRAL_RATES.epsWageCeiling.value;
  const minPension = CENTRAL_RATES.epsMinMonthlyPension.value;

  const effectiveSalary = isHigher ? salary : Math.min(salary, ceiling);

  // If contributory service >= 20 years, 2 bonus years added (subject to max 35 years)
  let bonusYears = 0;
  if (rawYears >= 20) {
    bonusYears = 2;
  }
  const effectiveYears = Math.min(35, rawYears + bonusYears);

  // Standard EPS formula: (Pensionable Salary * Pensionable Service) / 70
  const standardPension = round2((effectiveSalary * effectiveYears) / 70);

  // Early pension penalty: If retiring between 50 and 57 years, reduced by 4% per year early
  let reductionPct = 0;
  if (age < 58 && age >= 50) {
    reductionPct = (58 - age) * 4;
  }
  const reducedPension = round2(standardPension * (1 - reductionPct / 100));

  // Statutory minimum floor ₹1,000 / month
  const finalPension = Math.max(minPension, reducedPension);
  const isMinApplied = reducedPension < minPension && effectiveYears >= 10;

  return {
    pensionableSalary: salary,
    statutoryWageCeiling: ceiling,
    effectiveSalary,
    inputServiceYears: rawYears,
    bonusYears,
    effectiveServiceYears: effectiveYears,
    retirementAge: age,
    earlyPensionReductionPct: reductionPct,
    standardMonthlyPension: standardPension,
    finalMonthlyPension: finalPension,
    isMinimumPensionApplied: isMinApplied,
    statutoryMinPension: minPension,
  };
}

// ---------------------------------------------------------------------------
// 3. 8th Pay Commission Calculator
// ---------------------------------------------------------------------------
export interface EighthCpcInputs {
  basicPay7th: number; // 7th CPC basic pay (or basic pension)
  fitmentFactor?: number; // preset: 1.92, 2.28, 2.57, 2.86
  isPensioner?: boolean;
}

export interface EighthCpcResult {
  basicPay7th: number;
  fitmentFactor: number;
  currentDaPct: number;
  currentDaAmount: number;
  currentTotalPay: number;
  revisedBasic8th: number;
  revisedDaAmount8th: number;
  revisedTotalPay8th: number;
  monthlyIncrease: number;
  annualIncrease: number;
  isPensioner: boolean;
  statusNote: string;
}

export function calculateEighthCpc(inputs: EighthCpcInputs): EighthCpcResult {
  const basic7 = Math.max(0, inputs.basicPay7th || 0);
  const factor = inputs.fitmentFactor ?? CENTRAL_RATES.eighthCpcScenarios.defaultFactor;
  const isPensioner = Boolean(inputs.isPensioner);
  const curDaPct = CENTRAL_RATES.daRateCurrent.value;

  const curDaAmt = round2((basic7 * curDaPct) / 100);
  const curTotal = round2(basic7 + curDaAmt);

  // 8th CPC basic = 7th basic * fitment factor, rounded to nearest 100 (central pay matrix rule)
  const rawBasic8 = basic7 * factor;
  const revisedBasic8 = Math.round(rawBasic8 / 100) * 100;

  // Upon implementation of a new pay commission, DA resets to 0% initially
  const revisedDa8 = 0;
  const revisedTotal8 = revisedBasic8 + revisedDa8;
  const monthlyInc = round2(revisedTotal8 - curTotal);
  const annualInc = round2(monthlyInc * 12);

  return {
    basicPay7th: basic7,
    fitmentFactor: factor,
    currentDaPct: curDaPct,
    currentDaAmount: curDaAmt,
    currentTotalPay: curTotal,
    revisedBasic8th: revisedBasic8,
    revisedDaAmount8th: revisedDa8,
    revisedTotalPay8th: revisedTotal8,
    monthlyIncrease: monthlyInc,
    annualIncrease: annualInc,
    isPensioner,
    statusNote: "Estimated calculation based on proposed fitment factors. 8th CPC is not yet officially notified.",
  };
}

// ---------------------------------------------------------------------------
// 4. Leave Encashment Calculator (Section 10(10AA))
// ---------------------------------------------------------------------------
export interface LeaveEncashmentInputs {
  monthlyBasicPlusDa: number;
  completedYearsOfService: number;
  earnedLeaveDaysBalance: number;
  employmentType: "central_govt" | "state_govt" | "private_psu";
  daysInMonthDivisor?: 30 | 26; // 30 is standard tax calculation basis, 26 is working day basis
}

export interface LeaveEncashmentResult {
  monthlyBasicPlusDa: number;
  completedYearsOfService: number;
  earnedLeaveDaysBalance: number;
  employmentType: "central_govt" | "state_govt" | "private_psu";
  perDaySalary: number;
  grossLeaveEncashment: number;
  taxExemptAmount: number;
  taxableAmount: number;
  statutoryLimit: number;
  tenMonthsSalaryLimit: number;
  earnedLeaveEquivalentLimit: number;
  isFullyExempt: boolean;
}

export function calculateLeaveEncashment(inputs: LeaveEncashmentInputs): LeaveEncashmentResult {
  const salary = Math.max(0, inputs.monthlyBasicPlusDa || 0);
  const years = Math.max(0, inputs.completedYearsOfService || 0);
  const days = Math.max(0, inputs.earnedLeaveDaysBalance || 0);
  const divisor = inputs.daysInMonthDivisor ?? 30;
  const empType = inputs.employmentType;

  const perDaySalary = round2(salary / divisor);
  const grossEncashment = round2((days * salary) / divisor);
  const statutoryLimit = CENTRAL_RATES.leaveEncashmentExemptionCap.value;

  if (empType === "central_govt" || empType === "state_govt") {
    return {
      monthlyBasicPlusDa: salary,
      completedYearsOfService: years,
      earnedLeaveDaysBalance: days,
      employmentType: empType,
      perDaySalary,
      grossLeaveEncashment: grossEncashment,
      taxExemptAmount: grossEncashment,
      taxableAmount: 0,
      statutoryLimit,
      tenMonthsSalaryLimit: round2(10 * salary),
      earnedLeaveEquivalentLimit: grossEncashment,
      isFullyExempt: true,
    };
  }

  // Non-Govt / Private / PSU: Section 10(10AA)(ii)
  // Exempt is least of:
  // 1. Gross encashment received
  // 2. Statutory limit (₹25,00,000)
  // 3. 10 months average salary
  // 4. Cash equivalent of leave based on max 30 days per completed year
  const limit1 = grossEncashment;
  const limit2 = statutoryLimit;
  const limit3 = round2(10 * salary);
  const maxAllowableLeaveDays = Math.min(days, years * 30, 300);
  const limit4 = round2(maxAllowableLeaveDays * perDaySalary);

  const exempt = Math.min(limit1, limit2, limit3, limit4);
  const taxable = round2(Math.max(0, grossEncashment - exempt));

  return {
    monthlyBasicPlusDa: salary,
    completedYearsOfService: years,
    earnedLeaveDaysBalance: days,
    employmentType: empType,
    perDaySalary,
    grossLeaveEncashment: grossEncashment,
    taxExemptAmount: exempt,
    taxableAmount: taxable,
    statutoryLimit,
    tenMonthsSalaryLimit: limit3,
    earnedLeaveEquivalentLimit: limit4,
    isFullyExempt: taxable === 0,
  };
}

// ---------------------------------------------------------------------------
// 5. Atal Pension Yojana (APY) Calculator
// ---------------------------------------------------------------------------
export interface ApyInputs {
  entryAge: number; // 18 to 40
  targetMonthlyPension: 1000 | 2000 | 3000 | 4000 | 5000;
}

export interface ApyResult {
  entryAge: number;
  targetMonthlyPension: number;
  yearsOfContribution: number;
  monthlyContribution: number;
  annualContribution: number;
  totalInvestmentOverTenure: number;
  nomineeReturnCorpus: number;
  annualPensionPayout: number;
}

export function calculateApy(inputs: ApyInputs): ApyResult {
  const age = Math.min(40, Math.max(18, Math.round(inputs.entryAge || 18)));
  const pension = inputs.targetMonthlyPension || 5000;

  const entry = APY_CONTRIBUTION_TABLE.find((row) => row.age === age) ?? APY_CONTRIBUTION_TABLE[0];
  const monthlyContrib = entry.monthlyContributions[pension] ?? 210;
  const years = 60 - age;
  const totalMonths = years * 12;
  const totalInvestment = round2(monthlyContrib * totalMonths);
  const corpus = APY_RETURN_CORPUS[pension] ?? 850000;

  return {
    entryAge: age,
    targetMonthlyPension: pension,
    yearsOfContribution: years,
    monthlyContribution: monthlyContrib,
    annualContribution: round2(monthlyContrib * 12),
    totalInvestmentOverTenure: totalInvestment,
    nomineeReturnCorpus: corpus,
    annualPensionPayout: pension * 12,
  };
}

// ---------------------------------------------------------------------------
// 6. Post Office 5-Year Recurring Deposit (RD) Calculator
// ---------------------------------------------------------------------------
export interface PostOfficeRdInputs {
  monthlyDeposit: number;
  annualInterestRate?: number; // default 6.70%
  tenureYears?: number; // default 5 years (statutory period)
}

export interface PostOfficeRdResult {
  monthlyDeposit: number;
  annualInterestRate: number;
  tenureYears: number;
  totalDeposited: number;
  totalInterestEarned: number;
  maturityAmount: number;
}

export function calculatePostOfficeRd(inputs: PostOfficeRdInputs): PostOfficeRdResult {
  const deposit = Math.max(0, inputs.monthlyDeposit || 0);
  const rate = inputs.annualInterestRate ?? CENTRAL_RATES.postOfficeRdRate.value;
  const years = inputs.tenureYears ?? 5;
  const totalMonths = years * 12;

  const totalDeposited = round2(deposit * totalMonths);

  if (deposit === 0 || rate === 0) {
    return {
      monthlyDeposit: deposit,
      annualInterestRate: rate,
      tenureYears: years,
      totalDeposited,
      totalInterestEarned: 0,
      maturityAmount: totalDeposited,
    };
  }

  // Quarterly compounding: i = rate / 400
  const i = rate / 400;
  let maturity = 0;

  // Each monthly installment earns interest for the remaining period compounded quarterly
  for (let m = 1; m <= totalMonths; m++) {
    const monthsRemaining = totalMonths - m + 1;
    const quarters = monthsRemaining / 3;
    maturity += deposit * Math.pow(1 + i, quarters);
  }

  const roundedMaturity = round2(maturity);
  const totalInterest = round2(roundedMaturity - totalDeposited);

  return {
    monthlyDeposit: deposit,
    annualInterestRate: rate,
    tenureYears: years,
    totalDeposited,
    totalInterestEarned: totalInterest,
    maturityAmount: roundedMaturity,
  };
}

// ---------------------------------------------------------------------------
// 7. Post Office Time Deposit (FD) Calculator
// ---------------------------------------------------------------------------
export interface PostOfficeFdInputs {
  depositAmount: number;
  tenureYears: 1 | 2 | 3 | 5;
}

export interface PostOfficeFdResult {
  depositAmount: number;
  tenureYears: number;
  annualInterestRate: number;
  /** Interest paid out each year (calculated quarterly). */
  annualInterest: number;
  totalInterestEarned: number;
  /** Deposit plus every year's interest, which is paid out, not reinvested. */
  maturityAmount: number;
  is80cEligible: boolean;
}

export function calculatePostOfficeFd(inputs: PostOfficeFdInputs): PostOfficeFdResult {
  const deposit = Math.max(0, inputs.depositAmount || 0);
  const years = inputs.tenureYears || 5;

  const rateTable = CENTRAL_RATES.postOfficeTimeDepositRates;
  let rate = rateTable.fiveYear;
  if (years === 1) rate = rateTable.oneYear;
  else if (years === 2) rate = rateTable.twoYear;
  else if (years === 3) rate = rateTable.threeYear;

  // Interest is calculated quarterly but paid out once a year, so it does
  // not compound across years: each year pays P * ((1 + r/400)^4 - 1).
  const annualInterest = round2(deposit * (Math.pow(1 + rate / 400, 4) - 1));
  const totalInterest = round2(annualInterest * years);
  const roundedMaturity = round2(deposit + totalInterest);

  return {
    depositAmount: deposit,
    tenureYears: years,
    annualInterestRate: rate,
    annualInterest,
    totalInterestEarned: totalInterest,
    maturityAmount: roundedMaturity,
    is80cEligible: years === 5,
  };
}

// ---------------------------------------------------------------------------
// 8. GST Calculator
// ---------------------------------------------------------------------------
export interface GstInputs {
  amount: number;
  gstRatePct: number; // 0, 3, 5, 12, 18, 28, or custom
  mode: "exclusive" | "inclusive"; // exclusive = Add GST, inclusive = Remove GST
  supplyType?: "intra_state" | "inter_state"; // intra = CGST+SGST, inter = IGST
}

export interface GstResult {
  baseAmount: number;
  gstRatePct: number;
  mode: "exclusive" | "inclusive";
  netAmount: number;
  gstAmount: number;
  totalGrossAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  supplyType: "intra_state" | "inter_state";
}

export function calculateGst(inputs: GstInputs): GstResult {
  const inputAmt = Math.max(0, inputs.amount || 0);
  const rate = Math.max(0, inputs.gstRatePct || 0);
  const mode = inputs.mode;
  const supply = inputs.supplyType ?? "intra_state";

  let net = 0;
  let gst = 0;
  let gross = 0;

  if (mode === "exclusive") {
    // Adding GST
    net = inputAmt;
    gst = round2((net * rate) / 100);
    gross = round2(net + gst);
  } else {
    // Removing GST
    gross = inputAmt;
    net = round2(gross / (1 + rate / 100));
    gst = round2(gross - net);
  }

  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  if (supply === "intra_state") {
    cgst = round2(gst / 2);
    sgst = round2(gst - cgst);
  } else {
    igst = gst;
  }

  return {
    baseAmount: inputAmt,
    gstRatePct: rate,
    mode,
    netAmount: net,
    gstAmount: gst,
    totalGrossAmount: gross,
    cgstAmount: cgst,
    sgstAmount: sgst,
    igstAmount: igst,
    supplyType: supply,
  };
}

// ---------------------------------------------------------------------------
// 9. Gold Price Calculator
// ---------------------------------------------------------------------------
export interface GoldPriceInputs {
  weightGrams: number;
  purityKarat: 24 | 22 | 18 | 14;
  rate24kPer10Grams: number; // Current market benchmark
  makingChargeType: "percent" | "per_gram";
  makingChargeValue: number; // e.g. 10% or ₹400/gram
  includeHallmarking?: boolean; // BIS ₹45 + 18% GST = ₹53.10
  isExchangeMode?: boolean; // Exchange/Selling old gold
  exchangeMeltingLossPct?: number; // e.g. 2%
}

export interface GoldPriceResult {
  weightGrams: number;
  purityKarat: number;
  purityPercentage: number;
  rate24kPerGram: number;
  effectiveRatePerGram: number;
  goldValue: number;
  makingCharges: number;
  subtotalBeforeTax: number;
  gstAmount: number;
  gstRatePct: number;
  hallmarkingFee: number;
  finalInvoicePrice: number;
  isExchangeMode: boolean;
  exchangeNetPayout: number;
}

export function calculateGoldPrice(inputs: GoldPriceInputs): GoldPriceResult {
  const weight = Math.max(0, inputs.weightGrams || 0);
  const karat = inputs.purityKarat || 22;
  const rate10g = Math.max(0, inputs.rate24kPer10Grams || 0);
  const ratePerGram24k = round2(rate10g / 10);

  const purityMap: Record<number, number> = {
    24: 100,
    22: 91.6,
    18: 75.0,
    14: 58.5,
  };
  const purityPct = purityMap[karat] ?? 91.6;

  const effectiveRatePerGram = round2((ratePerGram24k * purityPct) / 100);
  const goldValue = round2(weight * effectiveRatePerGram);

  let making = 0;
  if (!inputs.isExchangeMode) {
    if (inputs.makingChargeType === "percent") {
      making = round2((goldValue * (inputs.makingChargeValue || 0)) / 100);
    } else {
      making = round2(weight * (inputs.makingChargeValue || 0));
    }
  }

  const subtotal = round2(goldValue + making);
  const gstPct = CENTRAL_RATES.gstSlabs.goldRate;
  const gst = round2((subtotal * gstPct) / 100);

  // BIS hallmarking fee ₹45 + 18% GST = ₹53.10
  let hallmarking = 0;
  if (inputs.includeHallmarking && !inputs.isExchangeMode) {
    hallmarking = 53.10;
  }

  const finalInvoice = round2(subtotal + gst + hallmarking);

  // Exchange old gold calculation:
  // Pure gold value minus melting loss (no making charge or GST returned to customer)
  const meltingLossPct = inputs.exchangeMeltingLossPct ?? 2;
  const exchangePayout = round2(goldValue * (1 - meltingLossPct / 100));

  return {
    weightGrams: weight,
    purityKarat: karat,
    purityPercentage: purityPct,
    rate24kPerGram: ratePerGram24k,
    effectiveRatePerGram,
    goldValue,
    makingCharges: making,
    subtotalBeforeTax: subtotal,
    gstAmount: gst,
    gstRatePct: gstPct,
    hallmarkingFee: hallmarking,
    finalInvoicePrice: finalInvoice,
    isExchangeMode: Boolean(inputs.isExchangeMode),
    exchangeNetPayout: exchangePayout,
  };
}

// ---------------------------------------------------------------------------
// 10. Inflation Calculator (Future Projection + MOSPI CPI + CBDT CII)
// ---------------------------------------------------------------------------
export interface InflationFutureInputs {
  currentAmount: number;
  yearsInFuture: number;
  annualInflationPct: number;
}

export interface InflationFutureResult {
  currentAmount: number;
  yearsInFuture: number;
  annualInflationPct: number;
  futureCost: number;
  purchasingPowerLossPct: number;
  ruleOf72YearsToHalve: number;
}

export function calculateFutureInflation(inputs: InflationFutureInputs): InflationFutureResult {
  const current = Math.max(0, inputs.currentAmount || 0);
  const years = Math.max(0, inputs.yearsInFuture || 0);
  const rate = Math.max(0, inputs.annualInflationPct || 0);

  const futureCost = round2(current * Math.pow(1 + rate / 100, years));
  const lossPct = futureCost > 0 ? round2(((futureCost - current) / futureCost) * 100) : 0;
  const rule72 = rate > 0 ? round2(72 / rate) : 0;

  return {
    currentAmount: current,
    yearsInFuture: years,
    annualInflationPct: rate,
    futureCost,
    purchasingPowerLossPct: lossPct,
    ruleOf72YearsToHalve: rule72,
  };
}

export function calculateCpiHistorical(amount: number, fromYear: number, toYear: number): number {
  const from = MOSPI_CPI_SERIES.find((r) => r.year === fromYear)?.cpiCombined;
  const to = MOSPI_CPI_SERIES.find((r) => r.year === toYear)?.cpiCombined;
  if (!from || !to) return amount;
  return round2((amount * to) / from);
}

export function calculateCiiIndexedCost(originalCost: number, buyFy: string, sellFy: string): number {
  const buyCii = CBDT_CII_SERIES.find((r) => r.financialYear === buyFy)?.cii;
  const sellCii = CBDT_CII_SERIES.find((r) => r.financialYear === sellFy)?.cii;
  if (!buyCii || !sellCii) return originalCost;
  return round2((originalCost * sellCii) / buyCii);
}
