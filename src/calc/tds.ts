export type TdsSectionCode =
  | "194A"
  | "194C_INDIVIDUAL"
  | "194C_OTHERS"
  | "194J_PROFESSIONAL"
  | "194J_TECHNICAL"
  | "194I_RENT_BUILDING"
  | "194I_RENT_PLANT"
  | "194H"
  | "194DA"
  | "194M";

export interface TdsSectionConfig {
  code: TdsSectionCode;
  sectionDisplay: string;
  name: string;
  rateWithPan: number;
  rateWithoutPan: number;
  thresholdLimit: number;
  thresholdType: "per_transaction" | "annual_aggregate" | "per_month";
  notes: string;
}

export const TDS_CONFIGS: Record<TdsSectionCode, TdsSectionConfig> = {
  "194A": {
    code: "194A",
    sectionDisplay: "Section 194A",
    name: "Interest on Bank/Post Office Deposits",
    rateWithPan: 10,
    rateWithoutPan: 20,
    thresholdLimit: 50000, // ₹1,00,000 for senior citizens; ₹10,000 when the payer is not a bank, co-op bank or Post Office
    thresholdType: "annual_aggregate",
    notes: "Per bank, per financial year: ₹50,000 (₹1,00,000 for senior citizens) when paid by a bank, co-operative bank or Post Office (Finance Act 2025, from 1 April 2025).",
  },
  "194C_INDIVIDUAL": {
    code: "194C_INDIVIDUAL",
    sectionDisplay: "Section 194C (Individual/HUF)",
    name: "Payment to Individual / HUF Contractors",
    rateWithPan: 1,
    rateWithoutPan: 20,
    thresholdLimit: 30000,
    thresholdType: "per_transaction",
    notes: "TDS applies if single contract payment exceeds ₹30,000 or aggregate exceeds ₹1,00,000/year.",
  },
  "194C_OTHERS": {
    code: "194C_OTHERS",
    sectionDisplay: "Section 194C (Companies/LLPs)",
    name: "Payment to Corporate Contractors / Firms",
    rateWithPan: 2,
    rateWithoutPan: 20,
    thresholdLimit: 30000,
    thresholdType: "per_transaction",
    notes: "2% TDS applies for corporate vendors if single payment > ₹30,000 or aggregate > ₹1,00,000/year.",
  },
  "194J_PROFESSIONAL": {
    code: "194J_PROFESSIONAL",
    sectionDisplay: "Section 194J (Professional Fees)",
    name: "Professional, Legal, Medical & Architectural Fees",
    rateWithPan: 10,
    rateWithoutPan: 20,
    thresholdLimit: 50000,
    thresholdType: "annual_aggregate",
    notes: "10% TDS on professional services exceeding ₹50,000 in a financial year (Finance Act 2025).",
  },
  "194J_TECHNICAL": {
    code: "194J_TECHNICAL",
    sectionDisplay: "Section 194J (Technical / Royalty / BPO)",
    name: "Fees for Technical Services (FTS) & Call Centers",
    rateWithPan: 2,
    rateWithoutPan: 20,
    thresholdLimit: 50000,
    thresholdType: "annual_aggregate",
    notes: "2% concessional TDS rate for IT services, software development, and technical call centres.",
  },
  "194I_RENT_BUILDING": {
    code: "194I_RENT_BUILDING",
    sectionDisplay: "Section 194-I (Rent on Land / Building)",
    name: "Rent on Commercial or Residential Property",
    rateWithPan: 10,
    rateWithoutPan: 20,
    thresholdLimit: 50000,
    thresholdType: "per_month",
    notes: "10% TDS when rent exceeds ₹50,000 for a month or part of a month (Finance Act 2025).",
  },
  "194I_RENT_PLANT": {
    code: "194I_RENT_PLANT",
    sectionDisplay: "Section 194-I (Rent on Machinery)",
    name: "Rent on Plant, Machinery & Equipment",
    rateWithPan: 2,
    rateWithoutPan: 20,
    thresholdLimit: 50000,
    thresholdType: "per_month",
    notes: "2% TDS on hire of plant, machinery and equipment when rent exceeds ₹50,000 for a month or part of a month (Finance Act 2025).",
  },
  "194H": {
    code: "194H",
    sectionDisplay: "Section 194H",
    name: "Commission or Brokerage",
    rateWithPan: 2, // Budget 2024 reduced from 5% to 2% w.e.f. 01-Oct-2024
    rateWithoutPan: 20,
    thresholdLimit: 20000,
    thresholdType: "annual_aggregate",
    notes: "2% TDS on commission/brokerage exceeding ₹20,000 in a financial year (Finance Act 2025).",
  },
  "194DA": {
    code: "194DA",
    sectionDisplay: "Section 194DA",
    name: "Maturity Proceeds of Life Insurance Policy",
    rateWithPan: 2,
    rateWithoutPan: 20,
    thresholdLimit: 100000,
    thresholdType: "annual_aggregate",
    notes: "2% TDS (5% before 1 October 2024) on net taxable income (maturity payout minus total premiums paid) if payout >= ₹1,00,000.",
  },
  "194M": {
    code: "194M",
    sectionDisplay: "Section 194M",
    name: "Contract / Commission / Professional by Individuals/HUFs",
    rateWithPan: 2,
    rateWithoutPan: 20,
    thresholdLimit: 5000000,
    thresholdType: "annual_aggregate",
    notes: "2% TDS (5% before 1 October 2024) by individuals/HUFs not subject to tax audit, on aggregate payments exceeding ₹50,00,000/yr.",
  },
};

