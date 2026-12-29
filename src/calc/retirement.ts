import { RETIREMENT_PLANNING_BENCHMARKS } from "../rules/retirement-rules.js";

export interface RetirementInputs {
  currentAge: number;
  retirementAge?: number; // default 60
  lifeExpectancy?: number; // default 85
  currentMonthlyExpenses: number;
  expectedInflationRate?: number; // default 6%
  preRetirementReturnRate?: number; // default 11%
  postRetirementReturnRate?: number; // default 7.5%
  existingSavings?: number; // existing EPF, PPF, mutual funds
}

export interface RetirementMilestone {
  age: number;
  yearNumber: number;
  monthlyExpenseNeeded: number;
  corpusAccumulated: number;
  phase: "accumulation" | "distribution";
}

export interface RetirementAccumulationYear {
  year: number;
  age: number;
  /** Existing savings plus required SIP instalments paid to date. */
  investedToDate: number;
  /** Existing savings grown plus the required SIP's value at the end of the year. */
  corpus: number;
}

export interface RetirementResult {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number;
  yearsToRetirement: number;
  retirementDurationYears: number;
  currentMonthlyExpenses: number;
  currentAnnualExpenses: number;
  inflationRate: number;
  preRetirementReturnRate: number;
  postRetirementReturnRate: number;
  realRateOfReturnInRetirement: number;

  monthlyExpenseAtRetirement: number;
  annualExpenseAtRetirement: number;
  targetRetirementCorpus: number;
  futureValueOfExistingSavings: number;
  netCorpusShortfall: number;
  requiredMonthlySavingsToday: number;
  milestones: RetirementMilestone[];
  /** Every year of the accumulation phase, from year 1 to retirement. */
  accumulationYearly: RetirementAccumulationYear[];
  isAdequatelyFunded: boolean;
  recommendation: string;
}

