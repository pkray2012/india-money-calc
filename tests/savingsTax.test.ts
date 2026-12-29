import { describe, expect, it } from "vitest";
import { OLD_TAX_REGIME_RULES } from "../src/rules/tax-rules.js";
import { PPF_LOAN_WITHDRAWAL_RULES } from "../src/rules/ppf-loan-withdrawal.js";
import {
  calculateEmergencyFund,
  calculatePpfLoanWithdrawal,
  calculateTaxSaving,
  fyLabel,
  maxPpfLoan,
  maxPpfWithdrawal,
  monthsToReach,
  ppfLoanInterest,
} from "../src/calc/savingsTax.js";

describe("calculateTaxSaving", () => {
  const base = {
    grossIncome: 1500000,
    salaried: true,
    investments80C: { ppf: 50000, epf: 40000 },
    healthInsuranceSelf: 15000,
    healthInsuranceSeniorParents: 0,
    npsExtra: 0,
    homeLoanInterest: 0,
  };

  it("hand-checked old and new regime tax at ₹15 lakh", () => {
    const r = calculateTaxSaving(base);
    expect(r.total80C).toBe(90000);
    // Old: 15,00,000 - 50,000 std - 90,000 - 15,000 = 13,45,000 taxable.
    expect(r.oldRegime.taxableIncome).toBe(1345000);
    // 12,500 + 1,00,000 + 30% of 3,45,000 = 2,16,000; + 4% cess = 2,24,640.
    expect(r.oldRegime.totalTax).toBe(224640);
    // New: 14,25,000 taxable; 20,000 + 40,000 + 33,750 = 93,750; + cess = 97,500.
    expect(r.newRegime.totalTax).toBe(97500);
    expect(r.betterNow).toBe("new");
    expect(r.differenceNow).toBe(127140);
  });

  it("room in each limit and the tax saved by filling it (30% slab + cess = 31.2%)", () => {
    const r = calculateTaxSaving(base);
    const by = Object.fromEntries(r.limits.map((l) => [l.key, l]));
    expect(by["80C"].cap).toBe(OLD_TAX_REGIME_RULES.deductionCaps.section80C);
    expect(by["80C"].room).toBe(60000);
    expect(by["80C"].taxSavedIfFilled).toBe(18720);
    expect(by["80CCD(1B)"].room).toBe(50000);
    expect(by["80CCD(1B)"].taxSavedIfFilled).toBe(15600);
    expect(by["80D-self"].room).toBe(10000);
    expect(by["80D-self"].taxSavedIfFilled).toBe(3120);
    expect(by["80D-parents"].room).toBe(50000);
    expect(by["80D-parents"].taxSavedIfFilled).toBe(15600);
    expect(by["24(b)"].room).toBe(200000);
    expect(by["24(b)"].taxSavedIfFilled).toBe(62400);
    expect(r.extraInvestmentToFill).toBe(110000);
    expect(r.taxSavedByFilling).toBe(34320);
    expect(r.oldRegimeIfInvestmentsFilled.totalTax).toBe(190320);
    expect(r.savingPer100).toBeCloseTo(31.2, 6);
    expect(r.betterAfterFilling).toBe("new");
  });

  it("caps amounts above a limit and reports no room", () => {
    const r = calculateTaxSaving({
      ...base,
      investments80C: { ppf: 150000, elss: 100000 },
      npsExtra: 80000,
    });
    const c = r.limits.find((l) => l.key === "80C")!;
    expect(c.paid).toBe(250000);
    expect(c.claimed).toBe(150000);
    expect(c.room).toBe(0);
    expect(c.taxSavedIfFilled).toBe(0);
    expect(r.limits.find((l) => l.key === "80CCD(1B)")!.room).toBe(0);
    expect(r.extraInvestmentToFill).toBe(0);
    expect(r.savingPer100).toBe(0);
  });

  it("filling 80C can bring old-regime income into the rebate", () => {
    // ₹7 lakh, nothing invested: taxable 6,50,000 -> 42,500 + cess = 44,200.
    const r = calculateTaxSaving({
      grossIncome: 700000,
      investments80C: {},
      healthInsuranceSelf: 0,
      healthInsuranceSeniorParents: 0,
      npsExtra: 0,
      homeLoanInterest: 0,
    });
    expect(r.oldRegime.totalTax).toBe(44200);
    // With ₹1.5 lakh in 80C taxable is ₹5 lakh, fully rebated.
    expect(r.limits[0].taxSavedIfFilled).toBe(44200);
    expect(r.newRegime.totalTax).toBe(0);
  });

  it("zero income gives zero everywhere", () => {
    const r = calculateTaxSaving({
      grossIncome: 0,
      investments80C: {},
      healthInsuranceSelf: 0,
      healthInsuranceSeniorParents: 0,
      npsExtra: 0,
      homeLoanInterest: 0,
    });
    expect(r.oldRegime.totalTax).toBe(0);
    expect(r.newRegime.totalTax).toBe(0);
    expect(r.taxSavedByFilling).toBe(0);
    expect(r.betterNow).toBe("either");
  });
});

