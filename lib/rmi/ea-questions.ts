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
  client({
    slug: "disclosure-ownership",
    section: "ifrs",
    topic: "Ownership of Sustainability Disclosures",
    question:
      "Has the board assigned named ownership for IFRS S1/S2 disclosures, including sign-off of the sustainability statement alongside the financial statements?",
    followUp:
      "Does the audit or risk committee review sustainability disclosures before publication, with the review recorded in minutes?",
    weight: 0.8833,
    ref: "IFRS S1 (26–27, 60–63) & IFRS S2 (5–7)",
    lens: "financial",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "financial-materiality",
    section: "ifrs",
    topic: "Financial Materiality Process",
    question:
      "Do you apply a documented process to identify sustainability-related risks and opportunities that could reasonably be expected to affect cash flows, access to finance or cost of capital?",
    followUp:
      "Is the process refreshed each reporting cycle, with the outcome approved by the board?",
    weight: 0.8833,
    ref: "IFRS S1 (17–19, B1–B37)",
    lens: "financial",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "transition-reliefs",
    section: "ifrs",
    topic: "Transition Reliefs and Timetable",
    question:
      "Have you assessed the transition reliefs available in your jurisdiction (climate-first reporting, delayed Scope 3, relief on comparatives) and recorded which you will use?",
    followUp: "Is the relief plan approved by the board and built into your reporting timetable?",
    weight: 0.8833,
    ref: "IFRS S1 (E1–E9) / IFRS S2 (C1–C5)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "regional-impact",
    section: "ifrs",
    topic: "Regional Impact Materiality",
    question:
      "Alongside financial materiality, do you assess how your operations affect communities, land and ecosystems in the East African markets where you operate?",
    followUp:
      "Are the impact findings reported next to your IFRS S1/S2 disclosures, with a note on how they differ from financial materiality?",
    weight: 2.001,
    ref: "IFRS S1 (27(a)(v)) & IFRS S2 (6(a)(v))",
    lens: "dual",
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
    slug: "scope-3",
    section: "climate",
    topic: "Scope 3 Value Chain Emissions",
    question:
      "Have you screened all fifteen Scope 3 categories and measured the ones that are material to your business?",
    followUp:
      "Do you disclose the categories you excluded and why, together with the measurement method for those you included?",
    weight: 2.1218,
    ref: "IFRS S2 (29(a)(iii), B32–B57)",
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
  client({
    slug: "exposure",
    section: "climate",
    topic: "Climate Risk and Opportunity Exposure",
    question:
      "Do you quantify the amount and share of assets or business activities exposed to physical risks, transition risks and climate-related opportunities?",
    followUp:
      "Is the exposure broken out by time horizon (short, medium, long) and tied to carrying amounts in the financial statements?",
    weight: 1.9586,
    ref: "IFRS S2 (29(b)–(d))",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "capital-and-carbon-price",
    section: "climate",
    topic: "Capital Deployment and Internal Carbon Price",
    question:
      "Do you track capital expenditure, financing or investment put towards climate-related risks and opportunities, and any internal carbon price?",
    followUp:
      "Is the internal carbon price used in investment appraisal, and is the way it is applied disclosed?",
    weight: 1.9586,
    ref: "IFRS S2 (29(e)–(f))",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "climate-targets",
    section: "climate",
    topic: "Climate Targets and Transition Plan",
    question:
      "Have you set and disclosed quantitative climate-related targets, absolute or intensity, with a base year, period and milestones?",
    followUp:
      "Do you report progress against each target every year, with the use of carbon credits disclosed separately from gross emissions?",
    weight: 1.9586,
    ref: "IFRS S2 (33–36)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "scenario-analysis",
    section: "climate",
    topic: "Climate Scenario Analysis",
    question:
      "Have you used climate-related scenario analysis to test how resilient your strategy and business model are?",
    followUp:
      "Do you disclose the scenarios, assumptions, time horizons and what the results mean for your strategy?",
    weight: 1.9586,
    ref: "IFRS S2 (22, B1–B18)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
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
  client({
    slug: "country-rule-register",
    section: "group",
    topic: "Country Rules and Timelines",
    question:
      "Do you keep a register of each operating country's adoption timeline and assurance regime (ICPAK, ICPAU, NBAA, ICPAR and others)?",
    followUp:
      "Is the register reviewed at least once a year by group governance and mapped to a single reporting calendar?",
    weight: 1.8868,
    ref: "IFRS S1 / EA multi-country governance",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "group-ghg-approach",
    section: "group",
    topic: "Group GHG Consolidation Approach",
    question:
      "Have you chosen and applied one consolidation approach (operational control, financial control or equity share) across all subsidiaries?",
    followUp:
      "Is the approach reconciled to the financial consolidation boundary and written into a group data protocol?",
    weight: 1.8868,
    ref: "IFRS S2 (B25–B29) / GHG Protocol",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  client({
    slug: "subsidiary-data",
    section: "group",
    topic: "Subsidiary Data Collection and Controls",
    question:
      "Do subsidiaries send sustainability data to the group through a common template, with a named owner in each country?",
    followUp:
      "Are subsidiary submissions reviewed and signed off by a group controller before consolidation?",
    weight: 1.8868,
    ref: "IFRS S1 (B19–B28) / Group Governance",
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
    slug: "adoption-plan",
    section: "ifrs",
    topic: "IFRS S1/S2 Adoption Plan",
    question: "Have you published a plan or timeline for adopting IFRS S1 and S2 in your reporting?",
    followUp: "Has the board approved that plan, with named owners and a budget?",
    weight: 2.9045,
    ref: "ICPAK 2027 Roadmap / IFRS S1 (1–9)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  stake({
    slug: "assured-disclosures",
    section: "ifrs",
    topic: "Assurance of Disclosures",
    question:
      "Is your sustainability reporting independently assured, for example under ISSA 5000 or ISAE 3000/3410?",
    followUp: "Is the assurance conclusion published alongside the report, and is the level limited or reasonable?",
    weight: 2.9045,
    ref: "IFRS S1 (72–73) / ICPAK Assurance Roadmap",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  stake({
    slug: "ghg-metrics",
    section: "climate",
    topic: "Gross Emissions Disclosure",
    question: "Do you disclose absolute gross Scope 1 and Scope 2 emissions, and material Scope 3 emissions?",
    followUp: "Are those figures prepared under the GHG Protocol and independently verified?",
    weight: 2.9045,
    ref: "IFRS S2 (29(a), B19–B57)",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
  stake({
    slug: "climate-targets",
    section: "climate",
    topic: "Climate Targets and Transition Plan",
    question: "Do you publish quantitative climate targets with a base year and milestones?",
    followUp: "Do you report progress against those targets every year?",
    weight: 2.9045,
    ref: "IFRS S2 (33–36)",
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
  stake({
    slug: "group-data-governance",
    section: "group",
    topic: "Group Data Governance",
    question: "Do country teams report to the group through one data protocol with a named owner in each country?",
    followUp: "Is that data reviewed and signed off by the group before it is published?",
    weight: 2.439,
    ref: "IFRS S1 (B19–B28) / Group Governance",
    lens: "issb",
    sasb: CROSS,
    sectorTag: "ALL",
  }),
];
