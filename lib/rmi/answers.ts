/**
 * What a person said to one question, and the small rules for changing it.
 *
 * The first version of the assessment was strictly yes or no, and every answer
 * saved so far is stored that way: `base` and `followUp` as booleans. A third
 * and fourth choice, Partial and Not applicable, are layered on top as a level
 * beside the boolean, so nothing already stored needs to change and anything
 * that only understands yes and no still reads a sensible answer:
 *
 *   Yes             base: true
 *   Partial         base: true,  baseLevel: "partial"
 *   No              base: false
 *   Not applicable  base: false, baseLevel: "na"
 *
 * The follow-up works the same way with `followUp` and `followLevel`.
 */

export type Response = "yes" | "partial" | "no" | "na";

export const RESPONSE_LABEL: Record<Response, string> = {
  yes: "Yes",
  partial: "Partial",
  no: "No",
  na: "N/A",
};

export const RESPONSE_ORDER: Response[] = ["yes", "partial", "no", "na"];

/** A file attached to an answer as proof. The bytes live in file storage, never in the answers. */
export type EvidenceFile = {
  /** Storage path, under evidence/<assessment id>/. */
  path: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
};

export const MAX_EVIDENCE_FILES = 5;

export type Answer = {
  /** Answer to the primary question. */
  base: boolean | null;
  /** Answer to the follow-up. Only asked when the primary answer is yes or partial. */
  followUp: boolean | null;
  baseLevel?: "partial" | "na";
  followLevel?: "partial" | "na";
  /**
   * Where the proof for an affirmative answer can be found, such as a policy
   * title or a folder reference. It plays no part in the score. It feeds the
   * audit trail, which says how much of a claim could be shown to an assessor.
   */
  evidenceRef?: string;
  /** Files attached as proof. */
  evidence?: EvidenceFile[];
};

export type Answers = Record<string, Answer>;

export function baseResponse(a: Answer | undefined): Response | null {
  if (!a || a.base == null) return a?.baseLevel === "na" ? "na" : null;
  if (a.baseLevel === "na") return "na";
  if (a.base) return a.baseLevel === "partial" ? "partial" : "yes";
  return "no";
}

export function followResponse(a: Answer | undefined): Response | null {
  if (!a) return null;
  if (a.followLevel === "na") return "na";
  if (a.followUp == null) return null;
  if (a.followUp) return a.followLevel === "partial" ? "partial" : "yes";
  return "no";
}

/** Whether the primary question has been answered, which includes "not applicable". */
export function isAnswered(a: Answer | undefined): boolean {
  return baseResponse(a) !== null;
}

/** Answered yes or partially: the cases where there is something to prove and a deeper question to ask. */
export function isAffirmed(a: Answer | undefined): boolean {
  const r = baseResponse(a);
  return r === "yes" || r === "partial";
}

export function hasEvidence(a: Answer | undefined): boolean {
  return Boolean(a?.evidenceRef?.trim()) || (a?.evidence?.length ?? 0) > 0;
}

/** The answer after the primary question is set. Anything beneath a no or n/a is cleared. */
export function withBase(prev: Answer | undefined, r: Response): Answer {
  const next: Answer = { ...prev, base: r === "yes" || r === "partial", followUp: prev?.followUp ?? null };
  delete next.baseLevel;
  if (r === "partial") next.baseLevel = "partial";
  if (r === "na") next.baseLevel = "na";
  if (r === "no" || r === "na") {
    next.followUp = null;
    delete next.followLevel;
  }
  return next;
}

export function withFollow(prev: Answer | undefined, r: Response): Answer {
  const next: Answer = {
    ...prev,
    base: prev?.base ?? true,
    followUp: r === "yes" || r === "partial",
  };
  delete next.followLevel;
  if (r === "partial") next.followLevel = "partial";
  if (r === "na") next.followLevel = "na";
  return next;
}

const LEVELS = new Set(["partial", "na"]);

/** Keeps only what an answer can hold, so whatever the browser sends cannot grow the record. */
export function cleanAnswer(input: unknown): Answer | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const flag = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
  const out: Answer = { base: flag(raw.base), followUp: flag(raw.followUp) };
  if (typeof raw.baseLevel === "string" && LEVELS.has(raw.baseLevel)) out.baseLevel = raw.baseLevel as "partial" | "na";
  if (typeof raw.followLevel === "string" && LEVELS.has(raw.followLevel)) out.followLevel = raw.followLevel as "partial" | "na";
  if (typeof raw.evidenceRef === "string" && raw.evidenceRef.trim()) out.evidenceRef = raw.evidenceRef.trim().slice(0, 240);
  if (Array.isArray(raw.evidence)) {
    const files = raw.evidence
      .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === "object")
      .filter((f) => typeof f.path === "string" && typeof f.name === "string")
      .slice(0, MAX_EVIDENCE_FILES)
      .map((f) => ({
        path: String(f.path),
        name: String(f.name).slice(0, 120),
        size: Number(f.size) || 0,
        type: String(f.type ?? "").slice(0, 80),
        uploadedAt: typeof f.uploadedAt === "string" ? f.uploadedAt : new Date().toISOString(),
      }));
    if (files.length) out.evidence = files;
  }
  return out;
}
