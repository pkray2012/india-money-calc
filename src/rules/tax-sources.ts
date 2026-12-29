import type { SourceRef } from "../types/source.js";
import { CENTRAL_RATES } from "./rates.js";

/**
 * Official sources shared by the tax, salary and deposit calculators. Each is
 * the same document, with the same check date, already cited by the rule data
 * these calculators use.
 */
export const INCOME_TAX_ACT_2025: SourceRef = {
  label: "Income Tax Department e-filing portal: Income-tax Act, 2025",
  url: "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/objective-and-scope-new-act",
  asOf: "2026-10-21",
};

export const INCOME_TAX_RULES_2026: SourceRef = {
  label: "Income-tax Rules, 2026 (G.S.R. 198(E), Notification No. 22/2026, 20 March 2026)",
  url: "https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/En-Notified-IT-Rules-2026-20-03-2026.pdf",
  asOf: "2026-10-21",
};

export const DICGC_GUIDE: SourceRef = {
  label: "DICGC - A Guide to Deposit Insurance",
  url: "https://www.dicgc.org.in/guide-to-deposit-insurance",
  asOf: "2026-10-21",
};

export const EPFO_RATES: SourceRef = {
  label: `${CENTRAL_RATES.epfInterestRate.sourceAuthority}: EPF interest rate and EPS wage ceiling`,
  url: CENTRAL_RATES.epfInterestRate.sourceUrl,
  asOf: CENTRAL_RATES.epfInterestRate.verifiedOn,
};
