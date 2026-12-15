/**
 * CBK adherence: where a Kenyan bank stands against the Central Bank of Kenya's
 * layered climate expectations, kept next to its IFRS S1 and S2 readiness.
 *
 * Three instruments, as the RMI workbook adds them:
 *  - the Guidance Note on Climate-Related Risk Management (October 2021),
 *  - the Kenya Green Finance Taxonomy, KGFT (April 2025),
 *  - the Climate Risk Disclosure Framework, CRDF (April 2025).
 *
 * Stored inside the respondent's workspace JSON, so it needs no new column.
 * Everything is optional and anything missing reads as "not started".
 *
 * The requirement wording is a working summary for planning, not the text of
 * the instruments. The cross references are for orientation only, so check
 * them against the standard and the circular before they go in a filing.
 *
 * No server imports: the dashboard and the API route share the same rules.
 */

/* -------------------------------------------------------------------------- */
/* statuses and scoring                                                       */
/* -------------------------------------------------------------------------- */

export const CBK_STATUSES = [
  { value: "not_started", label: "Not started", weight: 0 },
  { value: "in_progress", label: "In progress", weight: 0.25 },
  { value: "drafted", label: "Drafted", weight: 0.5 },
  { value: "reviewed", label: "Reviewed", weight: 0.75 },
  { value: "complete", label: "Complete", weight: 1 },
  { value: "na", label: "Not applicable", weight: null },
] as const;

export type CbkStatus = (typeof CBK_STATUSES)[number]["value"];

const STATUS_VALUES: string[] = CBK_STATUSES.map((s) => s.value);

export type Rag = "green" | "amber" | "red";

/** The thresholds the workbook uses: 80% and over is green, 40% and over amber. */
export const RAG_GREEN = 0.8;
export const RAG_AMBER = 0.4;

export const RAG_LABEL: Record<Rag, string> = {
  green: "Green",
  amber: "Amber",
  red: "Red",
};

export function ragFor(score: number): Rag {
  return score >= RAG_GREEN ? "green" : score >= RAG_AMBER ? "amber" : "red";
}

/* -------------------------------------------------------------------------- */
/* the requirements                                                           */
/* -------------------------------------------------------------------------- */

export type CbkInstrumentId = "guidance" | "kgft" | "crdf";

export const CBK_INSTRUMENTS: Record<
  CbkInstrumentId,
  { label: string; year: string; blurb: string }
> = {
  guidance: {
    label: "Climate risk guidance",
    year: "October 2021",
    blurb:
      "The foundation, built on the TCFD. Board oversight, strategy, risk management and disclosure, with a Board-approved implementation plan and quarterly progress reports to CBK.",
  },
  kgft: {
    label: "Kenya Green Finance Taxonomy",
    year: "April 2025",
    blurb:
      "A national classification of green and sustainable activities, with technical screening criteria, do no significant harm safeguards and minimum social safeguards.",
  },
  crdf: {
    label: "Climate Risk Disclosure Framework",
    year: "April 2025",
    blurb:
      "A structured disclosure framework for commercial banks, aligned with IFRS S2 and Basel Committee principles, from governance through to portfolio exposure.",
  },
};

/** Where on the dashboard the evidence for a requirement lives. */
export type CbkLink = "gaps" | "audit" | "climate" | "stakeholders";

export type CbkRequirement = {
  id: string;
  instrument: CbkInstrumentId;
  pillar: string;
  requirement: string;
  /** Orientation only: where it meets IFRS S1, S2 and the Basel principles. */
  alignment: string;
  cadence: string;
  /** Who usually owns it. A suggestion until the respondent types their own. */
  owner: string;
  link?: { tab: CbkLink; label: string };
};

