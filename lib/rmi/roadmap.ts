/**
 * Where each East African country stands on IFRS S1 and S2 adoption, and what
 * assurance it expects. Shown on the respondent dashboard next to the score.
 *
 * The wording is taken from the RMI East Africa 2027 assessment workbook. These
 * dates move as regulators publish circulars, so the dashboard says so beside
 * them instead of presenting them as settled.
 *
 * No server imports: the dashboard reads this in the browser.
 */

export type RoadmapEntry = {
  /** ISO 3166-1 alpha-2, matching lib/rmi/regions.ts. */
  code: string;
  name: string;
  /** The body that sets the rules, which is also what the workbook calls the regime. */
  regulator: string;
  currency: string;
  timeline: string;
  assurance: string;
};

export const ROADMAP: RoadmapEntry[] = [
  {
    code: "KE",
    name: "Kenya",
    regulator: "ICPAK",
    currency: "KES",
    timeline: "Public interest entities from 1 January 2027, large non-PIEs from 2028, SMEs from 2029.",
    assurance: "ICPAK Category A or C practitioners (ISAE 3000 and 3410).",
  },
  {
    code: "UG",
    name: "Uganda",
    regulator: "ICPAU",
    currency: "UGX",
    timeline:
      "Voluntary in 2026, financial institutions, listed companies and government business entities from 2028, SACCOs and large entities from 2029, SMEs from 2030.",
    assurance: "ISSA 5000, following the ICPAU roadmap.",
  },
  {
    code: "TZ",
    name: "Tanzania",
    regulator: "NBAA",
    currency: "TZS",
    timeline:
      "Public interest and public entities from 2025, with NBAA Technical Pronouncement No. 1 of 2026 applying from 1 January 2027.",
    assurance: "NBAA, using ISSA 5000.",
  },
  {
    code: "RW",
    name: "Rwanda",
    regulator: "ICPAR",
    currency: "RWF",
    timeline: "Four staged groups: Group 1 in 2025, Group 2 in 2026, Group 3 in 2027 and Group 4 in 2028.",
    assurance: "ICPAR, with the central bank and the securities exchange.",
  },
  {
    code: "BI",
    name: "Burundi",
    regulator: "No national mandate yet",
    currency: "BIF",
    timeline: "Early and voluntary, usually led by investors.",
    assurance: "Group, lender or investor requirements.",
  },
  {
    code: "CD",
    name: "DR Congo",
    regulator: "No national mandate yet",
    currency: "CDF",
    timeline: "Early and voluntary, usually led by a parent group or a lender.",
    assurance: "Group, lender or investor requirements.",
  },
];

export function roadmapFor(code: string | undefined): RoadmapEntry | undefined {
  if (!code) return undefined;
  const wanted = code.trim().toUpperCase();
  return ROADMAP.find((r) => r.code === wanted);
}
