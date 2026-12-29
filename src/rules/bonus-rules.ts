/**
 * Statutory bonus under Chapter IV (sections 26 to 29) of the Code on Wages,
 * 2019 (29 of 2019), which replaced the Payment of Bonus Act, 1965 when the
 * labour codes took effect on 21 November 2025.
 *
 * Read from official copies on labour.gov.in (checked 2026-10-21):
 *  - Code on Wages, 2019, s.26(1): every employee "drawing wages not
 *    exceeding such amount per mensem, as determined by notification, by the
 *    appropriate Government" who "has put in at least thirty days work in an
 *    accounting year" gets "an annual minimum bonus calculated at the rate of
 *    eight and one-third per cent. of the wages earned by the employee or one
 *    hundred rupees, whichever is higher".
 *  - s.26(2): where wages exceed the notified amount, bonus is "calculated as
 *    if his wage were such amount ... or the minimum wage fixed by the
 *    appropriate Government, whichever is higher".
 *  - s.26(3) and (5): bonus out of allocable surplus, or by agreement on
 *    productivity, is capped at "twenty per cent. of such wages".
 *  - s.27: the minimum bonus is reduced proportionately for an employee who
 *    has not worked all the working days of the year.
 *  - s.2(a): "accounting year" is the year starting on 1 April.
 *  - S.O. 4710(E), 25 August 2026, under s.26(2) (Central Government): the
 *    calculation ceiling is seven thousand rupees per mensem or the minimum
 *    wage fixed by the Central Government, whichever is higher, deemed in
 *    force from 21 November 2025.
 *  - MoLE Compliance Handbook for Employers (Central sphere), para 3.6:
 *    30 days' work; minimum 8.33%, maximum 20% of wages earned.
 *
 * NOT hard-coded: the eligibility wage limit under s.26(1) for the Code. It
 * is reported to be ₹21,000 a month (S.O. 4711(E)), but the official gazette
 * copy could not be fetched, so the calculator asks for it. ₹21,000 was the
 * limit in the repealed Payment of Bonus Act (s.2(13) as amended by the
 * Payment of Bonus (Amendment) Act, 2015), which is the only figure cited
 * here and is labelled as the old Act's limit.
 *
 * The minimum wage used in the calculation ceiling is set per employment and
 * area by the appropriate Government and is entered by the user.
 */
export const BONUS_RULES = {
  act: "Code on Wages, 2019 (Chapter IV, sections 26 to 29)",
  previousAct: "Payment of Bonus Act, 1965",
  inForceFrom: "2025-11-21",
  /** s.26(1): eight and one-third per cent. */
  minPercent: 25 / 3,
  /** Shown to readers; the maths uses minPercent. */
  minPercentLabel: "8.33%",
  /** s.26(1): or one hundred rupees, whichever is higher (for a full year). */
  minAmountPerYear: 100,
  /** s.26(3) and s.26(5). */
  maxPercent: 20,
  /** s.26(1): at least thirty days' work in the accounting year. */
  minDaysWorked: 30,
  /** S.O. 4710(E): calculation ceiling, ₹ per month (Central sphere), or the minimum wage if higher. */
  calculationCeilingMonthly: 7000,
  calculationCeilingNotification: "S.O. 4710(E), 25 August 2026, deemed in force from 21 November 2025",
  /**
   * Eligibility limit in the repealed Payment of Bonus Act, 1965, s.2(13) as
   * amended in 2015. Used only as an editable starting value, labelled as the
   * old Act's figure; not stated as the Code's limit.
   */
  oldActEligibilityLimitMonthly: 21000,
  sources: [
    {
      label: "Code on Wages, 2019 (29 of 2019), sections 2, 26 and 27, Ministry of Labour and Employment",
      url: "https://www.labour.gov.in/static/uploads/2025/06/c328da14bbb15fc4ad571dc33e7a4ab3.pdf",
      asOf: "2026-10-21",
    },
    {
      label: "S.O. 4710(E), 25 August 2026: bonus calculation ceiling under section 26(2), Code on Wages, 2019",
      url: "https://www.labour.gov.in/static/uploads/2026/09/3977906b27b1b53b9b98c245091b0726.pdf",
      asOf: "2026-10-21",
    },
    {
      label: "Compliance Handbook for Employers under the Four Labour Codes (Central sphere), para 3.6, MoLE",
      url: "https://www.labour.gov.in/static/uploads/2026/02/83978455025732b99b0165def80ab171.pdf",
      asOf: "2026-10-21",
    },
    {
      label: "FAQs on Labour Codes, MoLE: codes in force w.e.f. 21 November 2025",
      url: "https://www.labour.gov.in/static/uploads/2026/01/de4758d5bfeffc456d7de97a801891b0.pdf",
      asOf: "2026-10-21",
    },
    {
      label: "Payment of Bonus (Amendment) Act, 2015: old eligibility limit of ₹21,000 a month",
      url: "https://www.labour.gov.in/static/uploads/2025/06/c47b3b4a1390d211cf63f144f8aa6e7f.pdf",
      asOf: "2026-10-21",
    },
  ],
} as const;