export const CBK_REQUIREMENTS: CbkRequirement[] = [
  {
    id: "CBK-01",
    instrument: "guidance",
    pillar: "Governance",
    requirement:
      "Board and senior management oversee climate-related financial risk, with clear committee charters and climate built into decisions.",
    alignment: "IFRS S2 governance; TCFD governance",
    cadence: "Ongoing, reviewed each year",
    owner: "Company secretary",
    link: { tab: "gaps", label: "See governance gaps" },
  },
  {
    id: "CBK-02",
    instrument: "guidance",
    pillar: "Strategy and risk",
    requirement:
      "Physical risk (drought, floods, collateral) and transition risk are built into risk appetite, credit underwriting and enterprise risk management.",
    alignment: "IFRS S2 strategy and risk management; TCFD strategy and risk management",
    cadence: "Ongoing, reviewed each quarter",
    owner: "Chief risk officer",
    link: { tab: "gaps", label: "See risk gaps" },
  },
  {
    id: "CBK-03",
    instrument: "guidance",
    pillar: "Supervisory reporting",
    requirement:
      "Keep a Board-approved implementation plan and send CBK a progress report after each quarter end.",
    alignment: "None directly: a supervisory filing, separate from IFRS S2 reporting",
    cadence: "Quarterly, after each quarter end",
    owner: "Head of sustainability",
    link: { tab: "audit", label: "Record the filing reference" },
  },
  {
    id: "CBK-04",
    instrument: "kgft",
    pillar: "Green classification",
    requirement:
      "Classify green and sustainable loans and assets against the taxonomy's technical criteria, do no significant harm test and minimum social safeguards.",
    alignment: "IFRS S2 climate-related opportunities (29(d)); green finance targets",
    cadence: "Per product, then each year",
    owner: "Sustainable finance lead",
  },
  {
    id: "CBK-05",
    instrument: "kgft",
    pillar: "Greenwashing controls",
    requirement:
      "Keep the screening, do no significant harm and social safeguard evidence behind every green or transition product, so a green claim can be defended.",
    alignment: "IFRS S1 and S2 faithful representation of climate claims",
    cadence: "Per product, reviewed each year",
    owner: "Credit and ESG risk",
    link: { tab: "audit", label: "Record the evidence" },
  },
  {
    id: "CBK-06",
    instrument: "crdf",
    pillar: "Governance and strategy",
    requirement:
      "Disclose governance oversight, the effect on the business model and the transition plan, in line with IFRS S2 and the Basel principles.",
    alignment: "IFRS S2 governance and strategy",
    cadence: "Each CRDF cycle",
    owner: "Head of sustainability",
    link: { tab: "gaps", label: "See governance gaps" },
  },
  {
    id: "CBK-07",
    instrument: "crdf",
    pillar: "Risk and scenario analysis",
    requirement:
      "Run climate scenario analysis and stress tests, assess the effect on credit, market and operational risk, and disclose the method and its limits.",
    alignment: "IFRS S2 climate resilience; Basel climate principles",
    cadence: "Each year, with periodic stress tests",
    owner: "Chief risk officer",
  },
  {
    id: "CBK-08",
    instrument: "crdf",
    pillar: "Portfolio exposure and metrics",
    requirement:
      "Disclose sector exposure to physical and transition risk, financed emissions (ideally by the PCAF method), KGFT classification and targets, on and off the balance sheet.",
    alignment: "IFRS S2 cross-industry metrics and financed emissions",
    cadence: "Each CRDF cycle",
    owner: "Group CFO and risk",
    link: { tab: "climate", label: "Open the climate figures" },
  },
];

/* -------------------------------------------------------------------------- */
/* the state a respondent keeps                                               */
/* -------------------------------------------------------------------------- */

export type CbkItem = {
  status: CbkStatus;
  owner: string;
  evidence: string;
  notes: string;
};

export type CbkState = {
  /**
   * Whether CBK supervises this organisation. Left unset until they answer, so
   * a company that is not a bank is never scored against banking rules.
   */
  applies?: boolean;
  items?: Record<string, CbkItem>;
  /** Total loan book, KES millions. */
  loanBook?: number;
  /** The part of it classified as green under the taxonomy, KES millions. */
  greenBook?: number;
};

