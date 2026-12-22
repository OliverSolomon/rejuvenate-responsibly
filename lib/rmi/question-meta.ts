import type { RawQuestion, Question } from "./questions";

/**
 * What each question is tied to beyond its wording: the IFRS S1 and S2
 * paragraphs it speaks to, the lens it is weighed through, and which kinds of
 * business it applies to. This is what lets the assessment say, per question,
 * whether it is in scope for this organisation and why.
 *
 * Pure data and pure functions, shared by the form, the dashboard and the server.
 */

/**
 * - financial  what an investor needs to price risk: the IFRS S1 and S2 core
 * - dual       impact on people and land as well as on the business. The East
 *              African reading. Left out when the organisation chooses pure ISSB
 *              materiality, and weighted by the country multiplier otherwise.
 * - issb       pure ISSB items, mostly about disclosure, connectivity and assurance
 */
export type Lens = "financial" | "dual" | "issb";

export const LENS_LABEL: Record<Lens, string> = {
  financial: "Financial materiality",
  dual: "Dual: impact and financial",
  issb: "Pure ISSB and assurance",
};

export const LENS_NOTE: Record<Lens, string> = {
  financial: "Primary IFRS S1 and S2 reading.",
  dual: "Regional impact as well as financial. Dropped under pure ISSB materiality, and weighted by the country multiplier.",
  issb: "Strictly what IFRS S1, S2 and the assurance roadmaps ask for.",
};

/** The SASB industry groups used to decide which questions apply to a sector. */
export const SECTOR_GROUPS = {
  FIN: "Financials",
  ENR: "Energy and utilities",
  AGF: "Agriculture and food",
  EXT: "Extractives and minerals",
  TEC: "Technology",
  PKG: "Packaging and consumer goods",
} as const;
export type SectorGroup = keyof typeof SECTOR_GROUPS;

/** The reference implementation tags a question ALL, or a comma list of groups, or FIN, or NONFIN. */
export function sectorLabel(tag: string): string {
  const t = tag.trim();
  if (!t || t === "ALL") return "Cross-sector";
  if (t === "NONFIN") return "Non-financial sectors";
  return t
    .split(",")
    .map((g) => SECTOR_GROUPS[g.trim() as SectorGroup] ?? g.trim())
    .join(", ");
}

/** Topics that only make sense for some kinds of business. Anything not listed applies to all. */
const SECTOR_TAGS: { match: RegExp; tag: string }[] = [
  { match: /indigenous-knowledge|land-rights-fpic|biodiversity/, tag: "ENR,AGF,EXT" },
  { match: /water-food-security/, tag: "AGF,ENR" },
  { match: /just-transition|energy-access-security/, tag: "ENR,EXT" },
  { match: /financial-inclusion-mobile-money/, tag: "FIN,TEC" },
  { match: /sustainable-packaging/, tag: "PKG,AGF" },
];

/** IFRS S1 and S2 paragraph references, by what the question is about. Indicative, not a legal mapping. */
const REFS: { match: RegExp; ref: string }[] = [
  { match: /ghg|energy-(climate|management)|renewable|logistics|supply-chain-footprint/, ref: "IFRS S2 (27–37) / GHG Protocol" },
  { match: /climate-risk|resilience/, ref: "IFRS S2 (10–12, 22, 24–26)" },
  { match: /capital-allocation|financial-transparency|connectiv/, ref: "IFRS S1 (34–40) & IFRS S2 (15–21)" },
  { match: /risk-management|internal-controls|compliance/, ref: "IFRS S1 (43–44) & IFRS S2 (24–26)" },
  { match: /strategy|long-term|innovation|business-model|circular|market-growth|resource-efficiency/, ref: "IFRS S1 (28–35) & IFRS S2 (8–14)" },
  { match: /reporting|transparency|tax|lobbying|political/, ref: "IFRS S1 (21–24, 60–63) / GRI 2" },
  { match: /board|oversight|leadership|accountab|compensation|esg-linked|diversity-d|purpose|stakeholder-engagement/, ref: "IFRS S1 (26–27) & IFRS S2 (5–7)" },
  { match: /ethic|corruption|whistle|bribery|competition/, ref: "IFRS S1 (26–27) / SASB business ethics" },
  { match: /water|waste|biodiversity|packaging|sourcing|ems|environmental-management|lifecycle|product/, ref: "IFRS S1 (30–31) / SASB environmental topics" },
  {
    match: /labor|labour|human|employee|health|safety|training|youth|community|social|customer|privacy|informal|empowerment|ubuntu|freedom|slavery|diversity|dei/,
    ref: "IFRS S1 (30–31) / SASB human and social capital",
  },
];

const FALLBACK_REF = "IFRS S1 (26–35) / SASB industry topics";

function baselineWeight(q: RawQuestion, siblings: RawQuestion[]): number {
  return Math.min(...siblings.map((s) => s.weight));
}

/**
 * Adds the metadata. A question whose weight sits above the audience's
 * baseline is one of the regional impact questions the workbook weights up,
 * so it carries the dual lens.
 */
/** Weighted up in the workbook, but squarely what IFRS S1 and S2 ask for, so never dropped under pure ISSB. */
const ISSB_CORE = /energy-climate|climate-risk/;

export function enrich(bank: RawQuestion[]): Question[] {
  return bank.map((q) => {
    const dual = q.weight > baselineWeight(q, bank) + 0.0001 && !ISSB_CORE.test(q.id);
    const tag = SECTOR_TAGS.find((t) => t.match.test(q.id))?.tag ?? "ALL";
    const ref = REFS.find((r) => r.match.test(q.id))?.ref ?? FALLBACK_REF;
    return {
      ...q,
      lens: dual ? "dual" : "financial",
      ref,
      sectorTag: tag,
      sasb: tag === "ALL" ? "Cross-sector or entity-specific SASB standard" : sectorLabel(tag),
    };
  });
}
