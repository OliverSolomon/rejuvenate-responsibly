import { cleanCbk, type CbkState } from "./cbk";
import { roadmapFor } from "./roadmap";

/**
 * What a respondent keeps on their dashboard beyond the answers themselves: the
 * country they report in, and the climate figures IFRS S2 asks for.
 *
 * Stored as one JSON object on the assessment, so adding a field here needs no
 * new column. Everything is optional, and anything missing reads as zero or
 * blank, so a workspace that has never been saved is simply an empty one.
 *
 * No server imports: the dashboard and the API route share the same rules.
 */

export const CONSOLIDATION_OPTIONS = [
  { value: "operational", label: "Operational control", hint: "Report what you run, whoever owns it." },
  { value: "financial", label: "Financial control", hint: "Report what you consolidate in the accounts." },
  { value: "equity", label: "Equity share", hint: "Report your ownership share of each entity." },
] as const;

export type Consolidation = (typeof CONSOLIDATION_OPTIONS)[number]["value"];

/** Whether an entity reports from one country or across several. */
export const FOOTPRINT_OPTIONS = [
  { value: "single", label: "Single-country entity" },
  { value: "multi", label: "Multi-country group" },
] as const;
export type Footprint = (typeof FOOTPRINT_OPTIONS)[number]["value"];

/**
 * How the assessment is weighed. Blended keeps regional impact beside financial
 * materiality; ISSB looks only at what IFRS S1 and S2 ask for.
 */
export const MATERIALITY_OPTIONS = [
  { value: "blended", label: "Blended: regional impact and financial", hint: "The East African reading." },
  { value: "issb", label: "ISSB financial materiality only", hint: "Strictly what IFRS S1 and S2 require." },
] as const;
export type Materiality = (typeof MATERIALITY_OPTIONS)[number]["value"];

/** SASB industry standards the assessment recognises, grouped the way the questions are tagged. */
export const SASB_OPTIONS = [
  { value: "FN-IN", label: "Insurance (FN-IN)", group: "FIN" },
  { value: "FN-CB", label: "Commercial banks (FN-CB)", group: "FIN" },
  { value: "FN-AC", label: "Asset management and custody (FN-AC)", group: "FIN" },
  { value: "IF-EU", label: "Electric utilities and power generators (IF-EU)", group: "ENR" },
  { value: "FB-AG", label: "Agricultural products (FB-AG)", group: "AGF" },
  { value: "FB-PF", label: "Processed foods (FB-PF)", group: "AGF" },
  { value: "EM-CM", label: "Construction materials (EM-CM)", group: "EXT" },
  { value: "EM-IS", label: "Iron and steel producers (EM-IS)", group: "EXT" },
  { value: "TC", label: "Semiconductors and software (TC)", group: "TEC" },
  { value: "RT-CP", label: "Containers and packaging (RT-CP)", group: "PKG" },
] as const;
export type SasbIndustry = (typeof SASB_OPTIONS)[number]["value"];

export type GhgFigure = { base: number; curr: number };
export type ExposureFigure = { amount: number; share: number; horizon: string };

export type Workspace = {
  /** ISO code from roadmap.ts. Absent until the respondent picks one. */
  country?: string;
  /** Entity profile given when the assessment is started. */
  footprint?: Footprint;
  /** Other roadmap countries it operates in, besides `country`. */
  additionalCountries?: string[];
  materiality?: Materiality;
  sasb?: SasbIndustry;
  consolidation?: Consolidation;
  ghg?: Record<string, GhgFigure>;
  exposure?: Record<string, ExposureFigure>;
  /** Central Bank of Kenya adherence, for banks. See cbk.ts. */
  cbk?: CbkState;
  /**
   * Readiness, as a percent, that the respondent estimates for each other country
   * in the group. Only the primary country is scored from the answers.
   */
  countryReadiness?: Record<string, number>;
  updatedAt?: string;
};

/* -------------------------------------------------------------------------- */
/* the rows                                                                   */
/* -------------------------------------------------------------------------- */

export type GhgRow = {
  key: string;
  metric: string;
  ref: string;
  note: string;
  /** Worked out from the other rows, so it cannot be typed in. */
  computed?: boolean;
};

