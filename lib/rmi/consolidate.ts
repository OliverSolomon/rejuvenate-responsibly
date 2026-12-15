import type { Answers } from "./scoring";

/**
 * Collapses several stakeholders into the single view the dashboard scores.
 *
 * Each question takes the majority answer, and a tie counts as a yes. The follow-up is decided the same
 * way among the people who said yes to the main question, so a consolidated
 * view can earn depth points and its overall score runs from 0 to 100, like
 * the self-assessment it is compared with.
 *
 * The report, the sample data and the respondent dashboard all use this, so the
 * stakeholder score reads the same everywhere. Consolidating on the main
 * question alone would cap it at 50 and make stakeholders look less impressed
 * than they are next to a self score out of 100.
 */
export function consolidateStakeholders(responses: { answers: Answers }[]): Answers {
  const base = new Map<string, { yes: number; total: number }>();
  const deep = new Map<string, { yes: number; total: number }>();

  for (const r of responses) {
    for (const [qid, a] of Object.entries(r.answers)) {
      if (a.base == null) continue;

      const b = base.get(qid) ?? { yes: 0, total: 0 };
      b.total += 1;
      if (a.base) b.yes += 1;
      base.set(qid, b);

      if (a.base && a.followUp != null) {
        const d = deep.get(qid) ?? { yes: 0, total: 0 };
        d.total += 1;
        if (a.followUp) d.yes += 1;
        deep.set(qid, d);
      }
    }
  }

  const consolidated: Answers = {};
  for (const [qid, b] of base) {
    const yes = b.yes * 2 >= b.total;
    const d = deep.get(qid);
    consolidated[qid] = {
      base: yes,
      followUp: yes && d ? d.yes * 2 >= d.total : null,
    };
  }
  return consolidated;
}
