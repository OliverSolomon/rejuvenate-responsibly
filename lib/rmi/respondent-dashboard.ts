import { consolidateStakeholders } from "./consolidate";
import { SECTIONS, SECTION_ORDER, questionsFor, type SectionId } from "./questions";
import { scoreAssessment, type Tier } from "./scoring";
import type { Assessment, StakeholderResponse } from "./store-types";
import { isSampleLike, isUndelivered } from "./store-types";
import type { Workspace } from "./workspace";

/**
 * Everything the respondent dashboard shows, worked out once on the server and
 * handed to the browser as plain data.
 *
 * Pure: no storage, no environment. It takes an assessment and the responses
 * that came back for it, and gives the same answer every time, which is what
 * lets it be tested without a database.
 */

export type Level = Tier["level"];

export type PillarView = {
  id: SectionId;
  title: string;
  short: string;
  self: {
    coverage: number;
    depth: number;
    score: number;
    level: Level;
    answered: number;
    total: number;
  };
  /** Null until at least one stakeholder has answered. */
  stakeholder: { coverage: number; depth: number; score: number; level: Level } | null;
  /** Self minus stakeholders. Positive means they rate you lower than you rate yourself. */
  gap: number | null;
  /** Practices answered "yes", and how many of those have a document reference. */
  affirmed: number;
  documented: number;
};

export type GapView = {
  topic: string;
  question: string;
  section: SectionId;
  sectionShort: string;
  /** What fixing it is worth, in points on the 0 to 100 overall score. */
  points: number;
  /** For a practice that is in place but lacks its deeper step: what that step is. */
  followUp?: string;
};

export type EvidenceRowView = {
  id: string;
  section: SectionId;
  topic: string;
  question: string;
  sdg: string | null;
  gri: string | null;
  /** Whether the deeper practice was also confirmed, so the audit trail can say how strong the claim is. */
  deep: boolean | null;
  evidenceRef: string;
};

export type ShareView = {
  name: string;
  relationship: string;
  invitedAt: string;
  respondedAt: string | null;
  /** The invitation never arrived and has not been answered some other way. */
  undelivered: boolean;
};

export type RespondentView = {
  id: string;
  token: string;
  organisation: string;
  /** A demo organisation, so the page can say so. */
  sample: boolean;
  contactName: string;
  sector: string;
  status: "draft" | "submitted";
  submittedAt: string | null;
  answered: number;
  total: number;
  /** Null for a draft: a score on half an assessment would only mislead. */
  score: {
    overall: number;
    coverage: number;
    depth: number;
    tier: { name: Tier["name"]; level: Level; blurb: string };
  } | null;
  pillars: PillarView[];
  gaps: GapView[];
  nearMisses: GapView[];
  stakeholderGaps: GapView[];
  stakeholders: {
    invited: number;
    received: number;
    /** Null until someone has answered. */
    consensus: { overall: number; tier: Tier["name"]; level: Level } | null;
    /** Overall self score minus overall stakeholder score. */
    perceptionGap: number | null;
    shares: ShareView[];
  };
  evidence: EvidenceRowView[];
  report: { exists: boolean; sent: boolean };
  workspace: Workspace;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildRespondentView(
  assessment: Assessment,
  responses: StakeholderResponse[],
): RespondentView {
  const clientQs = questionsFor("client");
  const self = scoreAssessment(assessment.answers, "client");
  const submitted = assessment.status === "submitted";

  const clientWeight = clientQs.reduce((sum, q) => sum + q.weight, 0);
  const stakeQs = questionsFor("stakeholder");
  const stakeWeight = stakeQs.reduce((sum, q) => sum + q.weight, 0);
  const short = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.short ?? id;

  // A "no" gives up both the coverage and the depth point for that question, so
  // it is worth its whole share of the score. A "yes" without the deeper step
  // gives up only the depth half.
  const asGap = (
    g: { topic: string; question?: string; followUp?: string; section: SectionId; weight: number },
    total: number,
    share: number,
  ): GapView => ({
    topic: g.topic,
    question: g.question ?? g.followUp ?? "",
    section: g.section,
    sectionShort: short(g.section),
    points: round1((g.weight / total) * 100 * share),
    ...(g.followUp ? { followUp: g.followUp } : {}),
  });

  /* ----------------------------- stakeholders ----------------------------- */

  const received = responses.length;
  const consolidated = received > 0 ? consolidateStakeholders(responses) : null;
  const theirs = consolidated ? scoreAssessment(consolidated, "stakeholder") : null;

  /* ------------------------------- pillars -------------------------------- */

  const pillars: PillarView[] = SECTION_ORDER.map((id) => {
    const meta = SECTIONS.find((s) => s.id === id)!;
    const mine = self.sections.find((s) => s.id === id)!;
    const other = theirs?.sections.find((s) => s.id === id);

    const affirmedHere = clientQs.filter(
      (q) => q.section === id && assessment.answers[q.id]?.base === true,
    );
    return {
      id,
      title: meta.title,
      short: meta.short,
      self: {
        coverage: mine.coverage,
        depth: mine.depth,
        score: mine.score,
        level: mine.level,
        answered: mine.answered,
        total: mine.total,
      },
      stakeholder: other
        ? { coverage: other.coverage, depth: other.depth, score: other.score, level: other.level }
        : null,
      gap: other ? round1(mine.score - other.score) : null,
      affirmed: affirmedHere.length,
      documented: affirmedHere.filter((q) => (assessment.answers[q.id]?.evidenceRef ?? "").trim())
        .length,
    };
  });

  /* ------------------------------ audit trail ----------------------------- */

  const evidence: EvidenceRowView[] = clientQs
    .filter((q) => assessment.answers[q.id]?.base === true)
    .map((q) => {
      const a = assessment.answers[q.id];
      return {
        id: q.id,
        section: q.section,
        topic: q.topic,
        question: q.question,
        sdg: q.sdg,
        gri: q.gri,
        deep: q.followUp ? (a.followUp ?? null) : null,
        evidenceRef: (a.evidenceRef ?? "").trim(),
      };
    });

  return {
    id: assessment.id,
    token: assessment.token,
    organisation: assessment.profile.organisation,
    sample: isSampleLike(assessment),
    contactName: assessment.profile.contactName,
    sector: assessment.profile.sector,
    status: assessment.status,
    submittedAt: assessment.submittedAt,
    answered: self.answered,
    total: self.total,
    score: submitted
      ? {
          overall: self.overall,
          coverage: self.coverage,
          depth: self.depth,
          tier: { name: self.tier.name, level: self.tier.level, blurb: self.tier.blurb },
        }
      : null,
    pillars,
    gaps: self.gaps.map((g) => asGap(g, clientWeight, 1)),
    nearMisses: self.nearMisses.map((g) => asGap(g, clientWeight, 0.5)),
    stakeholderGaps: theirs ? theirs.gaps.map((g) => asGap(g, stakeWeight, 1)) : [],
    stakeholders: {
      invited: assessment.shares.length,
      received,
      consensus: theirs
        ? { overall: theirs.overall, tier: theirs.tier.name, level: theirs.tier.level }
        : null,
      perceptionGap: theirs ? round1(self.overall - theirs.overall) : null,
      shares: assessment.shares.map((s) => ({
        name: s.name,
        relationship: s.relationship,
        invitedAt: s.invitedAt,
        respondedAt: s.respondedAt,
        undelivered: isUndelivered(s),
      })),
    },
    evidence,
    report: {
      exists: Boolean(assessment.report),
      sent: Boolean(assessment.report?.sentAt),
    },
    workspace: assessment.workspace ?? {},
  };
}