export const blankItem = (): CbkItem => ({ status: "not_started", owner: "", evidence: "", notes: "" });

export const itemFor = (cbk: CbkState | undefined, id: string): CbkItem =>
  cbk?.items?.[id] ?? blankItem();

export type CbkScore = {
  /** 0 to 1, or null when every requirement is marked not applicable. */
  score: number | null;
  rag: Rag | null;
  counted: number;
  complete: number;
  total: number;
};

/**
 * The weighted score the workbook uses: each requirement counts by how far it
 * has got, and ones marked not applicable leave the denominator. Unlike the
 * workbook's formula, the denominator is the real number of requirements, not
 * a fixed range of rows.
 */
export function cbkScore(cbk: CbkState | undefined): CbkScore {
  let sum = 0;
  let counted = 0;
  let complete = 0;
  for (const req of CBK_REQUIREMENTS) {
    const status = itemFor(cbk, req.id).status;
    const weight = CBK_STATUSES.find((s) => s.value === status)?.weight;
    if (weight === null || weight === undefined) continue;
    sum += weight;
    counted += 1;
    if (status === "complete") complete += 1;
  }
  const score = counted ? sum / counted : null;
  return {
    score,
    rag: score === null ? null : ragFor(score),
    counted,
    complete,
    total: CBK_REQUIREMENTS.length,
  };
}

/** The green share of the loan book as a percentage, or null until both figures are in. */
export function greenShare(cbk: CbkState | undefined): number | null {
  const loan = cbk?.loanBook ?? 0;
  const green = cbk?.greenBook ?? 0;
  if (!loan) return null;
  return (green / loan) * 100;
}

/* -------------------------------------------------------------------------- */
/* the taxonomy's voluntary window                                            */
/* -------------------------------------------------------------------------- */

/** April 2025, when the taxonomy was issued. The first 18 months are voluntary. */
const KGFT_ISSUED = { year: 2025, month: 4 };
const KGFT_VOLUNTARY_MONTHS = 18;

/**
 * The first day of the month after the voluntary window closes. Counted in
 * calendar months (April 2025 plus 18 months is October 2026), not as 18 x 30
 * days, which lands in September.
 */
export function kgftMandatoryFrom(): Date {
  return new Date(Date.UTC(KGFT_ISSUED.year, KGFT_ISSUED.month - 1 + KGFT_VOLUNTARY_MONTHS, 1));
}

export function kgftPhase(now: Date = new Date()): { mandatory: boolean; from: Date } {
  const from = kgftMandatoryFrom();
  return { mandatory: now.getTime() >= from.getTime(), from };
}

/* -------------------------------------------------------------------------- */
/* cleaning what arrives                                                      */
/* -------------------------------------------------------------------------- */

const MAX_AMOUNT = 1e12; // KES millions: a million billion shillings is plenty of headroom.

const amount = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_AMOUNT, Math.max(0, n));
};

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * Keeps only what the tab can have written: known requirement ids, a status
 * from the list, short strings, finite non-negative amounts. Anything else is
 * dropped without complaint.
 */
export function cleanCbk(input: unknown): CbkState | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const out: CbkState = {};

  if (typeof raw.applies === "boolean") out.applies = raw.applies;

  if (raw.items && typeof raw.items === "object") {
    const items: Record<string, CbkItem> = {};
    for (const req of CBK_REQUIREMENTS) {
      const v = (raw.items as Record<string, unknown>)[req.id];
      if (!v || typeof v !== "object") continue;
      const f = v as Record<string, unknown>;
      items[req.id] = {
        status: STATUS_VALUES.includes(f.status as string) ? (f.status as CbkStatus) : "not_started",
        owner: text(f.owner, 80),
        evidence: text(f.evidence, 200),
        notes: text(f.notes, 600),
      };
    }
    out.items = items;
  }

  if (raw.loanBook !== undefined) out.loanBook = amount(raw.loanBook);
  if (raw.greenBook !== undefined) out.greenBook = amount(raw.greenBook);

  return out;
}
