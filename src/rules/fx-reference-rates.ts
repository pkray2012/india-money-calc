/**
 * Rupee reference rates shown on the Reserve Bank of India's home page
 * (www.rbi.org.in, "Exchange Rates", source FBIL), as at 1.00 pm on
 * 21 October 2026. Used only as a starting value the reader is told to
 * replace with the day's rate; they are not a forecast.
 *
 * RBI shows reference rates for USD, GBP, EUR, JPY, AED and IDR only, so
 * there is no official reference figure here for CAD or AUD: those are left
 * for the reader to enter.
 */
export const FX_REFERENCE_RATES = {
  /** Rupees per 1 unit of the currency. */
  rates: {
    USD: 94.7145,
    GBP: 126.6835,
    EUR: 106.2839,
  } as Record<string, number>,
  asAtLabel: "1 pm, 21 October 2026",
  source: {
    label: "Reserve Bank of India: exchange rates (FBIL reference rates) on the RBI home page",
    url: "https://www.rbi.org.in/",
    asOf: "2026-10-21",
  },
} as const;
