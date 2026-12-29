/**
 * Rules that shape the credit card calculators, each from an official source.
 * No bank- or card-specific numbers live here: the calculators' default
 * inputs are clearly marked examples.
 */

import type { RewardCategory } from "../calc/creditCard.js";

/** GST on credit card interest, fees and charges. */
export const CARD_GST = {
  rate: 18,
  source: "HDFC Bank credit card MITC (4 March 2026): \"GST@ 18% of interest and late payment\"",
  sourceUrl:
    "https://www.hdfc.bank.in/content/dam/hdfcbankpws/in/en/personal-banking/discover-products/cards/credit-cards/swiggy-ornge-hdfc-bank-credit-card/pdf/mitc-in-english-4th-march-2026.pdf",
  lastVerified: "2026-10-21",
} as const;

/**
 * RBI's credit card rules, cited by their exact title and reference as shown
 * on RBI's page (checked 21 October 2026).
 */
export const RBI_CARD_DIRECTION = {
  name: "RBI Master Direction – Credit Card and Debit Card – Issuance and Conduct Directions, 2022 (RBI/2022-23/92, DoR.AUT.REC.No.27/24.01.041/2022-23, 21 April 2022, updated as on 7 March 2024)",
  sourceUrl: "https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12300",
  lastVerified: "2026-10-21",
  rules: {
    noNegativeAmortization:
      "The minimum amount due must be set so there is no negative amortization: paying it never lets the balance grow.",
    interestFreeLost:
      "The interest-free credit period is suspended if any balance of the previous month's bill is outstanding.",
    noCapitalisedCharges: "Unpaid charges, levies and taxes are not capitalised for charging or compounding interest.",
    minimumDueWarning:
      "Making only the minimum payment every month results in repayment stretching over months or years, with compounded interest on the outstanding balance.",
    latePaymentOnOutstanding:
      "Late payment charges apply only to the amount outstanding after the due date, and only once the account is more than three days past due.",
  },
} as const;

/** Shown under every credit card calculator's inputs. */
export const EXAMPLE_INPUTS_NOTE =
  "Example values; enter your card's figures from your statement or the bank's schedule of charges.";

/** Example spending mix for the rewards calculator. Not any real card's reward rates. */
export const CARD_REWARDS_EXAMPLE: RewardCategory[] = [
  { name: "Online shopping", monthlySpend: 10000, pointsPer100: 5, monthlyCap: 0 },
  { name: "Groceries", monthlySpend: 8000, pointsPer100: 2, monthlyCap: 0 },
  { name: "Fuel", monthlySpend: 4000, pointsPer100: 0, monthlyCap: 0 },
  { name: "Travel", monthlySpend: 3000, pointsPer100: 4, monthlyCap: 0 },
  { name: "Everything else", monthlySpend: 5000, pointsPer100: 2, monthlyCap: 0 },
];
