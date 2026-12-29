export interface HlvInputs {
  currentAge: number;
  retirementAge?: number; // default 60
  annualIncome: number;
  personalExpensesPercentage?: number; // default 25%
  expectedIncomeGrowthRate?: number; // default 7%
  discountRate?: number; // default 7% (safe government bond yield)
  outstandingLiabilities?: number; // loans
  existingInvestmentsAndLifeCover?: number;
}

export interface HlvYearProjection {
  year: number;
  age: number;
  grossIncome: number;
  netFamilyContribution: number;
  presentValueContribution: number;
}

export interface HlvResult {
  currentAge: number;
  retirementAge: number;
  earningYearsRemaining: number;
  currentAnnualIncome: number;
  personalExpensesDeducted: number;
  netFamilyAnnualContribution: number;
  presentValueOfFutureEarnings: number;
  outstandingLiabilities: number;
  existingAssetsAndCover: number;
  humanLifeValueGross: number;
  netLifeInsuranceGap: number;
  recommendedLifeCover: number;
  yearlyProjections: HlvYearProjection[];
  actuarialSummary: string;
}

export function calculateHlv(inputs: HlvInputs): HlvResult {
  const currentAge = Math.min(65, Math.max(18, Math.round(inputs.currentAge)));
  const retirementAge = Math.min(75, Math.max(currentAge + 1, Math.round(inputs.retirementAge ?? 60)));
  const earningYears = retirementAge - currentAge;

  const grossIncome = Math.max(300000, inputs.annualIncome);
  const personalExpPct = Math.min(60, Math.max(10, inputs.personalExpensesPercentage ?? 25));
  const familySharePct = (100 - personalExpPct) / 100;

  const initialFamilyContribution = Math.round(grossIncome * familySharePct);
  const personalExpenses = grossIncome - initialFamilyContribution;

  const g = (inputs.expectedIncomeGrowthRate ?? 7) / 100;
  const d = (inputs.discountRate ?? 7) / 100;

  const liabilities = Math.max(0, inputs.outstandingLiabilities ?? 0);
  const existingAssets = Math.max(0, inputs.existingInvestmentsAndLifeCover ?? 0);

  let presentValueSum = 0;
  const projections: HlvYearProjection[] = [];

  for (let yr = 1; yr <= earningYears; yr++) {
    const age = currentAge + yr;
    const yrGross = Math.round(grossIncome * Math.pow(1 + g, yr - 1));
    const yrFamily = Math.round(yrGross * familySharePct);
    const pvFactor = Math.pow(1 + d, yr);
    const pvContribution = Math.round(yrFamily / pvFactor);

    presentValueSum += pvContribution;

    if (yr <= 5 || yr % 5 === 0 || yr === earningYears) {
      projections.push({
        year: yr,
        age,
        grossIncome: yrGross,
        netFamilyContribution: yrFamily,
        presentValueContribution: pvContribution,
      });
    }
  }

  // Actuarial Human Life Value
  const grossHlv = Math.round(presentValueSum);
  const netGap = Math.max(0, grossHlv + liabilities - existingAssets);
  // Round to nearest 5 Lakhs
  const recommendedCover = Math.round(netGap / 500000) * 500000;

  const summary = `Based on your remaining ${earningYears} earning years until age ${retirementAge}, your net present financial value to your family is ₹${grossHlv.toLocaleString("en-IN")}. After adding outstanding liabilities of ₹${liabilities.toLocaleString("en-IN")} and deducting existing assets/insurance of ₹${existingAssets.toLocaleString("en-IN")}, your recommended life insurance cover is ₹${recommendedCover.toLocaleString("en-IN")}.`;

  return {
    currentAge,
    retirementAge,
    earningYearsRemaining: earningYears,
    currentAnnualIncome: grossIncome,
    personalExpensesDeducted: personalExpenses,
    netFamilyAnnualContribution: initialFamilyContribution,
    presentValueOfFutureEarnings: grossHlv,
    outstandingLiabilities: liabilities,
    existingAssetsAndCover: existingAssets,
    humanLifeValueGross: grossHlv,
    netLifeInsuranceGap: netGap,
    recommendedLifeCover: recommendedCover,
    yearlyProjections: projections,
    actuarialSummary: summary,
  };
}
