import type { Answers, EvidenceFile, Response } from "./answers";
import { consolidateStakeholders } from "./consolidate";
import { PILLAR_ORDER, SECTIONS, type SectionId } from "./questions";
import { context, entityOf, readinessFor, type Readiness } from "./readiness";
import { scoreAssessment, type Tier } from "./scoring";
import { resolveScoring, type ScoringSettings } from "./scoring-settings";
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
  ref: string;
  sdg: string | null;
  gri: string | null;
  /** Yes or partial. */
  response: Response;
  /** Whether the deeper practice was also confirmed, so the audit trail can say how strong the claim is. */
  deep: boolean | null;
  evidenceRef: string;
  files: EvidenceFile[];
};

export type ShareView = {
  name: string;
  relationship: string;
  invitedAt: string;
  respondedAt: string | null;
  /** The invitation never arrived and has not been answered some other way. */
  undelivered: boolean;
};

/** The parts of the view that follow from the answers, so the browser can recompute them as answers change. */
export type Live = {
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
  consensus: { overall: number; tier: Tier["name"]; level: Level } | null;
  /** Overall self score minus overall stakeholder score. */
  perceptionGap: number | null;
  evidence: EvidenceRowView[];
  /** Every domain, the IFRS ones included, scored on the shared engine. */
  ready: { client: Readiness; stakeholder: Readiness | null };
};

export type RespondentView = Live & {
  id: string;
  token: string;
  organisation: string;
  /** A demo organisation, so the page can say so. */
  sample: boolean;
  contactName: string;
  sector: string;
  status: "draft" | "submitted";
  submittedAt: string | null;
  stakeholders: {
    invited: number;
    received: number;
    /** Null until someone has answered. */
    consensus: { overall: number; tier: Tier["name"]; level: Level } | null;
    /** Overall self score minus overall stakeholder score. */
    perceptionGap: number | null;
    shares: ShareView[];
  };
  report: { exists: boolean; sent: boolean };
  workspace: Workspace;
  /** What the browser needs to recompute `Live` after an edit. */
  answers: Answers;
  stakeholderAnswers: Answers | null;
  scoring: ScoringSettings;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export type LiveInputs = {
  answers: Answers;
  /** The consolidated stakeholder answers, or null before anyone has answered. */
  stakeholderAnswers: Answers | null;
  workspace: Workspace;
  scoring: ScoringSettings;
  submitted: boolean;
};

/**
 * Everything that follows from the answers. Pure, so the server runs it to
 * render the page and the browser runs it again on each edit.
 */
export function computeLive(input: LiveInputs): Live {
  const ctx = context(entityOf(input.workspace), input.scoring);
  const self = scoreAssessment(input.answers, "client", ctx);
  const theirs = input.stakeholderAnswers ? scoreAssessment(input.stakeholderAnswers, "stakeholder", ctx) : null;
  const ready = {
    client: readinessFor(input.answers, "client", ctx),
    stakeholder: input.stakeholderAnswers ? readinessFor(input.stakeholderAnswers, "stakeholder", ctx) : null,
  };
  const short = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.short ?? id;

  const asGap = (g: {
    topic: string;
    question?: string;
    followUp?: string;
    section: SectionId;
    points: number;
  }): GapView => ({
    topic: g.topic,
    question: g.question ?? g.followUp ?? "",
    section: g.section,
    sectionShort: short(g.section),
    points: round1(g.points),
    ...(g.followUp ? { followUp: g.followUp } : {}),
  });

  const affirmedRows = ready.client.rows.filter(
    (r) => r.inScope && (r.base === "yes" || r.base === "partial"),
  );

  const pillars: PillarView[] = PILLAR_ORDER.map((id) => {
    const meta = SECTIONS.find((s) => s.id === id)!;
    const mine = self.sections.find((s) => s.id === id)!;
    const other = theirs?.sections.find((s) => s.id === id);
    const here = affirmedRows.filter((r) => r.section === id);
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
      affirmed: here.length,
      documented: here.filter((r) => r.hasEvidence).length,
    };
  });

  const evidence: EvidenceRowView[] = affirmedRows.map((r) => {
    const a = input.answers[r.id];
    return {
      id: r.id,
      section: r.section,
      topic: r.topic,
      question: r.question,
      ref: r.ref,
      sdg: r.sdg,
      gri: r.gri,
      response: r.base as Response,
      deep: r.followUp ? (a?.followUp ?? null) : null,
      evidenceRef: r.evidenceRef,
      files: a?.evidence ?? [],
    };
  });

  return {
    answered: ready.client.answered,
    total: ready.client.inScope,
    score: input.submitted
      ? {
          overall: self.overall,
          coverage: self.coverage,
          depth: self.depth,
          tier: { name: self.tier.name, level: self.tier.level, blurb: self.tier.blurb },
        }
      : null,
    pillars,
    gaps: self.gaps.map(asGap),
    nearMisses: self.nearMisses.map(asGap),
    stakeholderGaps: theirs ? theirs.gaps.map(asGap) : [],
    consensus: theirs ? { overall: theirs.overall, tier: theirs.tier.name, level: theirs.tier.level } : null,
    perceptionGap: theirs ? round1(self.overall - theirs.overall) : null,
    evidence,
    ready,
  };
}

export function buildRespondentView(
  assessment: Assessment,
  responses: StakeholderResponse[],
  scoringSettings?: Partial<ScoringSettings>,
): RespondentView {
  const scoring = resolveScoring(scoringSettings);
  const workspace = assessment.workspace ?? {};
  const stakeholderAnswers = responses.length > 0 ? consolidateStakeholders(responses) : null;
  const live = computeLive({
    answers: assessment.answers,
    stakeholderAnswers,
    workspace,
    scoring,
    submitted: assessment.status === "submitted",
  });

  return {
    ...live,
    id: assessment.id,
    token: assessment.token,
    organisation: assessment.profile.organisation,
    sample: isSampleLike(assessment),
    contactName: assessment.profile.contactName,
    sector: assessment.profile.sector,
    status: assessment.status,
    submittedAt: assessment.submittedAt,
    stakeholders: {
      invited: assessment.shares.length,
      received: responses.length,
      consensus: live.consensus,
      perceptionGap: live.perceptionGap,
      shares: assessment.shares.map((s) => ({
        name: s.name,
        relationship: s.relationship,
        invitedAt: s.invitedAt,
        respondedAt: s.respondedAt,
        undelivered: isUndelivered(s),
      })),
    },
    report: {
      exists: Boolean(assessment.report),
      sent: Boolean(assessment.report?.sentAt),
    },
    workspace,
    answers: assessment.answers,
    stakeholderAnswers,
    scoring,
  };
}