export function calculateRetirement(inputs: RetirementInputs): RetirementResult {
  const currentAge = Math.min(65, Math.max(18, Math.round(inputs.currentAge)));
  const retirementAge = Math.min(75, Math.max(currentAge + 1, Math.round(inputs.retirementAge ?? 60)));
  const lifeExp = Math.min(100, Math.max(retirementAge + 5, Math.round(inputs.lifeExpectancy ?? 85)));

  const yearsToRetire = retirementAge - currentAge;
  const postRetireYears = lifeExp - retirementAge;

  const currentExpenses = Math.max(5000, inputs.currentMonthlyExpenses);
  const annualExpenses = currentExpenses * 12;

  const inflation = Math.max(1, inputs.expectedInflationRate ?? RETIREMENT_PLANNING_BENCHMARKS.inflationRateDefault);
  const preReturn = Math.max(1, inputs.preRetirementReturnRate ?? RETIREMENT_PLANNING_BENCHMARKS.preRetirementReturnDefault);
  const postReturn = Math.max(1, inputs.postRetirementReturnRate ?? RETIREMENT_PLANNING_BENCHMARKS.postRetirementReturnDefault);
  const existingSavings = Math.max(0, inputs.existingSavings ?? 0);

  const i = inflation / 100;
  const rPre = preReturn / 100;
  const rPost = postReturn / 100;

  // Real rate of return post retirement
  // realRate = ((1 + postReturn) / (1 + inflation)) - 1
  const realRate = (1 + rPost) / (1 + i) - 1;

  // Monthly and Annual expenses at retirement (inflated for yearsToRetire)
  const inflationMultiplier = Math.pow(1 + i, yearsToRetire);
  const monthlyExpenseAtRetire = Math.round(currentExpenses * inflationMultiplier);
  const annualExpenseAtRetire = monthlyExpenseAtRetire * 12;

  // Target corpus required at retirement
  // Formula for present value of growing annuity (or discounted real annuity)
  let targetCorpus = 0;
  if (Math.abs(realRate) > 0.0001) {
    targetCorpus = Math.round(
      annualExpenseAtRetire * ((1 - Math.pow(1 + realRate, -postRetireYears)) / realRate),
    );
  } else {
    // If real rate is approx zero, corpus is simply annualExpense * years
    targetCorpus = annualExpenseAtRetire * postRetireYears;
  }

  // Future value of existing savings
  const fvExistingSavings = Math.round(existingSavings * Math.pow(1 + rPre, yearsToRetire));
  const shortfall = Math.max(0, targetCorpus - fvExistingSavings);
  const isFunded = shortfall === 0;

  // Required monthly savings / SIP today
  const monthlyRatePre = preReturn / 1200;
  const totalMonthsAccumulation = yearsToRetire * 12;
  let requiredMonthlySIP = 0;

  if (shortfall > 0 && monthlyRatePre > 0) {
    requiredMonthlySIP = Math.round(
      shortfall /
        (((Math.pow(1 + monthlyRatePre, totalMonthsAccumulation) - 1) / monthlyRatePre) * (1 + monthlyRatePre)),
    );
  }

  // Generate timeline milestones
  const milestones: RetirementMilestone[] = [];
  // Sample every 5 years
  for (let age = currentAge; age <= lifeExp; age += 5) {
    const yr = age - currentAge;
    const isAccumulation = age <= retirementAge;
    let expenseAtAge = 0;
    let corpusAtAge = 0;

    if (isAccumulation) {
      expenseAtAge = Math.round(currentExpenses * Math.pow(1 + i, yr));
      const m = yr * 12;
      const fvEx = existingSavings * Math.pow(1 + rPre, yr);
      const fvSip = requiredMonthlySIP > 0
        ? requiredMonthlySIP * (((Math.pow(1 + monthlyRatePre, m) - 1) / monthlyRatePre) * (1 + monthlyRatePre))
        : 0;
      corpusAtAge = Math.round(fvEx + fvSip);
    } else {
      expenseAtAge = Math.round(currentExpenses * Math.pow(1 + i, yr));
      // In retirement, corpus sustains withdrawals
      const yearsInRetire = age - retirementAge;
      corpusAtAge = Math.max(
        0,
        Math.round(targetCorpus * Math.pow(1 + realRate, -yearsInRetire)),
      );
    }

    milestones.push({
      age,
      yearNumber: yr,
      monthlyExpenseNeeded: expenseAtAge,
      corpusAccumulated: corpusAtAge,
      phase: isAccumulation ? "accumulation" : "distribution",
    });
  }

  const accumulationYearly: RetirementAccumulationYear[] = [];
  for (let yr = 1; yr <= yearsToRetire; yr++) {
    const m = yr * 12;
    const fvEx = existingSavings * Math.pow(1 + rPre, yr);
    const fvSip = requiredMonthlySIP > 0
      ? requiredMonthlySIP * (((Math.pow(1 + monthlyRatePre, m) - 1) / monthlyRatePre) * (1 + monthlyRatePre))
      : 0;
    accumulationYearly.push({
      year: yr,
      age: currentAge + yr,
      investedToDate: existingSavings + requiredMonthlySIP * m,
      corpus: Math.round(fvEx + fvSip),
    });
  }

  let recommendation = "";
  if (isFunded) {
    recommendation = `Your existing savings of ₹${existingSavings.toLocaleString("en-IN")} are projected to grow to ₹${fvExistingSavings.toLocaleString("en-IN")}, fully covering your target retirement corpus of ₹${targetCorpus.toLocaleString("en-IN")}.`;
  } else {
    recommendation = `To retire comfortably at age ${retirementAge} with ₹${monthlyExpenseAtRetire.toLocaleString("en-IN")}/month inflation-adjusted income, you need a target corpus of ₹${targetCorpus.toLocaleString("en-IN")}. After factoring in your existing savings, you need an estimated SIP of ₹${requiredMonthlySIP.toLocaleString("en-IN")}/month starting today.`;
  }

  return {
    currentAge,
    retirementAge,
    lifeExpectancy: lifeExp,
    yearsToRetirement: yearsToRetire,
    retirementDurationYears: postRetireYears,
    currentMonthlyExpenses: currentExpenses,
    currentAnnualExpenses: annualExpenses,
    inflationRate: inflation,
    preRetirementReturnRate: preReturn,
    postRetirementReturnRate: postReturn,
    realRateOfReturnInRetirement: Number((realRate * 100).toFixed(2)),
    monthlyExpenseAtRetirement: monthlyExpenseAtRetire,
    annualExpenseAtRetirement: annualExpenseAtRetire,
    targetRetirementCorpus: targetCorpus,
    futureValueOfExistingSavings: fvExistingSavings,
    netCorpusShortfall: shortfall,
    requiredMonthlySavingsToday: requiredMonthlySIP,
    milestones,
    accumulationYearly,
    isAdequatelyFunded: isFunded,
    recommendation,
  };
}
