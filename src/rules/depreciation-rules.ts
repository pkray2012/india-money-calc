/**
 * Income-tax depreciation rates and the half-rate rule, from the Income-tax
 * Rules, 2026 (G.S.R. 198(E), CBDT, 20 March 2026, made under the
 * Income-tax Act, 2025), as hosted by the Income Tax Department on
 * incometax.gov.in. Checked 2026-10-21.
 *
 *  - Rule 25(1): depreciation under section 33(3) on a block of assets is
 *    "calculated at the percentages specified in the column (3)" of the Table
 *    in Appendix I "on the written down value of such block of assets".
 *  - Appendix I, Part A (selected rows): I(1) residential buildings 5%;
 *    I(2) other buildings 10%; II furniture and fittings 10%; III(1)
 *    machinery and plant (general) 15%; III(2)(i) motor cars, other than
 *    those run on hire, 15%; III(5) computers including computer software
 *    40%. Part B: know-how, patents, copyrights, trademarks, licences,
 *    franchises 25%.
 *  - Form No. 26 (audit report under section 63), item 36, splits additions
 *    into those "for a period of 180 days or more in the tax year"
 *    (depreciation "at full rate") and those "for a period of less than 180
 *    days" (depreciation "at half rate").
 *
 * Section 33 of the Income-tax Act, 2025 itself (where the half-rate rule
 * sits) could not be fetched: incometaxindia.gov.in refused access. The rule
 * above is taken from the official Rules and form only.
 *
 * Companies Act, 2013 Schedule II useful lives are NOT included: mca.gov.in
 * could not be reached, so straight-line useful life is entered by the user.
 */
export interface DepreciationPreset {
  id: string;
  label: string;
  /** Rate on written down value, per cent. */
  wdvRate: number;
  /** Where the rate comes from in Appendix I. */
  entry: string;
}

export const INCOME_TAX_DEPRECIATION = {
  rules: "Income-tax Rules, 2026, rule 25 and Appendix I (G.S.R. 198(E), 20 March 2026)",
  act: "Income-tax Act, 2025, section 33",
  /** Form No. 26, item 36: additions used for less than this many days get half the rate. */
  halfRateBelowDays: 180,
  presets: [
    { id: "pm", label: "Machinery and plant (general)", wdvRate: 15, entry: "Appendix I, Part A, III(1)" },
    { id: "car", label: "Motor car (not run on hire)", wdvRate: 15, entry: "Appendix I, Part A, III(2)(i)" },
    { id: "computer", label: "Computers and software", wdvRate: 40, entry: "Appendix I, Part A, III(5)" },
    { id: "furniture", label: "Furniture and fittings", wdvRate: 10, entry: "Appendix I, Part A, II" },
    { id: "building", label: "Building (non-residential)", wdvRate: 10, entry: "Appendix I, Part A, I(2)" },
    { id: "residential", label: "Building (mainly residential)", wdvRate: 5, entry: "Appendix I, Part A, I(1)" },
    { id: "intangible", label: "Patents, copyrights, licences", wdvRate: 25, entry: "Appendix I, Part B" },
  ] as DepreciationPreset[],
  source: {
    label: "Income-tax Rules, 2026 (G.S.R. 198(E), 20 March 2026): rule 25, Appendix I and Form No. 26",
    url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/En-Notified-IT-Rules-2026-20-03-2026.pdf",
    asOf: "2026-10-21",
  },
} as const;