describe("PPF loan and withdrawal rules", () => {
  it("rule constants match the PPF Scheme, 2019 text", () => {
    expect(PPF_LOAN_WITHDRAWAL_RULES.loanFirstYear).toBe(3);
    expect(PPF_LOAN_WITHDRAWAL_RULES.loanLastYear).toBe(6);
    expect(PPF_LOAN_WITHDRAWAL_RULES.withdrawalFirstYear).toBe(7);
    expect(maxPpfLoan(160650)).toBe(40162);
    expect(maxPpfWithdrawal(516978, 900000)).toBe(258489);
    expect(maxPpfWithdrawal(900000, 516978)).toBe(258489);
    expect(maxPpfLoan(-5)).toBe(0);
  });

  it("loan interest: 1% a year within 36 months, 6% after", () => {
    expect(ppfLoanInterest(40162, 36)).toEqual({ ratePercent: 1, interest: 1205 });
    expect(ppfLoanInterest(40162, 37)).toEqual({ ratePercent: 6, interest: 7430 });
    expect(ppfLoanInterest(100000, 12)).toEqual({ ratePercent: 1, interest: 1000 });
    expect(ppfLoanInterest(0, 36).interest).toBe(0);
  });

  it("fyLabel", () => {
    expect(fyLabel(2020)).toBe("2020-21");
    expect(fyLabel(2099)).toBe("2099-00");
  });

  it("hand-checked projection at 7.1% with ₹1.5 lakh a year from FY 2020-21", () => {
    const r = calculatePpfLoanWithdrawal({ openingFyStart: 2020, yearlyDeposit: 150000, ratePercent: 7.1 });
    expect(r.rows).toHaveLength(16);
    expect(r.rows.map((x) => x.closingBalance).slice(0, 4)).toEqual([160650, 332706, 516978, 714333]);
    expect(r.rows[0].interest).toBe(10650);
    // No loan in years 1-2, loans in 3-6, none after.
    expect(r.rows[1].loanAllowed).toBe(false);
    expect(r.rows[2].maxLoan).toBe(40162); // 25% of end of year 1
    expect(r.rows[3].maxLoan).toBe(83176); // 25% of end of year 2
    expect(r.rows[5].loanAllowed).toBe(true);
    expect(r.rows[6].loanAllowed).toBe(false);
    // Withdrawals from year 7: 50% of lower of end of year 3 and end of year 6.
    expect(r.rows[5].withdrawalAllowed).toBe(false);
    expect(r.rows[6].maxWithdrawal).toBe(258489);
    // Loan cost columns for year 3 over 36 months.
    expect(r.rows[2].loanInterest).toBe(1205);
    expect(r.rows[2].loanLostPpfInterest).toBe(8555);
    expect(r.rows[2].loanTotalCost).toBe(9760);
    expect(r.effectiveLoanCostPercent).toBeCloseTo(8.1, 9);
    expect(r.firstLoanFyLabel).toBe("2022-23");
    expect(r.lastLoanFyLabel).toBe("2025-26");
    expect(r.firstWithdrawalFyLabel).toBe("2026-27");
    expect(r.maturityFyLabel).toBe("2035-36");
  });

  it("zero rate: balances are just the deposits", () => {
    const r = calculatePpfLoanWithdrawal({ openingFyStart: 2024, yearlyDeposit: 1000, ratePercent: 0 });
    expect(r.rows[15].closingBalance).toBe(16000);
    expect(r.rows[6].maxWithdrawal).toBe(1500);
    expect(r.rows[2].loanLostPpfInterest).toBe(0);
    expect(r.maturityBalance).toBe(16000);
  });

  it("known balance: back-estimates earlier years and projects later ones", () => {
    const r = calculatePpfLoanWithdrawal({
      openingFyStart: 2020,
      yearlyDeposit: 150000,
      ratePercent: 7.1,
      knownBalance: { fyStart: 2022, balance: 516978 },
    });
    expect(r.rows[2].source).toBe("entered");
    expect(r.rows[1].source).toBe("estimated");
    expect(r.rows[1].closingBalance).toBe(332706);
    expect(r.rows[3].closingBalance).toBe(714333);
    expect(r.rows[3].source).toBe("projected");
  });

  it("a longer repayment switches the loan to the higher rate", () => {
    const r = calculatePpfLoanWithdrawal({
      openingFyStart: 2020,
      yearlyDeposit: 150000,
      ratePercent: 7.1,
      loanRepayMonths: 37,
    });
    expect(r.loanRatePercent).toBe(6);
    expect(r.rows[2].loanInterest).toBe(7430);
  });
});

