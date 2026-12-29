/**
 * india-money-calc: Indian personal finance calculators.
 *
 * Every calculator module is exported as a namespace, for example
 * `emi.calculateLoan(...)` or `incomeTax.calculateNewRegimeTax(...)`. The rule
 * data (tax slabs, small savings rates, limits) is under `rules`, and the
 * Indian number formatting helpers are exported directly.
 *
 * Each module can also be imported on its own:
 * `import { calculateLoan } from "india-money-calc/calc/emi"`.
 */

export * as advanceTax from "./calc/advanceTax.js";
export * as bonusDepreciation from "./calc/bonusDepreciation.js";
export * as capitalGains from "./calc/capitalGains.js";
export * as coverSuggestion from "./calc/coverSuggestion.js";
export * as creditCard from "./calc/creditCard.js";
export * as debtPayoff from "./calc/debtPayoff.js";
export * as educationLoan from "./calc/educationLoan.js";
export * as elss from "./calc/elss.js";
export * as emi from "./calc/emi.js";
export * as epf from "./calc/epf.js";
export * as epfVsNps from "./calc/epfVsNps.js";
export * as fdComparison from "./calc/fdComparison.js";
export * as fdSuggestion from "./calc/fdSuggestion.js";
export * as flat from "./calc/flat.js";
export * as general from "./calc/general.js";
export * as goalPlanning from "./calc/goalPlanning.js";
export * as goals from "./calc/goals.js";
export * as governmentSchemes from "./calc/governmentSchemes.js";
export * as gratuity from "./calc/gratuity.js";
export * as healthInsurance from "./calc/healthInsurance.js";
export * as hlv from "./calc/hlv.js";
export * as homeLoanPlan from "./calc/homeLoanPlan.js";
export * as hra from "./calc/hra.js";
export * as incomeTax from "./calc/incomeTax.js";
export * as insuranceNeeds from "./calc/insuranceNeeds.js";
export * as interest from "./calc/interest.js";
export * as investing from "./calc/investing.js";
export * as investment from "./calc/investment.js";
export * as kvp from "./calc/kvp.js";
export * as lifeInsurance from "./calc/lifeInsurance.js";
export * as loanAgainstProperty from "./calc/loanAgainstProperty.js";
export * as loanTools from "./calc/loanTools.js";
export * as mudra from "./calc/mudra.js";
export * as newCalculators from "./calc/newCalculators.js";
export * as nps from "./calc/nps.js";
export * as npsAnnuity from "./calc/npsAnnuity.js";
export * as npsVsMutualFund from "./calc/npsVsMutualFund.js";
export * as nsc from "./calc/nsc.js";
export * as pension from "./calc/pension.js";
export * as postOfficeComparison from "./calc/postOfficeComparison.js";
export * as presumptiveTax from "./calc/presumptiveTax.js";
export * as rd from "./calc/rd.js";
export * as realEstate from "./calc/realEstate.js";
export * as rentVsBuy from "./calc/rentVsBuy.js";
export * as retirement from "./calc/retirement.js";
export * as salary from "./calc/salary.js";
export * as salaryTds from "./calc/salaryTds.js";
export * as savingsInterest from "./calc/savingsInterest.js";
export * as savingsTax from "./calc/savingsTax.js";
export * as sipVsLumpsum from "./calc/sipVsLumpsum.js";
export * as stepUpSip from "./calc/stepUpSip.js";
export * as stockAverage from "./calc/stockAverage.js";
export * as stp from "./calc/stp.js";
export * as swp from "./calc/swp.js";
export * as tds from "./calc/tds.js";
export * as termInsurance from "./calc/termInsurance.js";
export * as xirr from "./calc/xirr.js";

export * as rules from "./rules/index.js";

export * from "./format.js";
export * as format from "./format.js";

export type { SourceRef } from "./types/source.js";
export type {
  FdTenure,
  FdTenureRate,
  FdTenureRecord,
  LoanProduct,
  LoanRateRecord,
  SavingsBankType,
} from "./types/rate-records.js";
