import { baseResponse, followResponse, hasEvidence, type Answers, type Response } from "./answers";
import { SECTIONS, questionsFor, type Question, type SectionId } from "./questions";
import { sectorLabel } from "./question-meta";
import {
  bandFor,
  DEFAULT_SCORING,
  type BandName,
  type ScoringSettings,
} from "./scoring-settings";
import { SASB_OPTIONS, type Materiality, type SasbIndustry } from "./workspace";

/**
 * The scoring engine.
 *
 * One rule set for every question, whichever pillar or domain it sits in:
 *
 *  1. A question is in scope or out. Out when it is aimed at another sector,
 *     when it is about a group and the entity is a single-country one, or when
 *     it is a dual-lens (impact) question and the entity chose pure ISSB
 *     materiality.
 *  2. A question answered Not applicable drops out of the pool the same way.
 *  3. The weights of what remains are re-normalised to 100, separately for the
 *     main question and for the follow-up, so leaving something out never
 *     makes an organisation look worse or better than the questions that apply.
 *  4. Dual-lens questions are weighted by the primary country's multiplier.
 *  5. Yes earns the full share, Partial earns the partial factor, anything else
 *     earns nothing. The follow-up only earns when the main answer is Yes or
 *     Partial.
 *  6. The combined score is the main score and the follow-up score, blended by
 *     the base weight share.
 *
 * Pure: no storage, no environment. Everything it needs is passed in.
 */

export type Entity = {
  sasb?: SasbIndustry | string;
  footprint?: "single" | "multi";
  /** Other countries it operates in. Used only to infer a group when the footprint was never chosen. */
  additionalCountries?: string[];
  materiality?: Materiality;
  /** ISO code of the primary reporting country. */
  country?: string;
};

export type Context = { entity: Entity; settings: ScoringSettings };

export const DEFAULT_CONTEXT: Context = { entity: {}, settings: DEFAULT_SCORING };

/** The parts of a workspace that decide scope and the multiplier. */
export function entityOf(workspace: { sasb?: string; footprint?: "single" | "multi"; additionalCountries?: string[]; materiality?: Materiality; country?: string } | undefined | null): Entity {
  const w = workspace ?? {};
  return {
    sasb: w.sasb,
    footprint: w.footprint,
    additionalCountries: w.additionalCountries,
    materiality: w.materiality,
    country: w.country,
  };
}

export function context(entity: Entity | undefined | null, settings?: ScoringSettings): Context {
  return { entity: entity ?? {}, settings: settings ?? DEFAULT_SCORING };
}

export function sectorGroupOf(sasb: string | undefined): string {
  return SASB_OPTIONS.find((o) => o.value === sasb)?.group ?? "ALL";
}

export function isGroup(entity: Entity): boolean {
  if (entity.footprint) return entity.footprint === "multi";
  return (entity.additionalCountries?.length ?? 0) > 0;
}

/** Why a question does not apply to this entity, or null when it does. */
export function scopeNote(q: Question, entity: Entity): string | null {
  if (q.section === "group" && !isGroup(entity)) {
    return "A group question. You reported as a single-country entity.";
  }
  if (entity.materiality === "issb" && q.lens === "dual") {
    return "A dual-lens impact question. Pure ISSB materiality leaves it out.";
  }
  const group = sectorGroupOf(entity.sasb);
  const tag = (q.sectorTag || "ALL").trim();
  if (group !== "ALL" && tag !== "ALL") {
    const ok =
      tag === "FIN" ? group === "FIN" : tag === "NONFIN" ? group !== "FIN" : tag.split(",").map((s) => s.trim()).includes(group);
    if (!ok) return `Aimed at ${sectorLabel(tag).toLowerCase()}. Your industry is outside that.`;
  }
  return null;
}

export const inScope = (q: Question, entity: Entity): boolean => scopeNote(q, entity) === null;

/** The multiplier that applies to dual-lens questions for this entity. */
export function multiplierFor(ctx: Context): number {
  const code = (ctx.entity.country ?? "KE").toUpperCase();
  return ctx.settings.multipliers[code] ?? 1;
}

