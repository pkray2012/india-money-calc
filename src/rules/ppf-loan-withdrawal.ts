/**
 * Loan and partial-withdrawal rules for a Public Provident Fund account under
 * the Public Provident Fund Scheme, 2019 (G.S.R. 915(E), Ministry of Finance,
 * Department of Economic Affairs, 12 December 2019), which replaced the PPF
 * Scheme, 1968.
 *
 * The gazette copy on indiapost.gov.in, nsiindia.gov.in and egazette.gov.in
 * could not be opened from the build machine on 2026-10-21, so the scheme
 * wording below was read from two banks that run PPF accounts as agency
 * banks and reproduce the scheme text on their own sites:
 *  - Bank of Baroda, "Loan against PPF" and "PPF Withdrawal Rules & Premature
 *    Closure" (scheme text quoted in full);
 *  - State Bank of India, "FAQ Public Provident Fund", answers 21, 24 and 25.
 * Both were fetched on 2026-10-21.
 *
 * Year numbering: year 1 is the financial year in which the account was
 * opened (the initial subscription year).
 *  - Loan: "at any time after the expiry of one year from the end of the year
 *    in which the initial subscription was made but before expiry of five
 *    years from the end of the year in which the initial subscription was
 *    made" -> financial years 3 to 6. Amount: "not exceeding twenty-five per
 *    cent of the amount that stood to his credit at the end of the second
 *    year immediately preceding the year in which the loan is applied for".
 *  - Loan interest: "at the rate of one per cent per annum of the principal",
 *    paid in not more than two monthly instalments after the principal is
 *    repaid. Principal is repayable "before the expiry of thirty-six months
 *    from the first day of the month following the month in which the loan
 *    was sanctioned". If not repaid, or repaid only in part, within thirty-six
 *    months, interest on the outstanding loan is "six per cent per annum
 *    instead of at one per cent per annum" from the first month.
 *    The loan is paid out of the account and repayments are credited back, so
 *    the borrowed amount also stops earning PPF interest while it is out.
 *  - Withdrawal: "any time after the expiry of five years from the end of the
 *    year in which the PPF account was opened" -> financial year 7 onwards,
 *    "an amount not exceeding fifty per cent of the amount that stood to his
 *    credit at the end of the fourth year immediately preceding the year of
 *    withdrawal or at the end of the preceding year, whichever is lower".
 *    Once a year; any outstanding loan and interest must be repaid first.
 */

export const PPF_LOAN_WITHDRAWAL_RULES = {
  scheme: "Public Provident Fund Scheme, 2019 (G.S.R. 915(E), 12 December 2019)",
  /** First and last financial year (year 1 = opening year) in which a loan may be taken. */
  loanFirstYear: 3,
  loanLastYear: 6,
  /** Loan limit as a share of the balance at the end of the second preceding year. */
  loanLimitShare: 0.25,
  /** Years back for the loan reference balance. */
  loanReferenceLag: 2,
  /** Interest on the loan, % a year of the principal, when repaid within the period below. */
  loanInterestPercent: 1,
  /** Interest, % a year, when the loan is not fully repaid within the period below. */
  loanPenalInterestPercent: 6,
  loanRepaymentMonths: 36,
  /** First financial year (year 1 = opening year) in which a partial withdrawal may be made. */
  withdrawalFirstYear: 7,
  /** Withdrawal limit as a share of the lower of the two reference balances. */
  withdrawalLimitShare: 0.5,
  /** The two reference balances: end of the fourth preceding year and end of the preceding year. */
  withdrawalLagLong: 4,
  withdrawalLagShort: 1,
  /** Account matures after 15 years from the end of the opening year, i.e. at the end of year 16. */
  maturityYear: 16,
  sources: [
    {
      label: "Bank of Baroda (a PPF agency bank), quoting the PPF Scheme, 2019 on loans and loan interest",
      url: "https://bankofbaroda.bank.in/banking-mantra/investment/articles/how-to-avail-loan-against-your-ppf-account",
      asOf: "2026-10-21",
    },
    {
      label: "Bank of Baroda (a PPF agency bank), quoting the PPF Scheme, 2019 on partial withdrawals",
      url: "https://bankofbaroda.bank.in/banking-mantra/investment/articles/ppf-withdrawal-rules-and-premature-closure",
      asOf: "2026-10-21",
    },
    {
      label: "State Bank of India (a PPF agency bank): FAQ Public Provident Fund, answers 20, 21, 24, 25 and 53",
      url: "https://sbi.bank.in/web/faq-s/faq-public-provident-fund",
      asOf: "2026-10-21",
    },
  ],
} as const;
