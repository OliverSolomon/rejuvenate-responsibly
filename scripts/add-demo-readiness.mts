/**
 * Brings the demo and sample organisations up to date with the IFRS S1/S2
 * readiness module: answers to the East African questions (Yes, Partial, No,
 * N/A, with a few document references), an entity profile (country, footprint,
 * materiality, SASB industry), the same answers on stakeholder responses, and
 * a GHG inventory, climate exposure figures and estimates for the other countries
 * of a group, so the Overview, Scorecard and GHG tracker are not empty.
 *
 * Unlike seed-demo-orgs this is additive. It never deletes a row, never touches
 * a report, payment or the four-pillar answers, and never touches an
 * organisation that is neither a demo (RMI-DEMO*) nor a flagged sample. A row
 * that already has readiness answers is left alone, so it is safe to run twice.
 *
 *   NODE_OPTIONS=--conditions=react-server \
 *   npx tsx --env-file=.env.local scripts/add-demo-readiness.mts [--dry]
 *
 * Writes to whichever database NEON_DATABASE_URL points at.
 */
import { EA_CLIENT_QUESTIONS, EA_STAKEHOLDER_QUESTIONS } from "../lib/rmi/ea-questions";
import type { Answer, Answers } from "../lib/rmi/answers";
import { query } from "../lib/rmi/pg";
import { SASB_OPTIONS, hasClimateData, type Workspace } from "../lib/rmi/workspace";

const dry = process.argv.includes("--dry");

/** Repeatable pseudo-random number in [0, 1). */
function unit(i: number, salt: number): number {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hash(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) % 100_003;
  return h;
}

const REFS = [
  "Board minutes, Q3",
  "Sustainability policy v2",
  "GHG inventory workbook FY25",
  "Risk register, climate section",
  "Annual report p. 41",
  "Internal audit memo",
];

/** How much of the pillar answers were affirmative, as a share, to set how well the readiness answers go. */
function strength(answers: Answers): number {
  const given = Object.values(answers).filter((a) => typeof a.base === "boolean");
  if (given.length === 0) return 0.35;
  return given.filter((a) => a.base).length / given.length;
}

function readinessAnswers(
  bank: { id: string }[],
  rate: number,
  salt: number,
  withRefs: boolean,
): Answers {
  const out: Answers = {};
  bank.forEach((q, i) => {
    const r = unit(i, salt);
    const a: Answer = { base: false, followUp: null };
    if (r < rate * 0.7) {
      a.base = true;
      a.followUp = unit(i, salt + 17) < rate;
      if (withRefs && unit(i, salt + 5) < 0.6) a.evidenceRef = REFS[(i + salt) % REFS.length];
    } else if (r < rate * 0.7 + 0.18) {
      a.base = true;
      a.baseLevel = "partial";
      a.followUp = false;
      if (withRefs && unit(i, salt + 5) < 0.4) a.evidenceRef = REFS[(i + salt + 2) % REFS.length];
    } else if (r > 0.94) {
      a.base = false;
      a.baseLevel = "na";
    }
    out[q.id] = a;
  });
  return out;
}

const COUNTRIES = ["KE", "KE", "UG", "TZ", "RW", "KE"];

function entityFor(id: string, sector: string, existing: Workspace | null): Workspace {
  const h = hash(id);
  const country = COUNTRIES[h % COUNTRIES.length];
  const text = sector.toLowerCase();
  const industry =
    SASB_OPTIONS.find((o) => text.includes("bank") && o.value === "FN-CB") ??
    SASB_OPTIONS.find((o) => text.includes("insur") && o.value === "FN-IN") ??
    SASB_OPTIONS.find((o) => /energy|power|utilit/.test(text) && o.value === "IF-EU") ??
    SASB_OPTIONS.find((o) => /agri|food|farm/.test(text) && o.value === "FB-AG") ??
    SASB_OPTIONS.find((o) => /mining|steel|cement|construct/.test(text) && o.value === "EM-CM");
  // The two demo organisations are groups, so the group domain and the country table have something to show.
  const multi = h % 3 === 0 || id.startsWith("RMI-DEMO");
  return {
    country,
    footprint: multi ? "multi" : "single",
    additionalCountries: multi ? [country === "KE" ? "UG" : "KE", "TZ"] : [],
    materiality: h % 5 === 0 ? "issb" : "blended",
    ...(industry ? { sasb: industry.value } : {}),
    ...(existing ?? {}),
  } as Workspace;
}

const hasReadiness = (answers: Answers, prefix: string) =>
  Object.keys(answers).some((id) => id.startsWith(prefix));

type Row = {
  id: string;
  sector: string | null;
  answers: Answers | null;
  workspace: Workspace | null;
};

const rows = (
  await query<Row>(
    `select id, sector, answers, workspace
       from rmi_assessments
      where id like 'RMI-DEMO%' or sample = true
      order by id`,
  )
).rows;