export type Row = Question & {
  base: Response | null;
  follow: Response | null;
  evidenceRef: string;
  evidenceFiles: number;
  hasEvidence: boolean;
  inScope: boolean;
  scopeNote: string | null;
  /** The weight after the multiplier. */
  effWeight: number;
  /** Share of 100 this question's main answer can earn, among what is in scope. */
  adjBase: number;
  adjFollow: number;
  /** Earned, in the same 0 to 100 units. */
  baseScore: number;
  followScore: number;
  /** What is still on the table, in points of the combined score. */
  gap: number;
};

export function computeRows(questions: Question[], answers: Answers, ctx: Context = DEFAULT_CONTEXT): Row[] {
  const { settings } = ctx;
  const mult = multiplierFor(ctx);
  const share = settings.baseWeightShare;

  const staged = questions.map((q) => {
    const a = answers[q.id];
    const note = scopeNote(q, ctx.entity);
    const base = baseResponse(a);
    const follow = followResponse(a);
    const effWeight = q.weight * (q.lens === "dual" ? mult : 1);
    const baseEligible = note === null && base !== "na";
    const followEligible = baseEligible && follow !== "na" && Boolean(q.followUp);
    return { q, a, note, base, follow, effWeight, baseEligible, followEligible };
  });

  const basePool = staged.reduce((s, x) => s + (x.baseEligible ? x.effWeight : 0), 0);
  const followPool = staged.reduce((s, x) => s + (x.followEligible ? x.effWeight : 0), 0);

  return staged.map((x) => {
    const adjBase = basePool > 0 && x.baseEligible ? (x.effWeight / basePool) * 100 : 0;
    const adjFollow = followPool > 0 && x.followEligible ? (x.effWeight / followPool) * 100 : 0;

    let baseScore = 0;
    if (x.baseEligible) {
      if (x.base === "yes") baseScore = adjBase;
      else if (x.base === "partial") baseScore = adjBase * settings.partialFactor;
    }

    let followScore = 0;
    if (x.followEligible && (x.base === "yes" || x.base === "partial")) {
      if (x.follow === "yes") followScore = adjFollow;
      else if (x.follow === "partial") followScore = adjFollow * settings.partialFactor;
    }

    const gap =
      x.note === null
        ? Math.max(0, (adjBase - baseScore) * share + (adjFollow - followScore) * (1 - share))
        : 0;

    return {
      ...x.q,
      base: x.base,
      follow: x.follow,
      evidenceRef: (x.a?.evidenceRef ?? "").trim(),
      evidenceFiles: x.a?.evidence?.length ?? 0,
      hasEvidence: hasEvidence(x.a),
      inScope: x.note === null,
      scopeNote: x.note,
      effWeight: x.effWeight,
      adjBase,
      adjFollow,
      baseScore,
      followScore,
      gap,
    };
  });
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export type Totals = {
  /** 0 to 100. */
  base: number;
  follow: number;
  combined: number;
  band: BandName;
};

export function totals(rows: Row[], settings: ScoringSettings): Totals {
  const base = rows.reduce((s, r) => s + r.baseScore, 0);
  const follow = rows.reduce((s, r) => s + r.followScore, 0);
  const combined = base * settings.baseWeightShare + follow * (1 - settings.baseWeightShare);
  return { base, follow, combined, band: bandFor(combined / 100, settings) ?? "Baseline" };
}

export type DomainRow = {
  id: SectionId;
  title: string;
  short: string;
  kind: "pillar" | "ifrs";
  inScope: number;
  total: number;
  answered: number;
  /** Shares of the whole assessment this domain carries, and earns. */
  max: number;
  base: number;
  follow: number;
  /** 0 to 100 within the domain. Null when nothing in it is in scope. */
  readiness: number | null;
  baseReadiness: number | null;
  band: BandName | null;
};

export function domainRows(rows: Row[], settings: ScoringSettings): DomainRow[] {
  const w = settings.baseWeightShare;
  return SECTIONS.map((s) => {
    const here = rows.filter((r) => r.section === s.id);
    const scoped = here.filter((r) => r.inScope);
    const max = scoped.reduce((a, r) => a + r.adjBase, 0);
    const maxFollow = scoped.reduce((a, r) => a + r.adjFollow, 0);
    const base = scoped.reduce((a, r) => a + r.baseScore, 0);
    const follow = scoped.reduce((a, r) => a + r.followScore, 0);
    const denom = max * w + maxFollow * (1 - w);
    const readiness = denom > 0 ? ((base * w + follow * (1 - w)) / denom) * 100 : null;
    return {
      id: s.id,
      title: s.title,
      short: s.short,
      kind: s.kind,
      inScope: scoped.length,
      total: here.length,
      answered: scoped.filter((r) => r.base !== null).length,
      max,
      base,
      follow,
      readiness: readiness === null ? null : round1(readiness),
      baseReadiness: max > 0 ? round1((base / max) * 100) : null,
      band: readiness === null ? null : bandFor(readiness / 100, settings),
    };
  });
}

export type GapRow = {
  rank: number;
  id: string;
  section: SectionId;
  domain: string;
  topic: string;
  question: string;
  response: Response | null;
  /** In points of the combined score. */
  points: number;
  evidenceRef: string;
  hasEvidence: boolean;
  ref: string;
  /** The main answer is in place and what is missing is the deeper step. */
  followUpOnly: boolean;
  followUp: string | null;
};

export function topGaps(rows: Row[], limit = 10): GapRow[] {
  return rows
    .filter((r) => r.inScope && r.gap > 0.0001)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, limit)
    .map((r, i) => ({
      rank: i + 1,
      id: r.id,
      section: r.section,
      domain: SECTIONS.find((s) => s.id === r.section)?.title ?? r.section,
      topic: r.topic,
      question: r.question,
      response: r.base,
      points: round1(r.gap),
      evidenceRef: r.evidenceRef,
      hasEvidence: r.hasEvidence,
      ref: r.ref,
      followUpOnly: (r.base === "yes" || r.base === "partial") && r.follow !== "yes",
      followUp: r.followUp,
    }));
}

