import { NPS_EXIT_RULES, NPS_RULES, type NpsSector } from "../rules/retirement-rules.js";

export interface NpsExitSplit {
  sector: NpsSector;
  /** The lowest share the rules let go into an annuity at this corpus. */
  minAnnuityPercent: number;
  annuityPercent: number;
  lumpsumPercent: number;
  annuityCorpus: number;
  lumpsumAmount: number;
  /** Corpus up to ₹8 lakh: all of it can be withdrawn. */
  isFullWithdrawalAllowed: boolean;
  /** Corpus above ₹8 lakh up to ₹12 lakh: the ₹6 lakh lump sum option applies. */
  partialBandOption: boolean;
  /** Lump sum within the 60% income-tax exemption. */
  taxFreeLumpsum: number;
  /** Lump sum above the exemption (taxable at slab rates). */
  taxableLumpsum: number;
}

/**
 * How an NPS corpus is split at normal exit under the 2025 exit regulations.
 * `requestedAnnuityPercent` is raised to the sector minimum if lower.
 */
export function npsExitSplit(corpus: number, sector: NpsSector, requestedAnnuityPercent?: number): NpsExitSplit {
  const minAnnuityPercent = NPS_EXIT_RULES.minAnnuityPercent[sector];
  const isFullWithdrawalAllowed = corpus <= NPS_EXIT_RULES.fullWithdrawalUpTo;
  const partialBandOption = !isFullWithdrawalAllowed && corpus <= NPS_EXIT_RULES.partialBand.upTo;
  const annuityPercent = isFullWithdrawalAllowed
    ? 0
    : Math.min(100, Math.max(minAnnuityPercent, requestedAnnuityPercent ?? minAnnuityPercent));
  const annuityCorpus = Math.round((corpus * annuityPercent) / 100);
  const lumpsumAmount = corpus - annuityCorpus;
  const taxFreeLumpsum = Math.min(lumpsumAmount, Math.round((corpus * NPS_EXIT_RULES.taxFreeLumpSumPercent) / 100));
  return {
    sector,
    minAnnuityPercent: isFullWithdrawalAllowed ? 0 : minAnnuityPercent,
    annuityPercent,
    lumpsumPercent: 100 - annuityPercent,
    annuityCorpus,
    lumpsumAmount,
    isFullWithdrawalAllowed,
    partialBandOption,
    taxFreeLumpsum,
    taxableLumpsum: lumpsumAmount - taxFreeLumpsum,
  };
}

export interface NpsInputs {
  currentAge: number;
  retirementAge?: number;
  monthlyContribution: number;
  expectedReturnRate?: number; // e.g. 10%
  /** Government sector (min 40% annuity) or non-government (min 20%). Default non-government. */
  sector?: NpsSector;
  annuityPercent?: number; // sector minimum up to 100%
  expectedAnnuityRate?: number; // e.g. 6.25%
}

export interface NpsYearlyMilestone {
  year: number;
  age: number;
  cumulativeInvested: number;
  interestEarned: number;
  totalCorpus: number;
}

export interface NpsResult {
  currentAge: number;
  retirementAge: number;
  tenureYears: number;
  totalMonths: number;
  monthlyContribution: number;
  expectedReturnRate: number;
  totalInvested: number;
  totalInterestEarned: number;
  totalCorpusAtRetirement: number;
  annuityPercent: number;
  lumpsumPercent: number;
  sector: NpsSector;
  minAnnuityPercent: number;
  isFullWithdrawalAllowed: boolean; // corpus up to ₹8 lakh
  partialBandOption: boolean; // corpus above ₹8 lakh up to ₹12 lakh
  lumpsumAmount: number;
  isLumpsumTaxFree: boolean;
  taxFreeLumpsum: number;
  taxableLumpsum: number;
  annuityCorpus: number;
  expectedAnnuityRate: number;
  expectedMonthlyPension: number;
  expectedAnnualPension: number;
  annualTaxSaving80CCD1B: number; // ₹50k @ 31.2% slab = ₹15,600
  yearlyMilestones: NpsYearlyMilestone[];
  /** Every year of the accumulation phase (same formula as the milestones). */
  yearly: NpsYearlyMilestone[];
  summaryNote: string;
}