/** Gross emissions in tonnes of CO2 equivalent, as IFRS S2 paragraph 29(a) asks for them. */
export const GHG_ROWS: GhgRow[] = [
  { key: "s1", metric: "Scope 1: direct emissions", ref: "IFRS S2.29(a)(i)", note: "Gross, before any offsets." },
  {
    key: "s2loc",
    metric: "Scope 2: purchased energy, location based",
    ref: "IFRS S2.29(a)(ii), B29",
    note: "Using the grid emission factor.",
  },
  {
    key: "s2mkt",
    metric: "Scope 2: purchased energy, market based",
    ref: "IFRS S2.29(a)(ii), B30 to B31",
    note: "Using contracts and the residual mix.",
  },
  {
    key: "s3up",
    metric: "Scope 3: upstream value chain, categories 1 to 8",
    ref: "IFRS S2.29(a)(iii)",
    note: "The material categories only.",
  },
  {
    key: "s3dn",
    metric: "Scope 3: downstream value chain, categories 9 to 14",
    ref: "IFRS S2.29(a)(iii)",
    note: "Leave category 15 out, it has its own row.",
  },
  {
    key: "s3tot",
    metric: "Scope 3: total value chain",
    ref: "IFRS S2.29(a)(iii)",
    note: "Upstream plus downstream.",
    computed: true,
  },
  {
    key: "fin",
    metric: "Financed emissions, category 15",
    ref: "IFRS S2.29(a)(vi), B58 to B63",
    note: "For banks, insurers and investors, ideally by PCAF method.",
  },
  {
    key: "gtot",
    metric: "Total gross emissions",
    ref: "IFRS S2.29(a)",
    note: "Scope 1, scope 2 location based, scope 3 and financed, before credits.",
    computed: true,
  },
  {
    key: "off",
    metric: "Carbon credits used or planned",
    ref: "IFRS S2.36(e)",
    note: "Disclose separately. Never netted off the gross figure.",
  },
];

export type ExposureRow = {
  key: string;
  metric: string;
  ref: string;
  horizon: string;
  link: string;
};

export const EXPOSURE_ROWS: ExposureRow[] = [
  {
    key: "phys",
    metric: "Assets and activities exposed to physical risk",
    ref: "IFRS S2.29(b)",
    horizon: "Short, medium and long term",
    link: "Assets, provisions and insured losses",
  },
  {
    key: "tran",
    metric: "Assets and activities exposed to transition risk",
    ref: "IFRS S2.29(c)",
    horizon: "Policy, technology and market",
    link: "Carrying value and impairment",
  },
  {
    key: "opp",
    metric: "Assets and activities aligned with climate opportunity",
    ref: "IFRS S2.29(d)",
    horizon: "Current and planned",
    link: "Revenue, assets and green finance",
  },
  {
    key: "capex",
    metric: "Capital and financing put into climate action",
    ref: "IFRS S2.29(e)",
    horizon: "This reporting period",
    link: "Capital spending and cash flow",
  },
  {
    key: "icp",
    metric: "Internal carbon price applied (USD per tCO2e)",
    ref: "IFRS S2.29(f)",
    horizon: "Rate used in decisions",
    link: "Investment appraisal",
  },
];

/* -------------------------------------------------------------------------- */
/* arithmetic                                                                 */
/* -------------------------------------------------------------------------- */

const num = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/**
 * The two computed rows, for both columns. Total gross leaves out the
 * market-based scope 2 figure and the credits on purpose: the first would count
 * scope 2 twice and the second is disclosed on its own line.
 */
export function ghgTotals(ghg: Workspace["ghg"]): {
  s3tot: GhgFigure;
  gtot: GhgFigure;
} {
  const pick = (key: string, side: keyof GhgFigure) => num(ghg?.[key]?.[side]);
  const sum = (side: keyof GhgFigure) => {
    const s3 = pick("s3up", side) + pick("s3dn", side);
    return {
      s3,
      total: pick("s1", side) + pick("s2loc", side) + s3 + pick("fin", side),
    };
  };
  const base = sum("base");
  const curr = sum("curr");
  return {
    s3tot: { base: base.s3, curr: curr.s3 },
    gtot: { base: base.total, curr: curr.total },
  };
}

