"use client";

import { ResponseToggle } from "./response-toggle";
import { EvidenceField } from "./evidence-field";
import {
  baseResponse,
  followResponse,
  isAffirmed,
  type Answer,
  type EvidenceFile,
  type Response,
} from "@/lib/rmi/answers";
import { LENS_LABEL, LENS_NOTE } from "@/lib/rmi/question-meta";
import type { Question } from "@/lib/rmi/questions";

const CHIP = "rounded-full bg-forest-900/6 px-2 py-0.5";

export function QuestionRow({
  question,
  number,
  answer,
  scopeNote,
  onBase,
  onFollowUp,
  onRef,
  onFiles,
  getSession,
  flagged,
  /** Evidence is a client-side thing: stakeholders answering a survey have nothing to attach. */
  withEvidence = true,
}: {
  question: Question;
  number: number;
  answer: Answer | undefined;
  /** Why this question does not apply, or null when it does. */
  scopeNote: string | null;
  onBase: (value: Response) => void;
  onFollowUp: (value: Response) => void;
  onRef: (text: string) => void;
  onFiles: (files: EvidenceFile[]) => void;
  getSession: () => Promise<{ id: string; token: string } | null>;
  /** Highlighted because the person tried to submit while it was still open. */
  flagged: boolean;
  withEvidence?: boolean;
}) {
  const base = baseResponse(answer);
  const answered = base !== null;
  const affirmed = isAffirmed(answer);
  const showFollowUp = Boolean(question.followUp) && affirmed;
  const out = scopeNote !== null;

  return (
    <li
      id={`q-${question.id}`}
      className={`scroll-mt-40 border-b border-forest-900/8 px-4 py-6 transition-colors duration-300 sm:px-6 ${
        flagged ? "bg-clay-400/8" : out ? "bg-forest-900/[0.025]" : "bg-transparent"
      }`}
    >
      <div className={`grid gap-4 sm:grid-cols-[2rem_1fr_auto] sm:gap-5 ${out ? "opacity-60" : ""}`}>
        <span
          className={`hidden pt-0.5 font-[family-name:var(--font-serif)] text-lg tabular-nums sm:block ${
            answered ? "text-forest-700" : "text-forest-900/25"
          }`}
        >
          {String(number).padStart(2, "0")}
        </span>

        <div className="min-w-0">
          <p className="text-[0.8125rem] font-medium text-forest-900/55">{question.topic}</p>
          <p className="mt-1.5 text-[1.0625rem] leading-snug text-forest-900">{question.question}</p>
          <p className="mt-3 flex flex-wrap gap-2 text-[0.6875rem] text-forest-900/50">
            <span className={`${CHIP} font-medium ${out ? "" : "bg-lime-100 text-forest-700"}`}>
              {out ? "Out of scope" : "In scope"}
            </span>
            <span className={CHIP} title="IFRS S1 and S2 paragraphs this question answers to">
              {question.ref}
            </span>
            <span className={CHIP} title={LENS_NOTE[question.lens]}>
              {LENS_LABEL[question.lens]}
            </span>
            {question.sdg && question.sdg !== "N/A" && <span className={CHIP}>{question.sdg}</span>}
            {question.gri && question.gri !== "N/A" && <span className={CHIP}>{question.gri}</span>}
          </p>
          {out && <p className="mt-2 text-[0.8125rem] text-forest-900/60">{scopeNote}</p>}
        </div>

        {!out && (
          <div className="sm:pt-0.5">
            <ResponseToggle
              name={question.id}
              legend={question.question}
              value={base}
              onChange={onBase}
            />
          </div>
        )}
      </div>

      {showFollowUp && question.followUp && (
        <div className="mt-5 sm:ml-[3.25rem]">
          <div className="flex flex-col gap-4 rounded-2xl border border-forest-900/10 bg-lime-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5">
            <div className="min-w-0">
              <p className="eyebrow text-forest-700">Going one level deeper</p>
              <p className="mt-2 text-[0.9375rem] leading-snug text-forest-900">{question.followUp}</p>
            </div>
            <ResponseToggle
              name={`${question.id}-followup`}
              legend={question.followUp}
              value={followResponse(answer)}
              onChange={onFollowUp}
              size="sm"
              tone="muted"
            />
          </div>
        </div>
      )}

      {withEvidence && affirmed && !out && (
        <div className="sm:ml-[3.25rem]">
          <EvidenceField
            questionId={question.id}
            answer={answer}
            getSession={getSession}
            onRef={onRef}
            onFiles={onFiles}
            compact
          />
        </div>
      )}
    </li>
  );
}
