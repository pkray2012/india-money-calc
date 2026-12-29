import { GOVERNMENT_RATES } from "../rules/government-rates.js";
import { calculateNsc } from "./nsc.js";
import { calculateKvp } from "./kvp.js";
import { calculatePostOfficeMis } from "./investment.js";
import { calculateScss } from "./investment.js";

export interface PostOfficeSchemeComparisonItem {
  id: string;
  name: string;
  shortName: string;
  rate: number;
  tenureYears: number;
  tenureLabel: string;
  payoutFrequency: "monthly" | "quarterly" | "annual" | "maturity";
  payoutLabel: string;
  minDeposit: number;
  maxDeposit: number | null;
  taxSection: string;
  taxCategory: "eee" | "80c" | "taxable";
  depositInput: number;
  effectiveDeposit: number;
  depositCapped: boolean;
  periodicPayout: number; // monthly or quarterly payout amount, if applicable
  totalInterestEarned: number;
  maturityValue: number;
  isSovereignGuaranteed: boolean;
  description: string;
}

export interface PostOfficeComparisonResult {
  deposit: number;
  schemes: PostOfficeSchemeComparisonItem[];
  highestRateScheme: PostOfficeSchemeComparisonItem;
  highestMonthlyIncomeScheme: PostOfficeSchemeComparisonItem;
  mostTaxEfficientScheme: PostOfficeSchemeComparisonItem;
}

