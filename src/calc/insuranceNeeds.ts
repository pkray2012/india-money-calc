export interface InsuranceNeedsInputs {
  monthlyLivingExpenses: number;
  yearsOfSupportNeeded?: number; // default 20 years
  inflationRate?: number; // default 6%
  safeInvestmentReturnRate?: number; // default 7.5%
  homeLoanOutstanding?: number;
  otherLoansAndDebts?: number;
  childrenEducationGoal?: number;
  childrenMarriageGoal?: number;
  emergencyFundRequirement?: number;
  existingLiquidAssets?: number; // mutual funds, shares, FD, savings
  existingProvidentFunds?: number; // EPF, PPF
  existingLifeCover?: number;
}

export interface NeedsCategoryBreakdown {
  category: string;
  amount: number;
  description: string;
}

export interface InsuranceNeedsResult {
  monthlyLivingExpenses: number;
  livingExpensesCorpusNeeded: number;
  totalDebtsAndLiabilities: number;
  totalFutureMilestoneGoals: number;
  emergencyFundAndFinalExpenses: number;
  grossFinancialProtectionNeeded: number;

  totalExistingFinancialResources: number;
  existingLifeInsuranceCover: number;
  netLifeInsuranceGap: number;
  recommendedLifeCover: number;

  needsBreakdown: NeedsCategoryBreakdown[];
  resourcesBreakdown: NeedsCategoryBreakdown[];
  adequacyStatus: "adequately_covered" | "under_insured";
  underwritingAdvice: string;
}

export function calculateInsuranceNeeds(inputs: InsuranceNeedsInputs): InsuranceNeedsResult {
  const monthlyExp = Math.max(10000, inputs.monthlyLivingExpenses);
  const annualExp = monthlyExp * 12;
  const years = Math.min(40, Math.max(5, Math.round(inputs.yearsOfSupportNeeded ?? 20)));

  const inf = (inputs.inflationRate ?? 6.0) / 100;
  const ret = (inputs.safeInvestmentReturnRate ?? 7.5) / 100;
  const realRate = (1 + ret) / (1 + inf) - 1;

  // Living expenses corpus required (present value of inflation-adjusted expenses)
  let livingCorpus = 0;
  if (Math.abs(realRate) > 0.0001) {
    livingCorpus = Math.round(annualExp * ((1 - Math.pow(1 + realRate, -years)) / realRate));
  } else {
    livingCorpus = annualExp * years;
  }

  const homeLoan = Math.max(0, inputs.homeLoanOutstanding ?? 0);
  const otherDebts = Math.max(0, inputs.otherLoansAndDebts ?? 0);
  const totalDebts = homeLoan + otherDebts;

  const eduGoal = Math.max(0, inputs.childrenEducationGoal ?? 0);
  const marriageGoal = Math.max(0, inputs.childrenMarriageGoal ?? 0);
  const totalGoals = eduGoal + marriageGoal;

  const emergency = Math.max(0, inputs.emergencyFundRequirement ?? monthlyExp * 6);

  const grossNeeds = livingCorpus + totalDebts + totalGoals + emergency;

  const liquidAssets = Math.max(0, inputs.existingLiquidAssets ?? 0);
  const pfAssets = Math.max(0, inputs.existingProvidentFunds ?? 0);
  const existingCover = Math.max(0, inputs.existingLifeCover ?? 0);
  const totalResources = liquidAssets + pfAssets + existingCover;

  const netGap = Math.max(0, grossNeeds - totalResources);
  // Round to nearest 5 Lakhs
  // Round up to the next ₹5 lakh so the cover never falls short of the gap.
  const recommendedCover = Math.ceil(netGap / 500000) * 500000;

  const isAdequate = netGap === 0;

  const needsBreakdown: NeedsCategoryBreakdown[] = [
    {
      category: "Family Living Expenses Corpus",
      amount: livingCorpus,
      description: `Generates inflation-adjusted monthly income of ₹${monthlyExp.toLocaleString("en-IN")} for ${years} years.`,
    },
    {
      category: "Outstanding Loans & Liabilities",
      amount: totalDebts,
      description: "Immediate payoff for home loans, personal loans, and car loans so family remains debt-free.",
    },
    {
      category: "Future Milestone Goals",
      amount: totalGoals,
      description: "Dedicated capital for children's higher education and marriage.",
    },
    {
      category: "Emergency & Final Expenses",
      amount: emergency,
      description: "Immediate liquid cushion for medical, funeral, and transition expenses.",
    },
  ];

  const resourcesBreakdown: NeedsCategoryBreakdown[] = [
    {
      category: "Existing Liquid Assets (MF, FD, Stocks)",
      amount: liquidAssets,
      description: "Current savings that can be liquidated immediately.",
    },
    {
      category: "Retirement & Provident Funds (EPF, PPF)",
      amount: pfAssets,
      description: "Accumulated statutory savings.",
    },
    {
      category: "Existing Life Insurance Covers",
      amount: existingCover,
      description: "Active term or traditional policy death benefits.",
    },
  ];

  let advice = "";
  if (isAdequate) {
    advice = `Your family is currently adequately covered! Your existing financial resources (₹${totalResources.toLocaleString("en-IN")}) fully match your total financial obligations (₹${grossNeeds.toLocaleString("en-IN")}).`;
  } else {
    advice = `Your family faces an unprotected financial gap of ₹${netGap.toLocaleString("en-IN")}. To ensure your dependents can maintain their lifestyle and achieve their goals without debt, secure a Pure Term Insurance policy of ₹${recommendedCover.toLocaleString("en-IN")}.`;
  }

  return {
    monthlyLivingExpenses: monthlyExp,
    livingExpensesCorpusNeeded: livingCorpus,
    totalDebtsAndLiabilities: totalDebts,
    totalFutureMilestoneGoals: totalGoals,
    emergencyFundAndFinalExpenses: emergency,
    grossFinancialProtectionNeeded: grossNeeds,
    totalExistingFinancialResources: totalResources,
    existingLifeInsuranceCover: existingCover,
    netLifeInsuranceGap: netGap,
    recommendedLifeCover: recommendedCover,
    needsBreakdown,
    resourcesBreakdown,
    adequacyStatus: isAdequate ? "adequately_covered" : "under_insured",
    underwritingAdvice: advice,
  };
}
