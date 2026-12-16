/**
 * Two real (not sample) organisations a tester can sign in as on the
 * respondent side. Sample data is hidden from respondent login on purpose, so
 * the dashboard's samples cannot be used for that.
 *
 *   demo.scored@example.org    submitted and scored, not paid, no report; four
 *                              stakeholders invited, two answered, two to come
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
 * `--only=RMI-DEMOSC` or `--only=RMI-DEMOFN` reseeds just that one. Without it both
 * are reset, which also deletes a report released on the complete one.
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

const ALL_DEMOS = [
  {
    from: "Ngong Hills Printers",
    id: "RMI-DEMOSC",
    token: "demo-token-scored",
    email: "demo.scored@example.org",
    organisation: "Demo Scored Org (unpaid)",
    // Four invited, two answered, two still to come.
    borrow: { from: "Savannah Renewable Energy", invited: 4, answered: 2 },
  },
  {
    from: "Savannah Renewable Energy",
    id: "RMI-DEMOFN",
    token: "demo-token-complete",
    email: "demo.complete@example.org",
    organisation: "Demo Complete Org (paid)",
  },
] as const;

// `--only=RMI-DEMOSC` reseeds one demo and leaves the other alone, so a report
// already released on the complete one is not thrown away.
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const DEMOS = ALL_DEMOS.filter((d) => !only || d.id === only);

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

const DAY = 86_400_000;

const built = picked.map(({ d, a }) => {
  // The scored demo borrows four invitations from a fuller sample, two of them
  // answered, so the stakeholder view shows some in and some still to come.
  const borrow = "borrow" in d ? d.borrow : undefined;
  const source = borrow ? assessments.find((x) => x.profile.organisation === borrow.from)! : a;
  const sourceShares = source.shares.slice(0, borrow?.invited ?? source.shares.length);
  const sourceResponses = responses.filter((r) => r.assessmentId === source.id);
  const invitedAt = new Date(a.submittedAt ?? a.createdAt).getTime();

  const shares = sourceShares.map((s, k) => {
    const answered = borrow ? k < borrow.answered : Boolean(s.respondedAt);
    return {
      ...s,
      id: uuidFor(`${d.id}-share-${k + 1}`),
      token: `${d.token}-share-${k + 1}`,
      ...(borrow
        ? {
            invitedAt: new Date(invitedAt).toISOString(),
            respondedAt: answered ? new Date(invitedAt + (k + 1) * 8 * 3_600_000).toISOString() : null,
            delivery: { status: "sent" as const, at: new Date(invitedAt).toISOString() },
          }
        : {}),
    };
  });

  const merchantReference = a.payment.merchantReference ? `${d.id}-DEMO` : null;
  const assessment = {
    ...a,
    id: d.id,
    token: d.token,
    profile: { ...a.profile, email: d.email, organisation: d.organisation },
    shares,
    report: null,
    payment: { ...a.payment, merchantReference },
    // When invitations went out, so the dashboard reads in order.
    updatedAt: new Date(Math.max(new Date(a.updatedAt).getTime(), invitedAt + DAY / 3)).toISOString(),
  };

  const answeredResponses = shares.flatMap((share, k) => {
    if (!share.respondedAt) return [];
    const original = sourceResponses.find((r) => r.shareToken === sourceShares[k].token);
    if (!original) return [];
    return [
      {
        ...original,
        id: uuidFor(`${d.id}-response-${k + 1}`),
        assessmentId: d.id,
        shareToken: share.token,
        createdAt: share.respondedAt,
      },
    ];
  });

  return { assessment, responses: answeredResponses };
});

const outAssessments = built.map((b) => ({ assessment: b.assessment }));
const outResponses = built.flatMap((b) => b.responses);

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
