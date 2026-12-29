import { ADVANCE_TAX_SCHEDULE } from "../rules/tax-rules.js";

export interface AdvanceTaxInstallment {
  installmentNumber: number;
  dueDate: string;
  cumulativeTargetPercentage: number;
  cumulativeTargetAmount: number;
  installmentDueAmount: number;
  paidAmount?: number;
  shortfall?: number;
  interest234C?: number;
}

export interface AdvanceTaxInputs {
  estimatedGrossTaxLiability: number; // total tax + cess
  tdsTcsCredit: number; // TDS already deducted or to be deducted by clients/employers
  isPresumptiveScheme?: boolean; // Section 44AD or 44ADA (single installment by 15 March)
  isSeniorCitizenWithoutBusiness?: boolean; // Section 207(2) exempt
  paidInstallment1?: number; // amount paid by 15 June
  paidInstallment2?: number; // amount paid by 15 Sep
  paidInstallment3?: number; // amount paid by 15 Dec
  paidInstallment4?: number; // amount paid by 15 Mar
}

export interface AdvanceTaxResult {
  estimatedGrossTaxLiability: number;
  tdsTcsCredit: number;
  netTaxLiability: number;
  isAdvanceTaxApplicable: boolean;
  isExemptSeniorCitizen: boolean;
  isPresumptiveScheme: boolean;
  minimumStatutoryThreshold: number;
  installments: AdvanceTaxInstallment[];
  totalAdvanceTaxDue: number;
  totalAdvanceTaxPaid: number;
  totalShortfall: number;
  totalInterest234C: number;
  isInterest234BApplicable: boolean; // if total paid < 90% of assessed tax
  interest234BPerMonth: number;
  summaryNote: string;
}

