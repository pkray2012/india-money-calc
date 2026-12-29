import { calculateLoan } from "./emi.js";

export interface RentVsBuyInputs {
  propertyPrice: number;
  downPaymentPercent?: number; // default 20%
  registrationPercent?: number; // default 6% (stamp duty + registration)
  homeLoanRate?: number; // default 8.5%
  loanTenureYears?: number; // default 20 years
  propertyAppreciationRate?: number; // default 5% p.a.
  annualMaintenancePercent?: number; // default 1% of property value per year
  initialMonthlyRent?: number; // default ₹25,000
  annualRentEscalationPercent?: number; // default 7% per year
  investmentReturnRate?: number; // default 12% p.a. on alternate investments
  comparisonHorizonYears?: number; // default 20 years
}

export interface RentVsBuyYearlyRow {
  year: number;
  propertyValue: number;
  loanOutstanding: number;
  buyNetWorth: number;
  cumulativeBuyOutflow: number;
  monthlyRent: number;
  renterInvestmentCorpus: number;
  rentNetWorth: number;
  cumulativeRentOutflow: number;
  netWorthDifference: number; // positive = buy is ahead, negative = rent is ahead
}

export interface RentVsBuyResult {
  propertyPrice: number;
  downPayment: number;
  registrationCost: number;
  totalUpfrontBuyCost: number;
  loanAmount: number;
  monthlyEmi: number;
  totalLoanInterest: number;
  initialMonthlyRent: number;
  comparisonYears: number;

  // Final Horizon Summary
  finalPropertyValue: number;
  finalBuyNetWorth: number;
  finalTotalBuyOutflow: number;

  finalRenterCorpus: number;
  finalRentNetWorth: number;
  finalTotalRentOutflow: number;

  betterOption: "buy" | "rent" | "equal";
  netWorthDifference: number; // absolute difference
  breakEvenYear: number | null; // year when buying surpasses renting, or vice versa
  schedule: RentVsBuyYearlyRow[];
}

