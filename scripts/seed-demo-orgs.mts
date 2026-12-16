/**
 * Two real (not sample) organisations a tester can sign in as on the
 * respondent side. Sample data is hidden from respondent login on purpose, so
 * the dashboard's samples cannot be used for that.
 *
 *   demo.scored@example.org    submitted and scored, not paid, no report
 *   demo.complete@example.org  submitted, paid (professional), every stakeholder
 *                              answered, NO report yet
 *
 * The complete one is deliberately left without a report. A report comes from
 * the real pipeline: an admin writes it (AI draft, then the humaniser pass),
 * reviews it, and authorises the release, which stamps it and stores the PDF.
 * Doing that by hand on the live site is what makes the demo match the product.
 * Both demos show a Sample badge and carry a SAMPLE stamp (see isSampleLike).
 *
 * The first run also installs the firm's letterhead logo if none is set.
 *
 * Run:
 *   NODE_OPTIONS=--conditions=react-server \
 *   npx tsx --env-file=.env.local scripts/seed-demo-orgs.mts
 *
 * Safe to run again: the two demo rows are replaced, nothing else is touched.
 * Delete them with `--remove`. This writes to whichever database
 * NEON_DATABASE_URL points at.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { putFile, removeFile } from "../lib/rmi/files";
import { query } from "../lib/rmi/pg";
import { buildSamples } from "../lib/rmi/samples";
import { changeSettings, readSettings, replaceSamples } from "../lib/rmi/store-neon";

const DEMOS = [
  {
    from: "Ngong Hills Printers",
    id: "RMI-DEMOSC",
    token: "demo-token-scored",
    email: "demo.scored@example.org",
    organisation: "Demo Scored Org (unpaid)",
  },
  {
    from: "Savannah Renewable Energy",
    id: "RMI-DEMOFN",
    token: "demo-token-complete",
    email: "demo.complete@example.org",
    organisation: "Demo Complete Org (paid)",
  },
] as const;

const ids = DEMOS.map((d) => d.id);

async function remove() {
  await query(`delete from rmi_assessments where id = any($1::text[])`, [ids]);
}

/** A stable uuid per (demo, role), so a re-run lands on the same rows. */
function uuidFor(seed: string): string {
  const h = createHash("sha1").update(`rmi-demo:${seed}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

if (process.argv.includes("--remove")) {
  await remove();
  console.log("Demo organisations removed.");
  process.exit(0);
}

const { assessments, responses } = buildSamples(new Date(), ["default"]);
const picked = DEMOS.map((d) => {
  const a = assessments.find((x) => x.profile.organisation === d.from);
  if (!a) throw new Error(`Sample case "${d.from}" not found.`);
  return { d, a };
});

const outAssessments = picked.map(({ d, a }) => {
  const tokenMap = new Map<string, string>();
  const shares = a.shares.map((s, k) => {
    const token = `${d.token}-share-${k + 1}`;
    tokenMap.set(s.token, token);
    return { ...s, id: uuidFor(`${d.id}-share-${k + 1}`), token };
  });
  const merchantReference = a.payment.merchantReference ? `${d.id}-DEMO` : null;
  return {
    assessment: {
      ...a,
      id: d.id,
      token: d.token,
      profile: { ...a.profile, email: d.email, organisation: d.organisation },
      shares,
      report: null,
      payment: { ...a.payment, merchantReference },
    },
    tokenMap,
    from: a.id,
  };
});

const outResponses = responses.flatMap((r) => {
  const hit = outAssessments.find((o) => o.from === r.assessmentId);
  if (!hit) return [];
  const token = hit.tokenMap.get(r.shareToken)!;
  const k = hit.assessment.shares.findIndex((s) => s.token === token);
  return [
    {
      ...r,
      id: uuidFor(`${hit.assessment.id}-response-${k + 1}`),
      assessmentId: hit.assessment.id,
      shareToken: token,
    },
  ];
});

await remove();
// Load through the sample path (the only bulk loader), naming a company that
// does not exist so no real sample is cleared, then unflag the demo rows.
await replaceSamples(
  outAssessments.map((o) => o.assessment),
  outResponses,
  ["__none__"],
);
await query(`update rmi_assessments set sample = false where id = any($1::text[])`, [ids]);
await query(
  `update rmi_stakeholder_responses set sample = false where assessment_id = any($1::text[])`,
  [ids],
);

// An earlier version of this script stored a hand-drawn PDF; drop it.
await removeFile("issued/RMI-DEMOFN-demo.pdf").catch(() => {});

// The firm's letterhead logo, from the original sample reports. Installed only
// when none has been uploaded, so a logo an admin chose is never replaced.
{
  const settings = await readSettings("default");
  if (!settings.brand?.logo) {
    const bytes = new Uint8Array(readFileSync(new URL("./assets/rejuvenate-logo.png", import.meta.url)));
    const path = `brand/logo-${Date.now()}.png`;
    await putFile(path, bytes, "image/png");
    await changeSettings((cur) => ({
      ...cur,
      brand: { ...cur.brand, logo: { path, width: 1000, height: 257, uploadedAt: new Date().toISOString(), uploadedBy: "demo seed" } },
    }));
    console.log("Letterhead logo installed.");
  }
}

console.log("Demo organisations ready:");
for (const o of outAssessments) {
  const a = o.assessment;
  console.log(
    `  ${a.profile.email}  ${a.id}  ${a.payment.status}  report=none`,
  );
}
process.exit(0);