export function calculateNps(inputs: NpsInputs): NpsResult {
  const currentAge = Math.min(69, Math.max(18, Math.round(inputs.currentAge)));
  const retirementAge = Math.min(
    NpsRulesRetirementLimit(currentAge),
    Math.max(currentAge + 1, Math.round(inputs.retirementAge ?? NPS_RULES.retirementAgeDefault)),
  );
  const tenureYears = retirementAge - currentAge;
  const totalMonths = tenureYears * 12;
  const monthlyDeposit = Math.max(500, inputs.monthlyContribution);
  const expectedReturn = Math.max(1, inputs.expectedReturnRate ?? NPS_RULES.defaultExpectedReturns.balancedDefault);
  const sector: NpsSector = inputs.sector === "government" ? "government" : "nonGovernment";
  const annuityRate = Math.max(1, inputs.expectedAnnuityRate ?? NPS_RULES.benchmarkAnnuityRates.lifeWithReturnOfPurchasePrice);

  const monthlyRate = expectedReturn / 1200;

  // Monthly annuity formula
  // FV = P * [((1 + r)^n - 1) / r] * (1 + r)
  let corpus = 0;
  if (monthlyRate > 0) {
    corpus = Math.round(
      monthlyDeposit * (((Math.pow(1 + monthlyRate, totalMonths) - 1) / monthlyRate) * (1 + monthlyRate)),
    );
  } else {
    corpus = monthlyDeposit * totalMonths;
  }

  const totalInvested = monthlyDeposit * totalMonths;
  const totalInterest = Math.max(0, corpus - totalInvested);

  const split = npsExitSplit(corpus, sector, inputs.annuityPercent);
  const isFullWithdrawal = split.isFullWithdrawalAllowed;
  const actualAnnuityPct = split.annuityPercent;
  const actualLumpsumPct = split.lumpsumPercent;
  const annuityCorpus = split.annuityCorpus;
  const lumpsumAmount = split.lumpsumAmount;

  const annualPension = Math.round((annuityCorpus * annuityRate) / 100);
  const monthlyPension = Math.round(annualPension / 12);

  // Section 80CCD(1B) annual tax saving at 30% slab + 4% cess (31.2%)
  const eligible80CCD1B = Math.min(50000, monthlyDeposit * 12);
  const annualTaxSaving = Math.round(eligible80CCD1B * 0.312);

  // Generate milestone projections every 5 years and at retirement
  const milestones: NpsYearlyMilestone[] = [];
  for (let yr = 1; yr <= tenureYears; yr++) {
    if (yr % 5 === 0 || yr === tenureYears || yr === 1) {
      const m = yr * 12;
      const yrCorpus = Math.round(
        monthlyDeposit * (((Math.pow(1 + monthlyRate, m) - 1) / monthlyRate) * (1 + monthlyRate)),
      );
      const yrInvested = monthlyDeposit * m;
      milestones.push({
        year: yr,
        age: currentAge + yr,
        cumulativeInvested: yrInvested,
        interestEarned: Math.max(0, yrCorpus - yrInvested),
        totalCorpus: yrCorpus,
      });
    }
  }

  const yearly: NpsYearlyMilestone[] = [];
  for (let yr = 1; yr <= tenureYears; yr++) {
    const m = yr * 12;
    const yrCorpus =
      monthlyRate > 0
        ? Math.round(monthlyDeposit * (((Math.pow(1 + monthlyRate, m) - 1) / monthlyRate) * (1 + monthlyRate)))
        : monthlyDeposit * m;
    const yrInvested = monthlyDeposit * m;
    yearly.push({
      year: yr,
      age: currentAge + yr,
      cumulativeInvested: yrInvested,
      interestEarned: Math.max(0, yrCorpus - yrInvested),
      totalCorpus: yrCorpus,
    });
  }

  const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  let summaryNote = "";
  if (isFullWithdrawal) {
    summaryNote = `Your corpus (${inr(corpus)}) is within PFRDA's ${inr(NPS_EXIT_RULES.fullWithdrawalUpTo)} limit, so you can withdraw all of it without buying an annuity.`;
  } else {
    summaryNote = `At age ${retirementAge}, your corpus will be ${inr(corpus)}. You can take ${inr(lumpsumAmount)} (${actualLumpsumPct}%) as a lump sum${
      split.taxableLumpsum > 0 ? `, of which ${inr(split.taxFreeLumpsum)} (60% of the corpus) is tax-free and ${inr(split.taxableLumpsum)} is taxable,` : " tax-free,"
    } and put ${inr(annuityCorpus)} (${actualAnnuityPct}%) into an annuity paying about ${inr(monthlyPension)} a month.${
      split.partialBandOption
        ? ` Because the corpus is between ${inr(NPS_EXIT_RULES.fullWithdrawalUpTo)} and ${inr(NPS_EXIT_RULES.partialBand.upTo)}, you can instead take up to ${inr(NPS_EXIT_RULES.partialBand.maxLumpSum)} as a lump sum and the rest as payouts over at least ${NPS_EXIT_RULES.partialBand.minPayoutYears} years or an annuity.`
        : ""
    }`;
  }

  return {
    currentAge,
    retirementAge,
    tenureYears,
    totalMonths,
    monthlyContribution: monthlyDeposit,
    expectedReturnRate: expectedReturn,
    totalInvested,
    totalInterestEarned: totalInterest,
    totalCorpusAtRetirement: corpus,
    annuityPercent: actualAnnuityPct,
    lumpsumPercent: actualLumpsumPct,
    sector,
    minAnnuityPercent: split.minAnnuityPercent,
    isFullWithdrawalAllowed: isFullWithdrawal,
    partialBandOption: split.partialBandOption,
    lumpsumAmount,
    isLumpsumTaxFree: split.taxableLumpsum === 0,
    taxFreeLumpsum: split.taxFreeLumpsum,
    taxableLumpsum: split.taxableLumpsum,
    annuityCorpus,
    expectedAnnuityRate: annuityRate,
    expectedMonthlyPension: monthlyPension,
    expectedAnnualPension: annualPension,
    annualTaxSaving80CCD1B: annualTaxSaving,
    yearlyMilestones: milestones,
    yearly,
    summaryNote,
  };
}

function NpsRulesRetirementLimit(age: number): number {
  return Math.max(age + 1, NPS_RULES.extensionAgeMax);
}