let touchedAssessments = 0;
for (const row of rows) {
  const answers = row.answers ?? {};
  if (Object.keys(answers).length === 0 || hasReadiness(answers, "c-ea-")) continue;

  const rate = Math.min(0.9, Math.max(0.2, strength(answers) + (hash(row.id) % 7) / 100 - 0.03));
  const next: Answers = { ...answers, ...readinessAnswers(EA_CLIENT_QUESTIONS, rate, hash(row.id), true) };
  const workspace = entityFor(row.id, row.sector ?? "", row.workspace);
  touchedAssessments += 1;
  console.log(`${dry ? "would update" : "updating"}  ${row.id}  readiness rate ${(rate * 100).toFixed(0)}%  ${workspace.country} ${workspace.footprint}`);
  if (dry) continue;
  await query(`update rmi_assessments set answers = $2::jsonb, workspace = $3::jsonb where id = $1`, [
    row.id,
    JSON.stringify(next),
    JSON.stringify({ ...workspace, updatedAt: new Date().toISOString() }),
  ]);
}

/* ------------------------------ climate figures ----------------------------- */

function climateFor(id: string, ws: Workspace): Workspace {
  const h = hash(id);
  const size = 0.4 + (h % 17) / 10; // 0.4 to 2.0
  const round = (n: number) => Math.round(n);
  const fig = (curr: number, cut = 1.08 + (h % 5) / 40) => ({ base: round(curr * cut), curr: round(curr) });
  const financed = ws.sasb === "FN-CB" || ws.sasb === "FN-IN" || ws.sasb === "FN-AC";
  const ghg = {
    s1: fig(1850 * size),
    s2loc: fig(2400 * size),
    s2mkt: fig(2150 * size),
    s3up: fig(5200 * size, 1.05),
    s3dn: fig(3100 * size, 1.04),
    fin: financed ? fig(14800 * size, 1.06) : { base: 0, curr: 0 },
    off: { base: 0, curr: round(300 * size) },
  };
  const exposure = {
    phys: { amount: round(42_000_000 * size), share: 18 + (h % 20), horizon: "Short, medium and long term" },
    tran: { amount: round(28_000_000 * size), share: 12 + (h % 15), horizon: "Policy, technology and market" },
    opp: { amount: round(35_000_000 * size), share: 20 + (h % 25), horizon: "Current and planned" },
    capex: { amount: round(9_500_000 * size), share: 6 + (h % 9), horizon: "This reporting period" },
    icp: { amount: 25 + (h % 4) * 10, share: 0, horizon: "Rate used in decisions" },
  };
  const countryReadiness: Record<string, number> = {};
  (ws.additionalCountries ?? []).forEach((code, k) => {
    countryReadiness[code] = Math.round((28 + ((h + k * 13) % 50)) * 10) / 10;
  });
  return {
    ...ws,
    consolidation: ws.consolidation ?? (h % 2 ? "operational" : "financial"),
    ghg,
    exposure,
    countryReadiness: { ...countryReadiness, ...(ws.countryReadiness ?? {}) },
  };
}

let touchedClimate = 0;
const wsRows = (
  await query<{ id: string; workspace: Workspace | null }>(
    `select id, workspace from rmi_assessments
      where (id like 'RMI-DEMO%' or sample = true) and status = 'submitted'
      order by id`,
  )
).rows;
for (const row of wsRows) {
  const ws = row.workspace ?? {};
  if (hasClimateData(ws)) continue;
  touchedClimate += 1;
  console.log(`${dry ? "would add" : "adding"} climate figures  ${row.id}`);
  if (dry) continue;
  await query(`update rmi_assessments set workspace = $2::jsonb where id = $1`, [
    row.id,
    JSON.stringify({ ...climateFor(row.id, ws), updatedAt: new Date().toISOString() }),
  ]);
}

type Resp = { id: string; assessment_id: string; answers: Answers | null };
const responses = (
  await query<Resp>(
    `select id, assessment_id, answers
       from rmi_stakeholder_responses
      where assessment_id like 'RMI-DEMO%' or sample = true`,
  )
).rows;

let touchedResponses = 0;
for (const r of responses) {
  const answers = r.answers ?? {};
  if (Object.keys(answers).length === 0 || hasReadiness(answers, "s-ea-")) continue;
  const rate = Math.min(0.9, Math.max(0.2, strength(answers) + (hash(r.id) % 9) / 100 - 0.04));
  const next: Answers = { ...answers, ...readinessAnswers(EA_STAKEHOLDER_QUESTIONS, rate, hash(r.id), false) };
  touchedResponses += 1;
  if (dry) continue;
  await query(`update rmi_stakeholder_responses set answers = $2::jsonb where id = $1`, [r.id, JSON.stringify(next)]);
}

console.log(
  `${dry ? "Dry run: " : ""}${touchedAssessments} organisations and ${touchedResponses} stakeholder responses ${dry ? "would be" : "were"} updated, and climate figures ${dry ? "would be added" : "added"} to ${touchedClimate}.`,
);
process.exit(0);
