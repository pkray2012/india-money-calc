/**
 * State-wise stamp duty and registration fee on buying a residential
 * property (a sale deed / conveyance).
 *
 * Every figure here comes from the state's own registration, IGR or revenue
 * department page or PDF, or an official Act (each record's `sources`), never
 * from news sites, aggregators, bank blogs or memory. Most state sites cannot
 * be reached from the build environment, so `readBy` says how each source was
 * read: "owner" (the maintainer opened the official page on 2026-10-22),
 * "site" (opened from the official file itself during research), or
 * "brief" (the figure comes from a research brief citing that official URL).
 * A record is `verified` only when the maintainer or the research confirmed
 * the official page or Act; otherwise show "Source: <url>" beside the figure.
 *
 * Each part of the charge is kept separately: stamp duty, transfer duty,
 * additional duty, cess and registration fee. A part is `null` when its rate
 * could not be confirmed on an official page; the calculator then asks the
 * user for that rate ("enter your rate") and never assumes 0. Rates for
 * women are kept per ownership type (sole woman, all women, mixed); a joint
 * rate is never averaged.
 *
 * Rates are percentages of the value the duty is charged on: the higher of
 * the agreement value and the government guideline / circle / market value.
 */

/** Who the buyers are. "mixed" = at least one woman and at least one man. */
export type Ownership = "man" | "sole-woman" | "all-women" | "mixed";

export const OWNERSHIPS: readonly Ownership[] = ["man", "sole-woman", "all-women", "mixed"];

export const OWNERSHIP_LABEL: Record<Ownership, string> = {
  man: "Man (or men)",
  "sole-woman": "One woman",
  "all-women": "Women only (two or more)",
  mixed: "Women and men together",
};

/** A percentage, or null when it is not verified and the user must enter it. */
export type Rate = number | null;

export interface StampDutySource {
  label: string;
  url: string;
  /** ISO date the page was read. */
  checked: string;
  /** Who read it: the maintainer in a browser, research from the official file itself, or a research brief. */
  readBy: "owner" | "site" | "brief";
}

export interface StampDutyContext {
  location: string;
  ownership: Ownership;
  /** The value the duty is charged on, rupees. */
  value: number;
}

export interface StampDutyStateRecord {
  /** Stable id used in the URL, e.g. "maharashtra". */
  id: string;
  name: string;
  /** Location types that change the rates; one entry when they do not. */
  locations: { id: string; label: string }[];
  /** Stamp duty, percent. */
  stampDuty: (c: StampDutyContext) => Rate;
  /** What the stamp duty figure includes, when the state's page says. */
  stampDutyNote?: string;
  /**
   * A second duty that depends on the area, where the state lists it as a
   * separate charge: Telangana's transfer duty, Uttar Pradesh's development
   * duty.
   */
  areaDuty?: { label: string; rate: (c: StampDutyContext) => Rate };
  /** Additional duty above a value threshold (e.g. West Bengal above ₹1 crore). */
  additionalDuty?: { label: string; aboveValue: number; percent: number };
  /**
   * A cess or surcharge that exists but whose rate or reach is not verified:
   * the user says whether it applies to them and enters its rate.
   */
  optionalCess?: { label: string; note: string };
  registration: {
    percent: (c: StampDutyContext) => Rate;
    /** Rupee cap, null when the page states none. */
    cap: number | null;
    /** Rupee minimum, if the page states one. */
    min?: number;
    /** Fixed charge added to the fee, e.g. Delhi's ₹100 pasting charge. */
    fixed?: { label: string; amount: number };
    /**
     * Highest value the fee was checked at when the page does not state the
     * rule for larger values; above it the user enters the fee rate.
     */
    verifiedUpTo?: number;
  };
  /** Concessions and rules shown as notes, not built into the figures. */
  notes: string[];
  /** The notification behind the current rates, with its own date. */
  notification?: { ref: string; date: string | null; url?: string };
  /** ISO date the current rates took effect; null when not verified. */
  effectiveFrom: string | null;
  sources: StampDutySource[];
  /** True when the maintainer or the research confirmed the official page or Act. */
  verified: boolean;
}