export type EvidenceCoverage = {
  id: SectionId;
  title: string;
  /** Answered yes or partial, in scope. */
  affirmed: number;
  withEvidence: number;
  files: number;
  percent: number | null;
};

export function evidenceCoverage(rows: Row[]): EvidenceCoverage[] {
  return SECTIONS.map((s) => {
    const affirmed = rows.filter(
      (r) => r.section === s.id && r.inScope && (r.base === "yes" || r.base === "partial"),
    );
    const withEvidence = affirmed.filter((r) => r.hasEvidence);
    return {
      id: s.id,
      title: s.title,
      affirmed: affirmed.length,
      withEvidence: withEvidence.length,
      files: affirmed.reduce((a, r) => a + r.evidenceFiles, 0),
      percent: affirmed.length ? Math.round((withEvidence.length / affirmed.length) * 100) : null,
    };
  });
}

export type Readiness = {
  audience: "client" | "stakeholder";
  rows: Row[];
  totals: Totals;
  domains: DomainRow[];
  gaps: GapRow[];
  evidence: EvidenceCoverage[];
  inScope: number;
  total: number;
  answered: number;
  multiplier: number;
};

/** The whole picture for one questionnaire: every domain, with the IFRS ones included. */
export function readinessFor(
  answers: Answers,
  audience: "client" | "stakeholder",
  ctx: Context = DEFAULT_CONTEXT,
): Readiness {
  const rows = computeRows(questionsFor(audience), answers, ctx);
  const scoped = rows.filter((r) => r.inScope);
  return {
    audience,
    rows,
    totals: totals(rows, ctx.settings),
    domains: domainRows(rows, ctx.settings),
    gaps: topGaps(rows, 10),
    evidence: evidenceCoverage(rows),
    inScope: scoped.length,
    total: rows.length,
    answered: scoped.filter((r) => r.base !== null).length,
    multiplier: multiplierFor(ctx),
  };
}
