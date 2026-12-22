import type { Question } from "./questions";

/**
 * The East African IFRS S1 and S2 module: three domains that sit beside the four
 * RMI pillars. They come from the RMI East Africa 2027 model, where each question
 * carries the IFRS paragraphs it answers to, the lens it is weighed through and
 * the sectors it applies to.
 *
 *   ifrs     Readiness and compliance: classification, connectivity, assurance
 *   climate  IFRS S2 measurement and metrics: emissions, exposure, targets
 *   group    Group coordination and multi-country: only asked of a group
 *
 * Weights are relative. The scoring re-normalises across whatever is in scope.
 */

type Spec = Omit<Question, "sdg" | "gri" | "id"> & { slug: string };

const client = (s: Spec): Question => ({ ...s, id: `c-ea-${s.slug}`, sdg: null, gri: null });
const stake = (s: Spec): Question => ({ ...s, id: `s-ea-${s.slug}`, sdg: null, gri: null });

const CROSS = "Cross-sector or entity-specific SASB standard";

export const EA_CLIENT_QUESTIONS: Question[] = [
  // ---- EA IFRS S1/S2 readiness and compliance --------------------------------
  client({
    slug: "adoption-phase",
    section: "ifrs",
    topic: "ICPAK and EA Adoption Phase",
    question:
      "Has the organization formally determined its ICPAK / regional IFRS S1/S2 mandatory reporting classification and Board-approved roadmap?",
    followUp:
      "Has the organization completed the readiness assessment and documented a board-approved remediation action plan?",
    weight: 0.8833,
    ref: "ICPAK 2027 Roadmap / IFRS S1 (1–9)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "connectivity",
    section: "ifrs",
    topic: "Connectivity with Financial Statements",
    question:
      "Are sustainability-related risks, opportunities, and forward-looking assumptions explicitly reconciled with your financial statements?",
    followUp:
      "Do you disclose both current and anticipated quantitative financial effects on assets, liabilities, revenues/costs, and cash flows?",
    weight: 2.001,
    ref: "IFRS S1 (21–24, 34–40) & IFRS S2 (15–21)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "assurance-readiness",
    section: "ifrs",
    topic: "External Assurance Readiness",
    question:
      "Have you established auditable evidence trails, data ownership logs, and internal controls for independent limited assurance?",
    followUp:
      "Have you engaged an ICPAK-licensed Category A or C sustainability-accredited practitioner (or regional assurance track)?",
    weight: 2.001,
    ref: "IFRS S1 (72–73) / ICPAK Assurance Roadmap",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),

  // ---- IFRS S2 climate measurement and metrics -------------------------------
  client({
    slug: "gross-ghg",
    section: "climate",
    topic: "Gross GHG Consolidation and Scope 1–2 Accounting",
    question:
      "Do you measure absolute gross Scope 1 and Scope 2 GHG emissions (excluding carbon credits/offsets) using the GHG Protocol?",
    followUp:
      "Do you disclose Scope 2 both location-based and market-based, disaggregated by consolidated vs. non-consolidated entities?",
    weight: 2.1218,
    ref: "IFRS S2 (29(a)(i)–(ii), B19–B31)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "financed-emissions",
    section: "climate",
    topic: "Financed Emissions (IFRS S2.B61–B63)",
    question:
      "For financial activities, do you measure and disclose absolute gross Scope 3 financed emissions and associated exposure?",
    followUp:
      "Do you disclose methodology (e.g., PCAF), asset-class disaggregation, data quality scores, and any exclusions?",
    weight: 1.9586,
    ref: "IFRS S2 (29(a)(vi)(2), B58–B63)",
    lens: "issb",
    sasb: "Financials: commercial banks, insurance, asset management",
    sectorTag: "FIN",
  }),

  // ---- Group coordination and multi-country ----------------------------------
  client({
    slug: "boundary-consistency",
    section: "group",
    topic: "Boundary Consistency Across EA Entities",
    question:
      "Does the regional group maintain a consistent reporting entity boundary across EA subsidiaries, associates, and JVs?",
    followUp:
      "Are country-level carve-outs or differing materiality thresholds reconciled to the consolidated group boundary?",
    weight: 1.8868,
    ref: "IFRS S1 (20, B19–B28) / Group Governance",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
];

export const EA_STAKEHOLDER_QUESTIONS: Question[] = [
  stake({
    slug: "financial-connectivity",
    section: "ifrs",
    topic: "Financial Connectivity and Materiality",
    question:
      "Does your reporting connect sustainability and climate risks directly to financial statement line items and cash flows?",
    followUp:
      "Do you disclose current and anticipated financial impacts across short, medium, and long-term horizons?",
    weight: 2.9045,
    ref: "IFRS S1 (17–24, 34–40) & IFRS S2 (15–21)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  stake({
    slug: "multi-country-alignment",
    section: "group",
    topic: "Multi-Country Boundary, GHG and Assurance Alignment",
    question:
      "For multi-country EA operations, does the entity align reporting boundaries, GHG consolidation, and assurance across jurisdictions?",
    followUp:
      "Are country rules (KE ICPAK, UG ICPAU, TZ NBAA TP 1/2026, RW staging, BI/DRC) coordinated centrally?",
    weight: 2.439,
    ref: "IFRS S1 & S2 / EA Multi-Country Governance",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
];