const READ_ON = "2026-10-22";
const isWoman = (o: Ownership) => o === "sole-woman" || o === "all-women";
const ALL_AREAS = [{ id: "all", label: "Anywhere in the state" }];

export const STAMP_DUTY_STATES: StampDutyStateRecord[] = [
  {
    id: "maharashtra",
    name: "Maharashtra",
    locations: [
      { id: "corporation", label: "Municipal Corporation or other urban area" },
      { id: "council", label: "Municipal Council, Nagar Panchayat or MMRDA rural area" },
      { id: "gram-panchayat", label: "Other Gram Panchayat area" },
    ],
    // Article 25(b): 5% in corporation, council / nagar panchayat / MMRDA rural
    // areas, 4% in other gram panchayat areas; women buying a residential unit
    // pay 1 percentage point less (from 1.4.2021). The rate for a woman and a
    // man buying together is not stated, so the user enters it.
    stampDuty: ({ location, ownership }) => {
      const base = location === "gram-panchayat" ? 4 : 5;
      if (ownership === "mixed") return null;
      return isWoman(ownership) ? base - 1 : base;
    },
    optionalCess: {
      label: "Metro cess",
      note:
        "Maharashtra has notified a metro cess for Mumbai (01/03/2017), Pune (10/05/2018) and Thane (31/07/2019). Those notifications are scanned images we could not read, so the rate and the areas it covers are not verified. If your area has it, enter its rate.",
    },
    registration: { percent: () => 1, cap: 30000 },
    notes: [
      "Registration fee: ₹100 plus ₹10 per ₹1,000 above ₹10,000 (1% of the value), at most ₹30,000.",
      "Women: 1 percentage point less stamp duty on a residential unit bought by women, from 1 April 2021 (order dated 31 March 2021). For a woman and a man buying together, ask the Sub-Registrar for the rate.",
      "Areas as the Act defines them: 5% within a Municipal Corporation, a cantonment annexed to it or any other urban area; 5% within a Municipal Council, Nagar Panchayat or annexed cantonment, an MMRDA rural area or an Influence Area; 4% in other Gram Panchayat areas. The 5% and 4% council and Gram Panchayat rates were set by Maharashtra Act 59 of 2017 (in force from 7 September 2017).",
    ],
    notification: { ref: "Maharashtra Stamp Act, Schedule I, Article 25(b)", date: null },
    effectiveFrom: null,
    verified: true,
    sources: [
      {
        label: "IGR Maharashtra: Schedule I of the Maharashtra Stamp Act (master copy, modified up to 13 July 2026)",
        url: "https://igrmaharashtra.gov.in/pdf/documents/MASTER%20COPY%20OF%20SCHEDULE%20I%20%20II%20%20OF%20%20MSA%20%20PDF%20dt.31.07.2026.pdf",
        checked: READ_ON,
        readBy: "owner",
      },
      {
        label: "IGR Maharashtra: registration fee table",
        url: "https://igrmaharashtra.gov.in/pdf/documents/Registration%20fee%20table.pdf",
        checked: READ_ON,
        readBy: "owner",
      },
      {
        label: "The Maharashtra Stamp Act, Schedule I Article 25(b) (Law and Judiciary Department, text as on 1 January 2022)",
        url: "https://cdnbbsr.s3waas.gov.in/s36a4cbdaedcbda0fa8ddc7ea32073c475/uploads/2025/02/20250209640676813.pdf",
        checked: READ_ON,
        readBy: "site",
      },
    ],
  },
  {
    id: "karnataka",
    name: "Karnataka",
    locations: ALL_AREAS,
    // Only the registration fee is verified; the stamp duty (with any
    // surcharge and cess) is entered by the user.
    stampDuty: () => null,
    stampDutyNote: "Include any surcharge and cess Karnataka adds to the stamp duty.",
    registration: { percent: () => 2, cap: null },
    notes: [
      "Registration fee raised from 1% to 2% (₹20 per ₹1,000) by notification RD/46/MNMU/2025, in effect from 31 August 2025. The notification states no cap.",
      "Karnataka's stamp duty is not verified yet: enter the current rate from igr.karnataka.gov.in.",
    ],
    notification: {
      ref: "RD/46/MNMU/2025 (registration fee)",
      date: "2025-08-29",
      url: "https://igr.karnataka.gov.in/storage/pdf-files/RegistrationFee.pdf",
    },
    effectiveFrom: "2025-08-31",
    verified: false,
    sources: [
      {
        label: "IGR Karnataka: registration fee notification",
        url: "https://igr.karnataka.gov.in/storage/pdf-files/RegistrationFee.pdf",
        checked: READ_ON,
        readBy: "brief",
      },
    ],
  },
  {
    id: "delhi",
    name: "Delhi",
    locations: ALL_AREAS,
    // The revenue department's page: 6% for a male buyer, 4% for a female
    // buyer, transfer duty included. For a woman and a man buying together the
    // Stamp Act gives the woman's share the lower stamp duty, but the split of
    // the transfer duty is not stated, so the user enters the rate.
    stampDuty: ({ ownership }) => (ownership === "mixed" ? null : isWoman(ownership) ? 4 : 6),
    stampDutyNote: "Includes the municipal transfer duty.",
    registration: {
      percent: () => 1,
      cap: null,
      fixed: { label: "pasting charge", amount: 100 },
    },
    notes: [
      "Check with the Sub-Registrar for properties above ₹25 lakh.",
      "For a woman and a man buying together, the Indian Stamp (Delhi Amendment) Act, 2007 applies the women's lower stamp duty only to the share the woman holds; how the transfer duty is split is not stated. Enter the combined rate the Sub-Registrar gives you.",
    ],
    effectiveFrom: null,
    verified: true,
    sources: [
      {
        label: "Revenue Department, Delhi: property registration",
        url: "https://revenue.delhi.gov.in/revenue/property-registration",
        checked: READ_ON,
        readBy: "owner",
      },
      {
        label: "Indian Stamp (Delhi Amendment) Act, 2007, Schedule 1-A Article 23 (India Code)",
        url: "https://indiacode.gov.in/handle/123456789/551310",
        checked: READ_ON,
        readBy: "site",
      },
    ],
  },
  {
    id: "tamil-nadu",
    name: "Tamil Nadu",
    locations: ALL_AREAS,
    stampDuty: () => 7,
    registration: {
      // G.O. Ms. No. 77: 1 percentage point less when every buyer is a woman
      // and the property is worth ₹10 lakh or less.
      percent: ({ ownership, value }) => (isWoman(ownership) && value <= 1000000 ? 1 : 2),
      cap: null,
    },
    notes: [
      "Women: the registration fee is 1% instead of 2% when every buyer is a woman and the property is worth ₹10 lakh or less (G.O. Ms. No. 77 dated 29 March 2025). The gazette text gives no start date.",
      "Stamp duty and registration fee are charged on the market value.",
    ],
    notification: {
      ref: "G.O. Ms. No. 77 (women's registration fee), Gazette Extraordinary No. 147",
      date: "2025-03-29",
      url: "https://stationeryprinting.tn.gov.in/extraordinary/2025/147_Ex_II_2_2025.pdf",
    },
    effectiveFrom: null,
    verified: false,
    sources: [
      {
        label: "TNREGINET (Registration Department, Tamil Nadu): Duty and Fees",
        url: "https://tnreginet.gov.in/portal/webHP",
        checked: READ_ON,
        readBy: "brief",
      },
      {
        label: "Tamil Nadu Government Gazette Extraordinary No. 147 (G.O. Ms. No. 77)",
        url: "https://stationeryprinting.tn.gov.in/extraordinary/2025/147_Ex_II_2_2025.pdf",
        checked: READ_ON,
        readBy: "brief",
      },
    ],
  },
  {
    id: "telangana",
    name: "Telangana",
    locations: [
      { id: "other", label: "Municipal and other areas" },
      { id: "gram-panchayat", label: "Gram Panchayat area" },
    ],
    stampDuty: () => 5.5,
    areaDuty: { label: "Transfer duty", rate: ({ location }) => (location === "gram-panchayat" ? 0 : 1.5) },
    registration: {
      percent: ({ location }) => (location === "gram-panchayat" ? 2 : 0.5),
      cap: null,
    },
    notes: [
      "Charged on the market value or the consideration, whichever is higher. The total is 7.5% in both kinds of area.",
      "The source lists no separate rate for women buyers.",
    ],
    notification: { ref: "G.O.Ms.No.59", date: "2021-07-20" },
    effectiveFrom: null,
    verified: false,
    sources: [
      {
        label: "Registration and Stamps Department, Telangana: ready reckoner",
        url: "https://registration.telangana.gov.in/readyReckoner.htm",
        checked: READ_ON,
        readBy: "brief",
      },
    ],
  },
  {
    id: "uttar-pradesh",
    name: "Uttar Pradesh",
    locations: [
      { id: "development", label: "Notified development area (see the note below)" },
      { id: "other", label: "Other areas" },
    ],
    // Sale deed: Rs 50 per thousand (5%) on the consideration or the value,
    // whichever is higher. In areas notified under the UP Urban Planning and
    // Development Act 1973, the UP Avas Evam Vikas Parishad Act 1965 or the UP
    // Town Improvement Act 1919, a further Rs 20 per thousand (2%) is payable.
    stampDuty: () => 5,
    areaDuty: { label: "Development stamp duty", rate: ({ location }) => (location === "development" ? 2 : 0) },
    registration: { percent: () => 1, cap: null, verifiedUpTo: 15000000 },
    notes: [
      "Stamp duty is 5% on the consideration or the value, whichever is higher. In areas notified under the UP Urban Planning and Development Act 1973, the UP Avas Evam Vikas Parishad Act 1965 or the UP Town Improvement Act 1919, a further 2% development stamp duty is payable; check whether your area is notified.",
      "Registration fee: 1% of the consideration or the value, whichever is higher (notification 02/2020/127/94-Sta.Ni.-2-2020-700(747)/2017 dated 13 February 2020). No cap was seen up to ₹1.5 crore; above that, enter the fee rate yourself.",
      "Women: a 1 percentage point stamp duty concession for property up to ₹1 crore (notification 13/2025/914/94-2-2025-700(76)/2024 dated 29 July 2025, official order linked in the sources). It is not applied in this calculator yet: how it works for joint buyers is not confirmed.",
    ],
    notification: {
      ref: "02/2020/127/94-Sta.Ni.-2-2020-700(747)/2017 (registration fee)",
      date: "2020-02-13",
      url: "https://igrsup.gov.in/prernadoc/menu_home/info/info_doc6.pdf",
    },
    effectiveFrom: null,
    verified: true,
    sources: [
      {
        label: "IGRSUP (Stamp and Registration Department, Uttar Pradesh): e-Calculator",
        url: "https://igrsup.gov.in/",
        checked: READ_ON,
        readBy: "owner",
      },
      {
        label: "IGRSUP: Ready Reckoner of stamp duty and fees (Article 23, conveyance)",
        url: "https://igrsup.gov.in/prernadoc/menu_home/info/newStampFeeDetailTable.pdf",
        checked: READ_ON,
        readBy: "site",
      },
      {
        label: "IGRSUP: stamp duty on sale deeds and the 2% development duty",
        url: "https://igrsup.gov.in/prernadoc/menu_home/info/info_doc4.pdf",
        checked: READ_ON,
        readBy: "site",
      },
      {
        label: "IGRSUP: registration fee (notification of 13 February 2020)",
        url: "https://igrsup.gov.in/prernadoc/menu_home/info/info_doc6.pdf",
        checked: READ_ON,
        readBy: "site",
      },
      {
        label: "IGRSUP: women's stamp duty concession order (29 July 2025)",
        url: "https://igrsup.gov.in/prernadoc/StampExamptionGO/Women%20Stamp%20Exemption%20GO.pdf",
        checked: READ_ON,
        readBy: "site",
      },
    ],
  },
  {
    id: "gujarat",
    name: "Gujarat",
    locations: ALL_AREAS,
    // The official calculator returned ₹49,000 on ₹10 lakh (Article 20(a)).
    stampDuty: () => 4.9,
    stampDutyNote:
      "3.5% stamp duty (Schedule I Article 20(a)) plus additional duty of 40% of that duty (section 3A), so 4.9% in all; nothing is added on top.",
    registration: { percent: () => 1, cap: null, verifiedUpTo: 10000000 },
    notes: [
      "Charged on the consideration or the market value (Jantri), whichever is greater.",
      "A registration fee exemption for women exists, but its eligibility rules are not verified, so it is not applied here.",
      "The registration fee was checked at 1% up to ₹1 crore; whether a cap applies above that is not verified, so above ₹1 crore enter the fee rate yourself.",
    ],
    effectiveFrom: null,
    verified: true,
    sources: [
      {
        label: "Garvi (Revenue Department, Gujarat): stamp duty calculator",
        url: "https://garvi.gujarat.gov.in/FrmStampDutyCalculation_New.aspx",
        checked: READ_ON,
        readBy: "owner",
      },
      {
        label: "Garvi (Revenue Department, Gujarat): registration fee calculator",
        url: "https://garvi.gujarat.gov.in/FrmRegistrationfeeCalculation_New.aspx",
        checked: READ_ON,
        readBy: "owner",
      },
      {
        label: "The Gujarat Stamp Act, 1958 (as modified up to 28 February 2026): Article 20(a) and section 3A",
        url: "https://revenuedepartment.gujarat.gov.in/downloads/TheGujaratStampAct1958_Asmodificationuptothe28thFebruary2026.pdf",
        checked: READ_ON,
        readBy: "site",
      },
    ],
  },
  {
    id: "west-bengal",
    name: "West Bengal",
    locations: [
      {
        id: "urban",
        label: "Municipal, corporation or notified area (incl. Kolkata, Howrah, New Town)",
      },
      { id: "panchayat", label: "Panchayat area" },
    ],
    stampDuty: ({ location }) => (location === "panchayat" ? 5 : 6),
    additionalDuty: { label: "Additional stamp duty (value above ₹1 crore)", aboveValue: 10000000, percent: 1 },
    registration: { percent: () => 1, cap: null, min: 50 },
    notes: [
      "6% applies in Kolkata or Howrah Improvement Act areas, municipal, corporation and notified areas and New Town blocks; 5% in Panchayat areas.",
      "Additional stamp duty of 1% applies in urban and rural areas when the market value is above ₹1 crore (from 1 February 2018).",
      "The earlier slab for properties up to ₹25 lakh was a temporary concession; it ended on 1 July 2024.",
      "The source lists no separate rate for women buyers.",
    ],
    effectiveFrom: null,
    verified: false,
    sources: [
      {
        label: "Directorate of Registrations and Stamp Revenue, West Bengal: stamp duty",
        url: "https://wbregistration.gov.in/Stamp_duty.aspx",
        checked: READ_ON,
        readBy: "brief",
      },
    ],
  },
];