describe("calculateEmergencyFund", () => {
  const expenses = {
    rent: 20000,
    emis: 10000,
    groceries: 8000,
    utilities: 3000,
    insurance: 2000,
    schoolFees: 5000,
    other: 2000,
  };

  it("target, gap, months and split with no return", () => {
    const r = calculateEmergencyFund({
      expenses,
      monthsOfCover: 6,
      existingSavings: 100000,
      monthlySaving: 20000,
      annualReturn: 0,
      instantAccessMonths: 2,
    });
    expect(r.monthlyEssential).toBe(50000);
    expect(r.target).toBe(300000);
    expect(r.gap).toBe(200000);
    expect(r.monthsToTarget).toBe(10);
    expect(r.path).toHaveLength(11);
    expect(r.path[10].balance).toBe(300000);
    expect(r.savingsAccountPart).toBe(100000);
    expect(r.sweepOrLiquidPart).toBe(200000);
    expect(r.monthsCoveredNow).toBe(2);
  });

  it("a return shortens the time, checked against the closed form", () => {
    const i = 6 / 1200;
    const closed = (n: number) => 100000 * (1 + i) ** n + 20000 * (((1 + i) ** n - 1) / i);
    const m = monthsToReach(300000, 100000, 20000, 6)!;
    expect(closed(m)).toBeGreaterThanOrEqual(300000);
    expect(closed(m - 1)).toBeLessThan(300000);
    expect(m).toBeLessThanOrEqual(10);
  });

  it("edge cases: already funded, never funded, instant months above cover", () => {
    expect(monthsToReach(100, 100, 0, 0)).toBe(0);
    expect(monthsToReach(100, 50, 0, 0)).toBeNull();
    expect(monthsToReach(100, 0, 0, 7)).toBeNull();
    const r = calculateEmergencyFund({
      expenses,
      monthsOfCover: 3,
      existingSavings: 500000,
      monthlySaving: 0,
      annualReturn: 0,
      instantAccessMonths: 12,
    });
    expect(r.gap).toBe(0);
    expect(r.monthsToTarget).toBe(0);
    expect(r.savingsAccountPart).toBe(150000);
    expect(r.sweepOrLiquidPart).toBe(0);
  });
});

describe("80D limit for senior citizens", () => {
  it("counts up to ₹50,000 for yourself when you are 60 or older", async () => {
    const { calculateTaxSaving } = await import("../src/calc/savingsTax.js");
    const base = { grossIncome: 1500000, investments80C: {}, healthInsuranceSelf: 50000, healthInsuranceSeniorParents: 0, npsExtra: 0, homeLoanInterest: 0 };
    type In = Parameters<typeof calculateTaxSaving>[0];
    const at = (ageGroup: string, healthInsuranceSelf: number) =>
      calculateTaxSaving({ ...base, ageGroup, healthInsuranceSelf } as In).oldRegime.totalTax;
    // A senior's tax keeps falling between ₹25,000 and ₹50,000 of premium; a younger taxpayer's does not.
    expect(at("senior", 25000) - at("senior", 50000)).toBeGreaterThan(0);
    expect(at("general", 25000)).toBe(at("general", 50000));
  });
});
