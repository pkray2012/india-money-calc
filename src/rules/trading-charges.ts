/**
 * Statutory charges on an equity trade on an Indian stock exchange.
 *
 * Every figure below was read on 2026-10-21 from an official document that
 * was actually fetched (Union Budget documents on indiabudget.gov.in, SEBI
 * regulations on sebi.gov.in, CBIC GST rate notification on cbic-gst.gov.in).
 *
 * NOT hard-coded, because no official page could be fetched for them:
 *  - Exchange transaction charges (NSE / BSE) and the IPFT charge. nseindia.com
 *    and bseindia.com could not be reached from the build environment, so the
 *    calculator asks for the rate as a user input (₹ per lakh of turnover).
 *  - DP (depository) charges on a delivery sale, which also vary by broker.
 */

const AS_OF = "2026-10-21";

export type TradeSegment = "delivery" | "intraday" | "futures" | "options";

export interface ChargeSource {
  label: string;
  url: string;
  asOf: string;
}

/**
 * Securities transaction tax, section 98 of the Finance (No. 2) Act, 2004.
 * Rates are a percentage of the traded value; for options, of the premium.
 */
export const STT = {
  act: "Finance (No. 2) Act, 2004, section 98 (Chapter VII)",
  /** Delivery purchase and delivery sale of equity shares: 0.1% each, buyer and seller. From 1 July 2012. */
  delivery: { buyPercent: 0.1, sellPercent: 0.1, since: "2012-07-01" },
  /** Sale of equity shares not settled by delivery (intraday): 0.025%, seller. From 1 June 2006. */
  intraday: { buyPercent: 0, sellPercent: 0.025, since: "2006-06-01" },
  /** Sale of futures in securities: 0.05% of the traded price, seller. Finance Act 2026, from 1 April 2026 (was 0.02%). */
  futures: { buyPercent: 0, sellPercent: 0.05, since: "2026-04-01", previousSellPercent: 0.02 },
  /** Sale of an option in securities: 0.15% of the premium, seller. Finance Act 2026, from 1 April 2026 (was 0.1%). */
  options: { buyPercent: 0, sellPercent: 0.15, since: "2026-04-01", previousSellPercent: 0.1 },
  /**
   * Sale of an option that is exercised: 0.15% of the intrinsic price, purchaser. From 1 April 2026
   * (was 0.125%), Finance Bill, 2026, clause 143, amending section 98 of the Finance (No. 2) Act, 2004.
   */
  optionExercisedPercent: 0.15,
  optionExercisedPreviousPercent: 0.125,
  optionExercisedSince: "2026-04-01",
  sources: [
    {
      label:
        "Finance Bill, 2026, clause 143 and Memorandum (STT on options 0.1% to 0.15%, exercised options 0.125% to 0.15%, futures 0.02% to 0.05%, from 1 April 2026)",
      url: "https://www.indiabudget.gov.in/doc/memo.pdf",
      asOf: AS_OF,
    },
    {
      label: "Finance Bill, 2026 (as introduced), Part II: amendment of section 98 of the Finance (No. 2) Act, 2004",
      url: "https://www.indiabudget.gov.in/doc/Finance_Bill.pdf",
      asOf: AS_OF,
    },
    {
      label: "Memorandum to the Finance Bill, 2012: STT on delivery purchase and sale cut to 0.1% from 1 July 2012",
      url: "https://www.indiabudget.gov.in/budget2012-2013/ub2012-13/mem/mem1.pdf",
      asOf: AS_OF,
    },
    {
      label: "Memorandum to the Finance Bill, 2006: STT on non-delivery sale of equity shares set at 0.025% from 1 June 2006",
      url: "https://www.indiabudget.gov.in/budget_archive/ub2006-07/mem/mem1.pdf",
      asOf: AS_OF,
    },
  ] satisfies ChargeSource[],
} as const;

/**
 * Stamp duty on securities, Indian Stamp Act, 1899, Schedule I, Article 56A
 * (inserted by the Finance Act, 2019). Collected by the exchange or clearing
 * corporation from the BUYER (section 9A(1)(a)), on the market value; for
 * options, on the premium paid by the buyer (proviso to section 21).
 */
export const STAMP_DUTY = {
  act: "Indian Stamp Act, 1899, Schedule I, Article 56A (Finance Act, 2019); section 9A",
  payableBy: "buyer" as const,
  deliveryPercent: 0.015,
  intradayPercent: 0.003,
  futuresPercent: 0.002,
  optionsPercent: 0.003,
  source: {
    label:
      "Finance Bill, 2019, Part III: amendments to the Indian Stamp Act, 1899 (section 9A and Schedule I, Article 56A rates)",
    url: "https://www.indiabudget.gov.in/budget2019-20(I)/ub2019-20/fb/bill.pdf",
    asOf: AS_OF,
  } satisfies ChargeSource,
} as const;

/**
 * SEBI turnover fee: 0.00010% of turnover (₹10 per crore) for the cash and
 * equity derivatives segments; for options, turnover is the premium traded.
 * SEBI (Stock Brokers) Regulations, 2026, regulation 41(1). The fee is levied
 * on the broker, who normally passes it on to the client.
 */
export const SEBI_TURNOVER_FEE = {
  rupeesPerCrore: 10,
  percentOfTurnover: 0.0001,
  source: {
    label: "SEBI (Stock Brokers) Regulations, 2026, regulation 41(1): fee of 0.00010% of turnover (₹10 per crore)",
    url: "https://www.sebi.gov.in/sebi_data/attachdocs/jan-2026/1767852346757.pdf",
    asOf: AS_OF,
  } satisfies ChargeSource,
} as const;

/**
 * GST on brokerage and other financial and related services (heading 9971,
 * entry 15(v) of Notification 11/2017-Central Tax (Rate)): 9% CGST + 9% SGST,
 * or 18% IGST. Charged on brokerage, exchange transaction charges and the SEBI fee.
 */
export const GST_ON_BROKING = {
  ratePercent: 18,
  source: {
    label: "CBIC Notification No. 11/2017-Central Tax (Rate), entry 15(v): financial and related services, 9% CGST (18% with SGST)",
    url: "https://cbic-gst.gov.in/hindi/pdf/central-tax-rate/Notification11-CGST.pdf",
    asOf: AS_OF,
  } satisfies ChargeSource,
} as const;

/** All sources, for the calculator page's source list. */
export const TRADING_CHARGE_SOURCES: ChargeSource[] = [
  ...STT.sources,
  STAMP_DUTY.source,
  SEBI_TURNOVER_FEE.source,
  GST_ON_BROKING.source,
];

/** STT percentages for a segment, as [buy side, sell side]. */
export function sttPercents(segment: TradeSegment): { buy: number; sell: number } {
  const s = STT[segment];
  return { buy: s.buyPercent, sell: s.sellPercent };
}

/** Stamp duty percentage (buyer side) for a segment. */
export function stampDutyPercent(segment: TradeSegment): number {
  switch (segment) {
    case "delivery":
      return STAMP_DUTY.deliveryPercent;
    case "intraday":
      return STAMP_DUTY.intradayPercent;
    case "futures":
      return STAMP_DUTY.futuresPercent;
    case "options":
      return STAMP_DUTY.optionsPercent;
  }
}