/**
 * The eight biggest property markets. Coverage counts as complete only when
 * every one of them has a record whose stamp duty and registration fee are
 * both known (see `stampDutyMajorStatesComplete`).
 */
export const STAMP_DUTY_MAJOR_STATES = [
  "maharashtra",
  "karnataka",
  "delhi",
  "tamil-nadu",
  "telangana",
  "uttar-pradesh",
  "gujarat",
  "west-bengal",
] as const;

/** True when the record gives both rates for a man in its first location type. */
export function stampDutyStateComplete(record: StampDutyStateRecord): boolean {
  const c: StampDutyContext = { location: record.locations[0].id, ownership: "man", value: 5000000 };
  return record.stampDuty(c) !== null && record.registration.percent(c) !== null;
}

/** True when all of `STAMP_DUTY_MAJOR_STATES` have complete records. */
export function stampDutyMajorStatesComplete(states: StampDutyStateRecord[] = STAMP_DUTY_STATES): boolean {
  return STAMP_DUTY_MAJOR_STATES.every((id) => {
    const record = states.find((s) => s.id === id);
    return record ? stampDutyStateComplete(record) : false;
  });
}

export function stampDutyStateById(
  id: string,
  records: StampDutyStateRecord[] = STAMP_DUTY_STATES,
): StampDutyStateRecord | undefined {
  return records.find((r) => r.id === id);
}