export interface TdsInput {
  section: TdsSectionCode;
  paymentAmount: number;
  hasPan?: boolean;
  isSeniorCitizen?: boolean; // for 194A threshold enhancement (₹1,00,000)
  totalAnnualPayment?: number; // for aggregate threshold checking
  exemptUnderLowerTdsCert?: boolean; // Section 197 lower deduction certificate
  lowerTdsRate?: number; // e.g. 0.5% or 0%
}

export interface TdsResult {
  section: TdsSectionCode;
  sectionDisplay: string;
  sectionName: string;
  paymentAmount: number;
  hasPan: boolean;
  effectiveThreshold: number;
  isThresholdExceeded: boolean;
  tdsRate: number;
  tdsAmount: number;
  netPayableAmount: number;
  isNoPanPenaltyApplied: boolean;
  explanation: string;
}

export function calculateTds(inputs: TdsInput): TdsResult {
  const config = TDS_CONFIGS[inputs.section] || TDS_CONFIGS["194J_PROFESSIONAL"];
  const payment = Math.max(0, inputs.paymentAmount);
  const hasPan = inputs.hasPan !== false; // default true
  const isSenior = !!inputs.isSeniorCitizen;

  // Threshold determination
  let threshold = config.thresholdLimit;
  if (inputs.section === "194A" && isSenior) {
    threshold = 100000;
  }

  // Rent under 194-I is tested month by month, so only the payment itself counts.
  const annualAggregate = inputs.totalAnnualPayment !== undefined && config.thresholdType !== "per_month"
    ? Math.max(payment, inputs.totalAnnualPayment)
    : payment;

  // TDS applies when the amount exceeds the threshold
  const isExceeded = annualAggregate > threshold;

  let tdsRate = 0;
  let isPenalty = false;

  if (inputs.exemptUnderLowerTdsCert && inputs.lowerTdsRate !== undefined) {
    tdsRate = Math.max(0, inputs.lowerTdsRate);
  } else if (!isExceeded) {
    tdsRate = 0;
  } else if (!hasPan) {
    tdsRate = config.rateWithoutPan; // 20% Section 206AA penalty rate
    isPenalty = true;
  } else {
    tdsRate = config.rateWithPan;
  }

  const tdsAmount = Math.round((payment * tdsRate) / 100);
  const netPayable = Math.max(0, payment - tdsAmount);

  let explanation = "";
  if (!isExceeded) {
    explanation = `Payment amount (₹${payment.toLocaleString("en-IN")}) is below statutory threshold (₹${threshold.toLocaleString("en-IN")}). No TDS is deductible.`;
  } else if (isPenalty) {
    explanation = `Due to non-furnishing of valid PAN, TDS is deducted at maximum statutory rate of 20% under Section 206AA.`;
  } else {
    explanation = `TDS deducted at ${tdsRate}% under ${config.sectionDisplay}. Net amount payable is ₹${netPayable.toLocaleString("en-IN")}.`;
  }

  return {
    section: config.code,
    sectionDisplay: config.sectionDisplay,
    sectionName: config.name,
    paymentAmount: payment,
    hasPan,
    effectiveThreshold: threshold,
    isThresholdExceeded: isExceeded,
    tdsRate,
    tdsAmount,
    netPayableAmount: netPayable,
    isNoPanPenaltyApplied: isPenalty,
    explanation,
  };
}