export function calculateAdvanceTax(inputs: AdvanceTaxInputs): AdvanceTaxResult {
  const grossTax = Math.max(0, inputs.estimatedGrossTaxLiability);
  const tdsCredit = Math.max(0, inputs.tdsTcsCredit);
  const netTax = Math.max(0, grossTax - tdsCredit);

  const isSeniorExempt = !!inputs.isSeniorCitizenWithoutBusiness;
  const isPresumptive = !!inputs.isPresumptiveScheme;
  const threshold = ADVANCE_TAX_SCHEDULE.minimumTaxThreshold; // ₹10,000
  const isApplicable = !isSeniorExempt && netTax >= threshold;

  const installments: AdvanceTaxInstallment[] = [];
  let totalPaid = 0;
  let totalShortfall = 0;
  let total234C = 0;

  if (isSeniorExempt) {
    return {
      estimatedGrossTaxLiability: grossTax,
      tdsTcsCredit: tdsCredit,
      netTaxLiability: netTax,
      isAdvanceTaxApplicable: false,
      isExemptSeniorCitizen: true,
      isPresumptiveScheme: isPresumptive,
      minimumStatutoryThreshold: threshold,
      installments: [],
      totalAdvanceTaxDue: 0,
      totalAdvanceTaxPaid: 0,
      totalShortfall: 0,
      totalInterest234C: 0,
      isInterest234BApplicable: false,
      interest234BPerMonth: 0,
      summaryNote:
        "Senior citizens (age 60+) who do not derive income from business or profession are entirely exempt from paying advance tax under Section 207(2) of the Income Tax Act.",
    };
  }

  if (!isApplicable) {
    return {
      estimatedGrossTaxLiability: grossTax,
      tdsTcsCredit: tdsCredit,
      netTaxLiability: netTax,
      isAdvanceTaxApplicable: false,
      isExemptSeniorCitizen: false,
      isPresumptiveScheme: isPresumptive,
      minimumStatutoryThreshold: threshold,
      installments: [],
      totalAdvanceTaxDue: 0,
      totalAdvanceTaxPaid: 0,
      totalShortfall: 0,
      totalInterest234C: 0,
      isInterest234BApplicable: false,
      interest234BPerMonth: 0,
      summaryNote: `Net tax liability (₹${netTax.toLocaleString("en-IN")}) is below the statutory threshold of ₹10,000. Advance tax is not mandatory u/s 208.`,
    };
  }

  if (isPresumptive) {
    // Single installment by 15 March (100%)
    const target = netTax;
    const paid = Math.max(0, inputs.paidInstallment4 ?? 0);
    const shortfall = Math.max(0, target - paid);
    // Section 234C: 1% for 1 month if shortfall
    const interest = shortfall > 0 ? Math.round(shortfall * 0.01) : 0;

    installments.push({
      installmentNumber: 1,
      dueDate: "15th March",
      cumulativeTargetPercentage: 100,
      cumulativeTargetAmount: target,
      installmentDueAmount: target,
      paidAmount: paid,
      shortfall,
      interest234C: interest,
    });

    totalPaid = paid;
    totalShortfall = shortfall;
    total234C = interest;
  } else {
    // 4 Regular Installments
    const targets = [
      { num: 1, date: "15th June", pct: 15, safePct: 12, paid: Math.max(0, inputs.paidInstallment1 ?? 0), months234C: 3 },
      { num: 2, date: "15th September", pct: 45, safePct: 36, paid: Math.max(0, inputs.paidInstallment2 ?? 0), months234C: 3 },
      { num: 3, date: "15th December", pct: 75, safePct: 75, paid: Math.max(0, inputs.paidInstallment3 ?? 0), months234C: 3 },
      { num: 4, date: "15th March", pct: 100, safePct: 100, paid: Math.max(0, inputs.paidInstallment4 ?? 0), months234C: 1 },
    ];

    let cumulativePaid = 0;
    let prevCumulativeTarget = 0;

    for (const t of targets) {
      cumulativePaid += t.paid;
      const cumulativeTarget = Math.round((netTax * t.pct) / 100);
      const safeCumulativeTarget = Math.round((netTax * t.safePct) / 100);
      const installmentDue = cumulativeTarget - prevCumulativeTarget;
      prevCumulativeTarget = cumulativeTarget;

      // Section 234C shortfall evaluates against safe harbor limit
      let shortfall = 0;
      let interest = 0;

      if (cumulativePaid < safeCumulativeTarget) {
        // shortfall is calculated against the full statutory percentage (15%, 45%, 75%, 100%)
        shortfall = Math.max(0, cumulativeTarget - cumulativePaid);
        interest = Math.round(shortfall * 0.01 * t.months234C);
      }

      installments.push({
        installmentNumber: t.num,
        dueDate: t.date,
        cumulativeTargetPercentage: t.pct,
        cumulativeTargetAmount: cumulativeTarget,
        installmentDueAmount: installmentDue,
        paidAmount: t.paid,
        shortfall,
        interest234C: interest,
      });

      total234C += interest;
    }

    totalPaid = cumulativePaid;
    totalShortfall = Math.max(0, netTax - totalPaid);
  }

  // Section 234B check: total advance tax paid before 31st March < 90% of assessed tax
  const ninetyPercentLimit = Math.round(netTax * 0.90);
  const is234BApplicable = totalPaid < ninetyPercentLimit;
  const shortfall234B = is234BApplicable ? Math.max(0, netTax - totalPaid) : 0;
  const interest234BPerMonth = Math.round(shortfall234B * 0.01);

  const summaryNote = `Total advance tax due for the year is ₹${netTax.toLocaleString("en-IN")}. Total paid so far is ₹${totalPaid.toLocaleString("en-IN")}. ${
    total234C > 0 ? `Estimated interest penalty u/s 234C is ₹${total234C.toLocaleString("en-IN")}.` : "All installment criteria are currently satisfied with zero 234C interest."
  }`;

  return {
    estimatedGrossTaxLiability: grossTax,
    tdsTcsCredit: tdsCredit,
    netTaxLiability: netTax,
    isAdvanceTaxApplicable: true,
    isExemptSeniorCitizen: false,
    isPresumptiveScheme: isPresumptive,
    minimumStatutoryThreshold: threshold,
    installments,
    totalAdvanceTaxDue: netTax,
    totalAdvanceTaxPaid: totalPaid,
    totalShortfall,
    totalInterest234C: total234C,
    isInterest234BApplicable: is234BApplicable,
    interest234BPerMonth,
    summaryNote,
  };
}
