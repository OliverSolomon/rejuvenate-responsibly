import { type Answer, type Answers, isAnswered } from "./answers";
import {
  computeRows,
  DEFAULT_CONTEXT,
  type Context,
  type Row,
} from "./readiness";
import { PILLAR_ORDER, SECTIONS, questionsFor, type Question, type SectionId } from "./questions";

export type { Answer, Answers };

export type Tier = {
  name: "Bronze" | "Silver" | "Gold" | "Platinum";
  min: number;
  level: "Emerging" | "Adequate" | "Strategic" | "Excellent";
  blurb: string;
};

export const TIERS: Tier[] = [
  {
    name: "Bronze",
    min: 0,
    level: "Emerging",
    blurb:
      "Foundations are being laid. The priority is putting policy and ownership in place before chasing metrics.",
  },
  {
    name: "Silver",
    min: 55,
    level: "Adequate",
    blurb:
      "Practices exist and are working, but depth and assurance are uneven across pillars.",
  },
  {
    name: "Gold",
    min: 72,
    level: "Strategic",
    blurb:
      "Sustainability is integrated into strategy and governance, with credible disclosure behind it.",
  },
  {
    name: "Platinum",
    min: 87,
    level: "Excellent",
    blurb:
      "Sector-leading practice with independent assurance and disclosure that would survive external scrutiny.",
  },
];

export function tierFor(score: number): Tier {
  return [...TIERS].reverse().find((t) => score >= t.min) ?? TIERS[0];
}

export type SectionResult = {
  id: SectionId;
  title: string;
  short: string;
  /** 0 to 100. Share of that section's weight where the base practice exists. */
  coverage: number;
  /** 0 to 100. Share where the deeper follow-up practice also exists. */
  depth: number;
  /** 0 to 100. The blended pillar score. */
  score: number;
  level: Tier["level"];
  answered: number;
  total: number;
};

export type ScoreResult = {
  /** 0 to 100 overall, the average of coverage and depth. */
  overall: number;
  coverage: number;
  depth: number;
  tier: Tier;
  sections: SectionResult[];
  /** Topics answered "no" at the base question, heaviest first. */
  gaps: { topic: string; question: string; section: SectionId; weight: number; points: number }[];
  /** Topics answered "yes" but without the deeper practice. */
  nearMisses: { topic: string; followUp: string; section: SectionId; weight: number; points: number }[];
  answered: number;
  total: number;
};

function levelFor(score: number): Tier["level"] {
  if (score >= 87) return "Excellent";
  if (score >= 72) return "Strategic";
  if (score >= 55) return "Adequate";
  return "Emerging";
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The headline RMI score for the four pillars, which is what the Bronze to
 * Platinum tier is read from. It runs on the same engine as the IFRS readiness
 * (see readiness.ts): out-of-scope and not-applicable questions leave the pool,
 * a partial answer earns the partial factor, and dual-lens questions carry the
 * country multiplier. With every question in scope and only yes and no answers
 * it is exactly the workbook score: the mean of coverage and depth.
 */
export function scoreAssessment(
  answers: Answers,
  audience: "client" | "stakeholder" = "client",
  ctx: Context = DEFAULT_CONTEXT,
): ScoreResult {
  const pillarQs = questionsFor(audience).filter((q) => (PILLAR_ORDER as SectionId[]).includes(q.section));
  const rows = computeRows(pillarQs, answers, ctx);
  const w = ctx.settings.baseWeightShare;

  const sum = (list: Row[], key: "baseScore" | "followScore" | "adjBase" | "adjFollow") =>
    list.reduce((acc, r) => acc + r[key], 0);
  const pct = (earned: number, max: number) => (max > 0 ? round1((earned / max) * 100) : 0);

  const sections: SectionResult[] = PILLAR_ORDER.map((id) => {
    const here = rows.filter((r) => r.section === id && r.inScope);
    const coverage = pct(sum(here, "baseScore"), sum(here, "adjBase"));
    const depth = pct(sum(here, "followScore"), sum(here, "adjFollow"));
    const score = round1(coverage * w + depth * (1 - w));
    const meta = SECTIONS.find((s) => s.id === id)!;
    return {
      id,
      title: meta.title,
      short: meta.short,
      coverage,
      depth,
      score,
      level: levelFor(score),
      answered: here.filter((r) => r.base !== null).length,
      total: here.length,
    };
  });

  const scoped = rows.filter((r) => r.inScope);
  const coverage = round1(sum(scoped, "baseScore"));
  const depth = round1(sum(scoped, "followScore"));
  const overall = round1(coverage * w + depth * (1 - w));

  const gaps: ScoreResult["gaps"] = [];
  const nearMisses: ScoreResult["nearMisses"] = [];
  for (const r of scoped) {
    if (r.base === "no") {
      gaps.push({ topic: r.topic, question: r.question, section: r.section, weight: r.effWeight, points: round1(r.gap) });
    } else if ((r.base === "yes" || r.base === "partial") && r.followUp && r.follow !== "yes" && r.follow !== "na") {
      nearMisses.push({
        topic: r.topic,
        followUp: r.followUp,
        section: r.section,
        weight: r.effWeight,
        points: round1(r.gap),
      });
    }
  }

  return {
    overall,
    coverage,
    depth,
    tier: tierFor(overall),
    sections,
    gaps: gaps.sort((a, b) => b.points - a.points),
    nearMisses: nearMisses.sort((a, b) => b.points - a.points),
    answered: scoped.filter((r) => r.base !== null).length,
    total: scoped.length,
  };
}

/** How far apart the client's self-view and the stakeholder consensus sit. */
export function perceptionGap(
  client: ScoreResult,
  stakeholder: ScoreResult,
): { section: SectionId; title: string; delta: number }[] {
  return client.sections.map((c) => {
    const s = stakeholder.sections.find((x) => x.id === c.id);
    return {
      section: c.id,
      title: c.title,
      delta: Math.round((c.score - (s?.score ?? 0)) * 10) / 10,
    };
  });
}

export function isComplete(answers: Answers, questions: Question[]): boolean {
  return questions.every((q) => isAnswered(answers[q.id]));
}
