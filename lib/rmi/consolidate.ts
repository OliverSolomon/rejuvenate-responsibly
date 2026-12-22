import { baseResponse, followResponse, type Answers } from "./answers";

/**
 * Collapses several stakeholders into the single view the dashboard scores.
 *
 * Each question takes the majority answer, and a tie counts as a yes. A partial
 * answer counts as half a yes, and "not applicable" answers are set aside, so a
 * question nobody could answer drops out like it would for the organisation
 * itself. The follow-up is decided the same way among the people who said yes
 * or partial to the main question, so a consolidated view can earn depth points
 * and its overall score runs from 0 to 100, like the self-assessment it is
 * compared with.
 *
 * The report, the sample data and the respondent dashboard all use this, so the
 * stakeholder score reads the same everywhere. Consolidating on the main
 * question alone would cap it at 50 and make stakeholders look less impressed
 * than they are next to a self score out of 100.
 */
type Tally = { credit: number; full: number; total: number };

const empty = (): Tally => ({ credit: 0, full: 0, total: 0 });

function add(map: Map<string, Tally>, qid: string, r: "yes" | "partial" | "no") {
  const t = map.get(qid) ?? empty();
  t.total += 1;
  if (r === "yes") {
    t.credit += 1;
    t.full += 1;
  } else if (r === "partial") {
    t.credit += 0.5;
  }
  map.set(qid, t);
}

export function consolidateStakeholders(responses: { answers: Answers }[]): Answers {
  const base = new Map<string, Tally>();
  const deep = new Map<string, Tally>();
  const notApplicable = new Map<string, number>();

  for (const r of responses) {
    for (const [qid, a] of Object.entries(r.answers)) {
      const b = baseResponse(a);
      if (b === null) continue;
      if (b === "na") {
        notApplicable.set(qid, (notApplicable.get(qid) ?? 0) + 1);
        continue;
      }
      add(base, qid, b);

      if (b === "yes" || b === "partial") {
        const f = followResponse(a);
        if (f && f !== "na") add(deep, qid, f);
      }
    }
  }

  const consolidated: Answers = {};
  for (const [qid, b] of base) {
    const yes = b.credit * 2 >= b.total;
    // Carried by partial answers rather than clear yeses.
    const partial = yes && b.full * 2 < b.total;
    const d = deep.get(qid);
    const answer: Answers[string] = {
      base: yes,
      followUp: yes && d ? d.credit * 2 >= d.total : null,
    };
    if (partial) answer.baseLevel = "partial";
    if (yes && d && answer.followUp && d.full * 2 < d.total) answer.followLevel = "partial";
    consolidated[qid] = answer;
  }
  // Nobody who answered could say it applied to them.
  for (const qid of notApplicable.keys()) {
    if (!consolidated[qid]) consolidated[qid] = { base: false, followUp: null, baseLevel: "na" };
  }
  return consolidated;
}