/** Percent change from base to current, or null when there is no base to compare with. */
export function changePct(base: number, curr: number): number | null {
  if (!base) return null;
  return ((curr - base) / base) * 100;
}

/** Whether anything has been entered, so the dashboard can say so instead of showing a column of zeros. */
export function hasClimateData(ws: Workspace): boolean {
  const ghg = Object.values(ws.ghg ?? {}).some((f) => f.base !== 0 || f.curr !== 0);
  const exp = Object.values(ws.exposure ?? {}).some((f) => f.amount !== 0 || f.share !== 0);
  return ghg || exp;
}

/* -------------------------------------------------------------------------- */
/* cleaning what arrives                                                      */
/* -------------------------------------------------------------------------- */

const MAX_FIGURE = 1e15;

function figure(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_FIGURE, Math.max(0, n));
}

/**
 * Takes whatever the browser sent and keeps only what the dashboard can have
 * written: known rows, finite non-negative numbers, a share between 0 and 100,
 * a country from the roadmap list. Anything else is dropped without complaint.
 */
export function cleanWorkspace(input: unknown): Workspace {
  const out: Workspace = {};
  if (!input || typeof input !== "object") return out;
  const raw = input as Record<string, unknown>;

  if (typeof raw.country === "string" && roadmapFor(raw.country)) {
    out.country = raw.country.trim().toUpperCase();
  }

  const footprint = FOOTPRINT_OPTIONS.find((o) => o.value === raw.footprint);
  if (footprint) out.footprint = footprint.value;

  if (Array.isArray(raw.additionalCountries)) {
    const codes = raw.additionalCountries
      .filter((c): c is string => typeof c === "string" && Boolean(roadmapFor(c)))
      .map((c) => c.trim().toUpperCase())
      .filter((c) => c !== out.country);
    out.additionalCountries = [...new Set(codes)];
  }

  const materiality = MATERIALITY_OPTIONS.find((o) => o.value === raw.materiality);
  if (materiality) out.materiality = materiality.value;

  const sasb = SASB_OPTIONS.find((o) => o.value === raw.sasb);
  if (sasb) out.sasb = sasb.value;

  const approach = CONSOLIDATION_OPTIONS.find((o) => o.value === raw.consolidation);
  if (approach) out.consolidation = approach.value;

  if (raw.ghg && typeof raw.ghg === "object") {
    const ghg: Record<string, GhgFigure> = {};
    for (const row of GHG_ROWS) {
      if (row.computed) continue;
      const v = (raw.ghg as Record<string, unknown>)[row.key];
      if (!v || typeof v !== "object") continue;
      const f = v as Record<string, unknown>;
      ghg[row.key] = { base: figure(f.base), curr: figure(f.curr) };
    }
    out.ghg = ghg;
  }

  if (raw.exposure && typeof raw.exposure === "object") {
    const exposure: Record<string, ExposureFigure> = {};
    for (const row of EXPOSURE_ROWS) {
      const v = (raw.exposure as Record<string, unknown>)[row.key];
      if (!v || typeof v !== "object") continue;
      const f = v as Record<string, unknown>;
      exposure[row.key] = {
        amount: figure(f.amount),
        share: Math.min(100, figure(f.share)),
        horizon: typeof f.horizon === "string" ? f.horizon.trim().slice(0, 80) : row.horizon,
      };
    }
    out.exposure = exposure;
  }

  if (raw.countryReadiness && typeof raw.countryReadiness === "object") {
    const cr: Record<string, number> = {};
    for (const [code, v] of Object.entries(raw.countryReadiness as Record<string, unknown>)) {
      if (!roadmapFor(code)) continue;
      const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
      if (Number.isFinite(n)) cr[code.toUpperCase()] = Math.min(100, Math.max(0, Math.round(n * 10) / 10));
    }
    out.countryReadiness = cr;
  }

  const cbk = cleanCbk(raw.cbk);
  if (cbk) out.cbk = cbk;

  return out;
}
