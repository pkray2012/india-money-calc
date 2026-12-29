# india-money-calc

[![ci](https://github.com/pkray2012/india-money-calc/actions/workflows/ci.yml/badge.svg)](https://github.com/pkray2012/india-money-calc/actions/workflows/ci.yml)
[![good first issues](https://img.shields.io/github/issues/pkray2012/india-money-calc/good%20first%20issue?label=good%20first%20issues&color=7057ff)](https://github.com/pkray2012/india-money-calc/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)
[![license: MIT](https://img.shields.io/github/license/pkray2012/india-money-calc)](LICENSE)

**Indian personal finance calculators as a small TypeScript library.** EMI, income tax (new and old regime), SIP, FD, PPF, EPF, NPS, HRA, gratuity, capital gains, stamp duty, small savings schemes and more: 57 calculator modules, with no runtime dependencies.

Every tax slab, government rate and limit lives in one place (`src/rules/`), next to the official document it was read from and the date it was checked. When a rate changes, one file changes.

Originally built for calcmate.in.

<a name="make-your-first-contribution"></a>

## Make your first contribution

1. **Pick an issue** from the [good first issue list](https://github.com/pkray2012/india-money-calc/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). Choose one with nobody assigned.
2. **Claim it** by commenting `/take` on the issue. The bot assigns it to you and replies with the next steps. One issue at a time; comment `/unassign` to give it back.
3. **Make a branch**: fork the repo, clone your fork and create a branch, for example `issue-12`.
4. **Run the tests** (Node 20 or newer):
   ```bash
   npm ci
   npm run typecheck
   npm test
   ```
5. **Open a pull request** with `Closes #<issue number>` and tick the template's checklist. For a calculator or rule change, include a worked example and a link to the official source. The bot checks the pull request, and a maintainer reviews every one.

Stuck? Ask on the issue. Questions are welcome. The full guide is in [CONTRIBUTING.md](CONTRIBUTING.md).

## Install

From GitHub for now (an npm release will follow):

```bash
npm install github:pkray2012/india-money-calc
```

Installing from GitHub builds the library on install. It needs Node 20 or newer and works in any ES module project, Node or browser.

## Usage

Every calculator module is a namespace on the main export. Amounts are in rupees, rates are percent per year.

### EMI

```ts
import { emi, formatINR } from "india-money-calc";

const loan = emi.calculateLoan({ principal: 25_00_000, annualRate: 8.5, months: 240 });
formatINR(loan.emi);           // "₹21,696"
formatINR(loan.totalInterest); // "₹27,06,777"
loan.schedule;                 // month-by-month amortization rows
```

### Income tax: new vs old regime

```ts
import { incomeTax, rules } from "india-money-calc";

const result = incomeTax.compareIncomeTax({
  grossIncome: 18_00_000,
  deduction80C: 1_50_000,
  deduction80D: 25_000,
  hraExemption: 1_20_000,
});
result.newRegime.totalTax; // 150800
result.oldRegime.totalTax; // 258960
result.recommendedRegime;  // "new"
rules.taxYear.TAX_YEAR.fy; // "FY 2026-27"
```

### SIP

```ts
import { investment, formatINR } from "india-money-calc";

const sip = investment.calculateSip({ monthlyInvestment: 10_000, expectedReturn: 12, years: 15 });
formatINR(sip.investedAmount);   // "₹18,00,000"
formatINR(sip.estimatedReturns); // "₹32,45,760"
formatINR(sip.totalValue);       // "₹50,45,760"
```

You can also import one module on its own:

```ts
import { calculateLoan } from "india-money-calc/calc/emi";
import { NEW_TAX_REGIME_RULES } from "india-money-calc/rules/tax-rules";
```

## Calculators

Each name below is a module in `src/calc/` and a namespace on the main export.

### Loans and credit

| Module | What it works out |
|---|---|
| `emi` | Loan EMI and amortization, prepayment savings, tenure comparison, affordability, down payment, credit card and no-cost EMI |
| `flat` | Flat-rate loan quotes and the equivalent reducing-balance rate |
| `homeLoanPlan` | Home loan with prepayments and an under-construction (pre-EMI) period |
| `loanTools` | Balance transfer, used car loan, processing fee, fixed-EMI schedule, lowest rate from your own rate records |
| `loanAgainstProperty` | The loan a property can support at a given loan-to-value ratio |
| `educationLoan` | Education loan with moratorium interest and the Section 80E saving |
| `mudra` | PM Mudra loan categories and EMI |
| `debtPayoff` | Debt snowball and avalanche plans |
| `creditCard` | Minimum due trap, payoff plan, cash withdrawal and forex cost, rewards value, utilization |

### Income tax and salary

| Module | What it works out |
|---|---|
| `incomeTax` | Tax under the new and old regime, with rebate, surcharge, marginal relief and cess |
| `salary` | Take-home salary from CTC |
| `salaryTds` | Monthly TDS on salary |
| `hra` | HRA exemption |
| `gratuity` | Gratuity, including fixed-term employees under the Code on Social Security |
| `advanceTax` | Advance tax instalments |
| `capitalGains` | Capital gains tax by asset type and holding period |
| `presumptiveTax` | Presumptive taxation for business (44AD) and professionals (44ADA) |
| `tds` | TDS by section |
| `savingsTax` | Room left in tax-saving limits, PPF loan and withdrawal, emergency fund |
| `bonusDepreciation` | Statutory bonus, performance bonus, depreciation schedules |

### Investments and deposits

| Module | What it works out |
|---|---|
| `investment` | SIP, lumpsum, fixed deposit, PPF, CAGR |
| `stepUpSip` | SIP with a yearly step-up |
| `sipVsLumpsum` | SIP against a lumpsum of the same money |
| `swp` | Systematic withdrawal plan |
| `stp` | Systematic transfer plan |
| `elss` | ELSS with the 3-year lock-in |
| `xirr` | XIRR for irregular cash flows |
| `investing` | Mutual fund and stock returns, dividend yield, asset allocation, brokerage and statutory trade charges |
| `stockAverage` | Average buy price and shares needed for a target average |
| `rd` | Bank recurring deposit |
| `fdComparison` | Compare FD maturity across banks (you pass the rate records) |
| `fdSuggestion` | Split a deposit across banks within DICGC cover, FD ladders |
| `savingsInterest` | Savings account interest on slab rates |

### Government and post office schemes

| Module | What it works out |
|---|---|
| `governmentSchemes` | Sukanya Samriddhi, Senior Citizens' Savings Scheme, Post Office Monthly Income Scheme |
| `kvp` | Kisan Vikas Patra |
| `nsc` | National Savings Certificate |
| `postOfficeComparison` | Post office schemes side by side |
| `newCalculators` | Dearness allowance, EPS-95 pension, 8th Pay Commission scenarios, leave encashment, Atal Pension Yojana, post office RD and time deposit, GST, gold price, inflation and cost inflation index |

### Retirement and pension

| Module | What it works out |
|---|---|
| `retirement` | Retirement corpus needed |
| `epf` | EPF corpus with yearly interest crediting |
| `nps` | NPS corpus and exit split |
| `npsAnnuity` | NPS annuity income |
| `epfVsNps` | EPF against NPS |
| `npsVsMutualFund` | NPS against a mutual fund |
| `pension` | Monthly income from a retirement corpus |

### Insurance

| Module | What it works out |
|---|---|
| `termInsurance` | Term cover needed |
| `lifeInsurance` | Endowment against term plus mutual fund |
| `healthInsurance` | Health cover needed |
| `hlv` | Human life value |
| `insuranceNeeds` | Overall insurance needs |
| `coverSuggestion` | Suggested life and health cover |

### Goals and planning

| Module | What it works out |
|---|---|
| `goalPlanning` | Goal SIP, child education, home down payment, FIRE |
| `goals` | Coast and Barista FIRE, marriage, education abroad, car down payment, vacation |

### Property

| Module | What it works out |
|---|---|
| `realEstate` | State-wise stamp duty and registration, property affordability, rental yield |
| `rentVsBuy` | Renting against buying |

### General

| Module | What it works out |
|---|---|
| `interest` | Simple and compound interest |
| `general` | Percentages and averages |

Formatting helpers (`formatINR`, `formatINRCompact`, `formatIndianNumber`, `formatPercent`, `formatMonths`) use Indian lakh and crore grouping.

## How rules are kept

All rule data lives in `src/rules/` and is exported as `rules`:

| File | What it holds |
|---|---|
| `tax-year.ts` | The tax year every income-tax calculator uses: **FY 2026-27** (tax year 2026-27 under the Income-tax Act, 2025) |
| `tax-rules.ts` | New and old regime slabs, rebate, surcharge, cess, deduction caps, HRA, gratuity, EPF and TDS parameters |
| `government-rates.ts` | Small savings rates (PPF, SSY, SCSS, NSC, KVP, post office) for **October–December 2026 (Q3 FY 2026-27)**, with the Ministry of Finance notice |
| `rates.ts` | Dearness allowance, EPF and EPS figures, exemption caps, GST slabs |
| `retirement-rules.ts`, `insurance-rules.ts` | NPS exit rules, retirement and insurance parameters |
| `stamp-duty.ts` | State-wise stamp duty and registration fees |
| `trading-charges.ts` | STT, stamp duty and GST on equity trades |
| others | Bonus, depreciation, education loan, PPF loan and withdrawal, credit card, inflation and CPI, APY chart, reference exchange rates |

Each file says which official document (Act, rules, circular, notification or gazette) each figure was read from, and the date it was checked. Figures that could not be confirmed on an official page are flagged in the file. To update a rule, see [CONTRIBUTING.md](CONTRIBUTING.md#updating-a-rule).

This library ships no bank rate data. Calculators that compare banks take the rate records as an argument, so you bring your own, read from each bank's official rate page.

## Disclaimer

This library gives estimates for planning and learning. It is **not financial, tax, legal or investment advice**. Rates, slabs and rules change, and your own case may have details these calculators do not cover. Check the official sources (incometax.gov.in, the Ministry of Finance, RBI, EPFO, PFRDA, IRDAI and your state's registration department) or ask a qualified professional before you act on a result.

## License

[MIT](LICENSE). Contributions are released under the same license.
