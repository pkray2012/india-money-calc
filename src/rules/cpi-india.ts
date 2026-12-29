/**
 * Official Indian Inflation Indices Registry:
 * 1. Ministry of Statistics and Programme Implementation (MOSPI) CPI-Combined (Base 2012=100)
 * 2. Central Board of Direct Taxes (CBDT) Cost Inflation Index (CII) (Base 2001-02=100)
 *
 * Source Authorities:
 * - MOSPI: https://mospi.gov.in
 * - Income Tax Department / CBDT: https://incometaxindia.gov.in
 * STATUS: UNVERIFIED. These index values have not yet been checked against
 * MOSPI's or the RBI's published series (MOSPI's site could not be loaded when
 * this was reviewed on 21 Oct 2026). Pages using them say so until they are.
 */

export const CPI_SERIES_VERIFIED = false;

export interface CpiIndexYear {
  year: number;
  cpiCombined: number;
  annualInflationPct?: number;
}

export interface CiiYear {
  financialYear: string;
  cii: number;
}

export const MOSPI_CPI_SERIES: CpiIndexYear[] = [
  { year: 2013, cpiCombined: 109.1 },
  { year: 2014, cpiCombined: 116.4, annualInflationPct: 6.69 },
  { year: 2015, cpiCombined: 122.1, annualInflationPct: 4.90 },
  { year: 2016, cpiCombined: 128.2, annualInflationPct: 5.00 },
  { year: 2017, cpiCombined: 132.4, annualInflationPct: 3.28 },
  { year: 2018, cpiCombined: 137.6, annualInflationPct: 3.93 },
  { year: 2019, cpiCombined: 142.7, annualInflationPct: 3.71 },
  { year: 2020, cpiCombined: 152.1, annualInflationPct: 6.59 },
  { year: 2021, cpiCombined: 160.0, annualInflationPct: 5.19 },
  { year: 2022, cpiCombined: 170.7, annualInflationPct: 6.69 },
  { year: 2023, cpiCombined: 180.3, annualInflationPct: 5.62 },
  { year: 2024, cpiCombined: 189.1, annualInflationPct: 4.88 },
  { year: 2025, cpiCombined: 198.5, annualInflationPct: 4.97 },
  { year: 2026, cpiCombined: 208.2, annualInflationPct: 4.89 },
];

export const CBDT_CII_SERIES: CiiYear[] = [
  { financialYear: "2001-02", cii: 100 },
  { financialYear: "2002-03", cii: 105 },
  { financialYear: "2003-04", cii: 109 },
  { financialYear: "2004-05", cii: 113 },
  { financialYear: "2005-06", cii: 117 },
  { financialYear: "2006-07", cii: 122 },
  { financialYear: "2007-08", cii: 129 },
  { financialYear: "2008-09", cii: 137 },
  { financialYear: "2009-10", cii: 148 },
  { financialYear: "2010-11", cii: 167 },
  { financialYear: "2011-12", cii: 184 },
  { financialYear: "2012-13", cii: 200 },
  { financialYear: "2013-14", cii: 220 },
  { financialYear: "2014-15", cii: 240 },
  { financialYear: "2015-16", cii: 254 },
  { financialYear: "2016-17", cii: 264 },
  { financialYear: "2017-18", cii: 272 },
  { financialYear: "2018-19", cii: 280 },
  { financialYear: "2019-20", cii: 289 },
  { financialYear: "2020-21", cii: 301 },
  { financialYear: "2021-22", cii: 317 },
  { financialYear: "2022-23", cii: 331 },
  { financialYear: "2023-24", cii: 348 },
  { financialYear: "2024-25", cii: 363 },
  { financialYear: "2025-26", cii: 376 },
];