export function calculateRentVsBuy(inputs: RentVsBuyInputs): RentVsBuyResult {
  const price = Math.max(100000, inputs.propertyPrice);
  const dpPct = Math.min(80, Math.max(5, inputs.downPaymentPercent ?? 20));
  const regPct = Math.min(15, Math.max(0, inputs.registrationPercent ?? 6));
  const loanRate = Math.min(20, Math.max(3, inputs.homeLoanRate ?? 8.5));
  const loanTenureYears = Math.min(30, Math.max(1, inputs.loanTenureYears ?? 20));
  const propAppreciation = Math.min(20, Math.max(0, inputs.propertyAppreciationRate ?? 5));
  const maintPct = Math.min(5, Math.max(0, inputs.annualMaintenancePercent ?? 1));
  const initialRent = Math.max(1000, inputs.initialMonthlyRent ?? Math.round(price * 0.0035)); // ~0.35% monthly yield standard in India
  const rentEscalation = Math.min(20, Math.max(0, inputs.annualRentEscalationPercent ?? 7));
  const investReturn = Math.min(25, Math.max(1, inputs.investmentReturnRate ?? 12));
  const horizonYears = Math.min(30, Math.max(1, inputs.comparisonHorizonYears ?? 20));

  const downPayment = Math.round((price * dpPct) / 100);
  const registrationCost = Math.round((price * regPct) / 100);
  const totalUpfrontBuyCost = downPayment + registrationCost;
  const loanAmount = Math.max(0, price - downPayment);

  const loanMonths = loanTenureYears * 12;
  const loanCalc = calculateLoan({
    principal: loanAmount,
    annualRate: loanRate,
    months: loanMonths,
  });
  const monthlyEmi = loanCalc.emi;
  const totalLoanInterest = loanCalc.totalInterest;

  const monthlyLoanRate = loanRate / 100 / 12;
  const monthlyInvestRate = investReturn / 100 / 12;

  let loanBalance = loanAmount;
  // Renter starts with the upfront money that buyer spent on down payment & registration
  let renterCorpus = totalUpfrontBuyCost;
  let cumBuyOutflow = totalUpfrontBuyCost;
  let cumRentOutflow = 0;

  const schedule: RentVsBuyYearlyRow[] = [];
  let breakEvenYear: number | null = null;
  let wasBuyAheadInitially: boolean | null = null;

  const totalMonths = horizonYears * 12;

  for (let m = 1; m <= totalMonths; m++) {
    const yearIndex = Math.floor((m - 1) / 12);

    // Rent escalates annually
    const currentMonthlyRent = Math.round(initialRent * (1 + rentEscalation / 100) ** yearIndex);

    // Property value escalates annually
    const currentPropValue = price * (1 + propAppreciation / 100) ** yearIndex;
    const monthlyMaint = Math.round((currentPropValue * (maintPct / 100)) / 12);

    // Buyer outflow
    const emiPortion = m <= loanMonths ? monthlyEmi : 0;
    const monthlyBuyOutflow = emiPortion + monthlyMaint;
    cumBuyOutflow += monthlyBuyOutflow;

    // Renter outflow
    cumRentOutflow += currentMonthlyRent;

    // Difference in monthly cash flow:
    // If buyer spent more than renter, renter invests the difference!
    // If rent is higher than buyer cost, renter draws from corpus.
    const monthlyDifference = monthlyBuyOutflow - currentMonthlyRent;

    // Renter portfolio compounding
    renterCorpus = renterCorpus * (1 + monthlyInvestRate) + monthlyDifference;
    if (renterCorpus < 0) renterCorpus = 0;

    // Amortize buyer loan
    if (loanBalance > 0 && m <= loanMonths) {
      const interestPayment = loanBalance * monthlyLoanRate;
      const principalPayment = Math.min(loanBalance, monthlyEmi - interestPayment);
      loanBalance = Math.max(0, loanBalance - principalPayment);
    }

    // At the end of each year (month 12, 24, 36...)
    if (m % 12 === 0) {
      const yr = m / 12;
      const yearEndPropValue = Math.round(price * (1 + propAppreciation / 100) ** yr);
      const buyNetWorth = Math.round(yearEndPropValue - loanBalance);
      const rentNetWorth = Math.round(renterCorpus);
      const diff = buyNetWorth - rentNetWorth;

      if (wasBuyAheadInitially === null) {
        wasBuyAheadInitially = buyNetWorth >= rentNetWorth;
      } else if (breakEvenYear === null) {
        const isBuyAheadNow = buyNetWorth >= rentNetWorth;
        if (isBuyAheadNow !== wasBuyAheadInitially) {
          breakEvenYear = yr;
        }
      }

      schedule.push({
        year: yr,
        propertyValue: yearEndPropValue,
        loanOutstanding: Math.round(loanBalance),
        buyNetWorth,
        cumulativeBuyOutflow: Math.round(cumBuyOutflow),
        monthlyRent: currentMonthlyRent,
        renterInvestmentCorpus: Math.round(renterCorpus),
        rentNetWorth,
        cumulativeRentOutflow: Math.round(cumRentOutflow),
        netWorthDifference: diff,
      });
    }
  }

  const lastRow = schedule[schedule.length - 1];
  const finalBuyNetWorth = lastRow.buyNetWorth;
  const finalRentNetWorth = lastRow.rentNetWorth;
  const finalDifference = Math.abs(finalBuyNetWorth - finalRentNetWorth);

  let betterOption: "buy" | "rent" | "equal" = "equal";
  if (finalBuyNetWorth > finalRentNetWorth) betterOption = "buy";
  else if (finalRentNetWorth > finalBuyNetWorth) betterOption = "rent";

  return {
    propertyPrice: price,
    downPayment,
    registrationCost,
    totalUpfrontBuyCost,
    loanAmount,
    monthlyEmi,
    totalLoanInterest,
    initialMonthlyRent: initialRent,
    comparisonYears: horizonYears,
    finalPropertyValue: lastRow.propertyValue,
    finalBuyNetWorth,
    finalTotalBuyOutflow: Math.round(cumBuyOutflow),
    finalRenterCorpus: Math.round(renterCorpus),
    finalRentNetWorth,
    finalTotalRentOutflow: Math.round(cumRentOutflow),
    betterOption,
    netWorthDifference: finalDifference,
    breakEvenYear,
    schedule,
  };
}