export function comparePostOfficeSchemes(depositAmount: number): PostOfficeComparisonResult {
  const deposit = Math.max(1000, depositAmount);

  const rawSchemes: PostOfficeSchemeComparisonItem[] = [
    // 1. Sukanya Samriddhi Yojana (SSY)
    (() => {
      const eff = Math.min(deposit, 150000);
      const rate = GOVERNMENT_RATES.ssy.rate;
      // SSY: 15 years deposit, 21 years maturity at 8.2% annual compounding
      // For comparative 1-time deposit: FV = P * (1+r)^21
      const mat = Math.round(eff * (1 + rate / 100) ** 21);
      return {
        id: "ssy",
        name: "Sukanya Samriddhi Account (SSY)",
        shortName: "Sukanya Samriddhi",
        rate,
        tenureYears: 21,
        tenureLabel: "21 Years (15 yrs deposit)",
        payoutFrequency: "maturity",
        payoutLabel: "Lump sum at 21 years",
        minDeposit: 250,
        maxDeposit: 150000,
        taxSection: "Section 80C (EEE tax status: 100% tax-free)",
        taxCategory: "eee",
        depositInput: deposit,
        effectiveDeposit: eff,
        depositCapped: deposit > 150000,
        periodicPayout: 0,
        totalInterestEarned: mat - eff,
        maturityValue: mat,
        isSovereignGuaranteed: true,
        description: "Highest sovereign small savings rate for girl children up to age 10 with 100% EEE tax-free status.",
      };
    })(),

    // 2. Senior Citizen Savings Scheme (SCSS)
    (() => {
      const eff = Math.min(deposit, 3000000);
      const scssRes = calculateScss({ deposit: eff, annualRate: GOVERNMENT_RATES.scss.rate });
      return {
        id: "scss",
        name: "Senior Citizen Savings Scheme (SCSS)",
        shortName: "SCSS (Senior Citizens)",
        rate: GOVERNMENT_RATES.scss.rate,
        tenureYears: 5,
        tenureLabel: "5 Years (extendable by 3 yrs)",
        payoutFrequency: "quarterly",
        payoutLabel: `₹${scssRes.quarterlyPayout.toLocaleString("en-IN")} / quarter`,
        minDeposit: 1000,
        maxDeposit: 3000000,
        taxSection: "Section 80C (Deposit); Quarterly interest taxable",
        taxCategory: "80c",
        depositInput: deposit,
        effectiveDeposit: eff,
        depositCapped: deposit > 3000000,
        periodicPayout: scssRes.quarterlyPayout,
        totalInterestEarned: scssRes.totalInterest,
        maturityValue: scssRes.maturityValue,
        isSovereignGuaranteed: true,
        description: "Guaranteed quarterly retirement income for citizens aged 60+ with ₹30 Lakhs deposit ceiling.",
      };
    })(),

    // 3. National Savings Certificate (NSC)
    (() => {
      const nscRes = calculateNsc({ deposit });
      return {
        id: "nsc",
        name: "National Savings Certificate (NSC VIII Issue)",
        shortName: "NSC (5-Year)",
        rate: GOVERNMENT_RATES.nsc.rate,
        tenureYears: 5,
        tenureLabel: "5 Years",
        payoutFrequency: "maturity",
        payoutLabel: "Lump sum at 5 years",
        minDeposit: 1000,
        maxDeposit: null,
        taxSection: "Section 80C (Deposit & deemed reinvested interest Y1–4)",
        taxCategory: "80c",
        depositInput: deposit,
        effectiveDeposit: deposit,
        depositCapped: false,
        periodicPayout: 0,
        totalInterestEarned: nscRes.totalInterest,
        maturityValue: nscRes.maturityValue,
        isSovereignGuaranteed: true,
        description: "5-year certificate with annual compounding and Section 80C reinvestment tax deduction.",
      };
    })(),

    // 4. Kisan Vikas Patra (KVP)
    (() => {
      const kvpRes = calculateKvp({ deposit });
      return {
        id: "kvp",
        name: "Kisan Vikas Patra (KVP)",
        shortName: "KVP (Doubling Scheme)",
        rate: GOVERNMENT_RATES.kvp.rate,
        tenureYears: 9.58,
        tenureLabel: "115 Months (9 yrs 7 mos)",
        payoutFrequency: "maturity",
        payoutLabel: "Doubles deposit at maturity",
        minDeposit: 1000,
        maxDeposit: null,
        taxSection: "Interest taxable at slab rate (no TDS)",
        taxCategory: "taxable",
        depositInput: deposit,
        effectiveDeposit: deposit,
        depositCapped: false,
        periodicPayout: 0,
        totalInterestEarned: kvpRes.totalInterest,
        maturityValue: kvpRes.maturityValue,
        isSovereignGuaranteed: true,
        description: "Sovereign guaranteed scheme that doubles your money in exactly 115 months.",
      };
    })(),

    // 5. Post Office Monthly Income Scheme (POMIS)
    (() => {
      const eff = Math.min(deposit, 900000); // 9L single
      const pomisRes = calculatePostOfficeMis({ deposit: eff, annualRate: GOVERNMENT_RATES.pomis.rate });
      return {
        id: "pomis",
        name: "Post Office Monthly Income Scheme (POMIS)",
        shortName: "Post Office MIS",
        rate: GOVERNMENT_RATES.pomis.rate,
        tenureYears: 5,
        tenureLabel: "5 Years",
        payoutFrequency: "monthly",
        payoutLabel: `₹${pomisRes.monthlyPayout.toLocaleString("en-IN")} / month`,
        minDeposit: 1000,
        maxDeposit: 900000,
        taxSection: "Interest taxable at regular slab (no TDS)",
        taxCategory: "taxable",
        depositInput: deposit,
        effectiveDeposit: eff,
        depositCapped: deposit > 900000,
        periodicPayout: pomisRes.monthlyPayout,
        totalInterestEarned: pomisRes.totalInterest,
        maturityValue: pomisRes.maturityValue,
        isSovereignGuaranteed: true,
        description: "Guaranteed monthly income credited directly to your savings account.",
      };
    })(),

    // 6. Public Provident Fund (PPF)
    (() => {
      const eff = Math.min(deposit, 150000);
      const rate = GOVERNMENT_RATES.ppf.rate;
      // Single lump sum growing over 15 years at PPF rate
      const mat = Math.round(eff * (1 + rate / 100) ** 15);
      return {
        id: "ppf",
        name: "Public Provident Fund (PPF)",
        shortName: "PPF (15-Year)",
        rate,
        tenureYears: 15,
        tenureLabel: "15 Years",
        payoutFrequency: "maturity",
        payoutLabel: "Lump sum at 15 years",
        minDeposit: 500,
        maxDeposit: 150000,
        taxSection: "Section 80C (EEE tax status: 100% tax-free)",
        taxCategory: "eee",
        depositInput: deposit,
        effectiveDeposit: eff,
        depositCapped: deposit > 150000,
        periodicPayout: 0,
        totalInterestEarned: mat - eff,
        maturityValue: mat,
        isSovereignGuaranteed: true,
        description: "15-year statutory retirement and wealth accumulation tool with EEE tax exemption.",
      };
    })(),

    // 7. Post Office 5-Year Time Deposit (POTD)
    (() => {
      const rate = GOVERNMENT_RATES.potd_5yr.rate;
      const annualPayout = Math.round(deposit * (rate / 100));
      const totalInterest = annualPayout * 5;
      return {
        id: "potd_5yr",
        name: "Post Office 5-Year Time Deposit (POTD)",
        shortName: "Post Office 5Y TD",
        rate,
        tenureYears: 5,
        tenureLabel: "5 Years",
        payoutFrequency: "annual",
        payoutLabel: `₹${annualPayout.toLocaleString("en-IN")} / year`,
        minDeposit: 1000,
        maxDeposit: null,
        taxSection: "Section 80C eligible on deposit; annual interest taxable",
        taxCategory: "80c",
        depositInput: deposit,
        effectiveDeposit: deposit,
        depositCapped: false,
        periodicPayout: annualPayout,
        totalInterestEarned: totalInterest,
        maturityValue: deposit,
        isSovereignGuaranteed: true,
        description: "5-year fixed deposit offering annual interest payouts and Section 80C tax deduction.",
      };
    })(),
  ];

  // Rank by highest rate
  const sorted = [...rawSchemes].sort((a, b) => b.rate - a.rate);
  const highestRate = sorted[0];

  // Highest monthly income
  const highestMonthly = rawSchemes.find((s) => s.id === "pomis") ?? rawSchemes[0];

  // Most tax efficient (EEE)
  const taxEfficient = rawSchemes.find((s) => s.taxCategory === "eee") ?? rawSchemes[0];

  return {
    deposit,
    schemes: rawSchemes,
    highestRateScheme: highestRate,
    highestMonthlyIncomeScheme: highestMonthly,
    mostTaxEfficientScheme: taxEfficient,
  };
}
