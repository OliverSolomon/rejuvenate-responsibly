/**
 * Removes answers to East African questions that are no longer in the bank
 * (the drafts that were not part of the reference model). Touches only the
 * `answers` of rows that hold such keys, and only those keys. Safe to run twice.
 *
 *   NODE_OPTIONS=--conditions=react-server \
 *   npx tsx --env-file=.env.local scripts/drop-retired-ea-answers.mts [--dry]
 *
 * Writes to whichever database NEON_DATABASE_URL points at.
 */
import { EA_CLIENT_QUESTIONS, EA_STAKEHOLDER_QUESTIONS } from "../lib/rmi/ea-questions";
import type { Answers } from "../lib/rmi/answers";
import { query } from "../lib/rmi/pg";

const dry = process.argv.includes("--dry");
const live = new Set([...EA_CLIENT_QUESTIONS, ...EA_STAKEHOLDER_QUESTIONS].map((q) => q.id));
const retired = (id: string) => /^[cs]-ea-/.test(id) && !live.has(id);

async function sweep(table: "rmi_assessments" | "rmi_stakeholder_responses") {
  const { rows } = await query<{ id: string; answers: Answers | null }>(`select id, answers from ${table}`);
  let rowsTouched = 0;
  let keysDropped = 0;
  for (const row of rows) {
    const answers = row.answers ?? {};
    const drop = Object.keys(answers).filter(retired);
    if (drop.length === 0) continue;
    rowsTouched += 1;
    keysDropped += drop.length;
    const next: Answers = { ...answers };
    for (const k of drop) delete next[k];
    if (!dry) await query(`update ${table} set answers = $2::jsonb where id = $1`, [row.id, JSON.stringify(next)]);
  }
  console.log(`${table}: ${rowsTouched} rows, ${keysDropped} answers ${dry ? "would be " : ""}removed`);
}

await sweep("rmi_assessments");
await sweep("rmi_stakeholder_responses");
process.exit(0);
