"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/select";
import {
  RESPONSE_LABEL,
  baseResponse,
  followResponse,
  isAffirmed,
  type Answers,
  type EvidenceFile,
  type Response,
} from "@/lib/rmi/answers";
import { LENS_LABEL, LENS_NOTE, sectorLabel } from "@/lib/rmi/question-meta";
import { SECTIONS } from "@/lib/rmi/questions";
import type { Row } from "@/lib/rmi/readiness";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import { EvidenceField } from "../evidence-field";
import { ResponseToggle } from "../response-toggle";
import { Empty, Panel, PanelHeading } from "./bits";

type Track = "clients" | "stakeholders";
type Scope = "in" | "all";

const CHIP = "rounded-full bg-forest-900/6 px-2 py-0.5";

export function QuestionsTab({
  view,
  answers,
  editable,
  onBase,
  onFollow,
  onRef,
  onFiles,
  onCommit,
}: {
  view: RespondentView;
  answers: Answers;
  /** False when the assessment has not been submitted, since the form is where the first answers are given. */
  editable: boolean;
  onBase: (questionId: string, value: Response) => void;
  onFollow: (questionId: string, value: Response) => void;
  onRef: (questionId: string, text: string) => void;
  onFiles: (questionId: string, files: EvidenceFile[]) => void;
  onCommit: () => void;
}) {
  const [track, setTrack] = useState<Track>("clients");
  const [scope, setScope] = useState<Scope>("in");
  const [section, setSection] = useState("all");
  const [term, setTerm] = useState("");

  const ready = track === "clients" ? view.ready.client : view.ready.stakeholder;

  const shown = useMemo(() => {
    const rows = ready?.rows ?? [];
    const t = term.trim().toLowerCase();
    return rows.filter((r) => {
      if (section !== "all" && r.section !== section) return false;
      if (scope === "in" && !r.inScope) return false;
      if (t && !`${r.topic} ${r.question} ${r.ref} ${r.sasb}`.toLowerCase().includes(t)) return false;
      return true;
    });
  }, [ready, scope, section, term]);

  const getSession = async () => ({ id: view.id, token: view.token });

  return (
    <div className="flex flex-col gap-6">
      <Panel>
        <PanelHeading
          eyebrow="Questionnaire"
          title="Every question, what it answers to, and whether it applies"
          blurb="Refine any answer to yes, partial, no or not applicable, answer the East African IFRS S1/S2 module, and attach proof. Your scores update as you go."
        />

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Questionnaire" className="flex gap-1 rounded-full bg-forest-900/6 p-1">
            {(["clients", "stakeholders"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={track === t}
                onClick={() => setTrack(t)}
                className={`min-h-9 rounded-full px-4 text-[0.8125rem] font-medium transition-colors ${
                  track === t ? "bg-forest-900 text-bone-50" : "text-forest-900/65 hover:text-forest-900"
                }`}
              >
                {t === "clients" ? "Your answers" : "Stakeholders"}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-72">
            <Select
              aria-label="Section"
              value={section}
              onChange={setSection}
              options={[
                { value: "all", label: "All sections" },
                ...SECTIONS.map((s) => ({ value: s.id, label: s.title })),
              ]}
            />
          </div>

          <div role="group" aria-label="Scope" className="flex gap-1 rounded-full bg-forest-900/6 p-1">
            {(
              [
                ["in", "In-scope only"],
                ["all", "All, including out of scope"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={scope === v}
                onClick={() => setScope(v)}
                className={`min-h-9 rounded-full px-4 text-[0.8125rem] font-medium transition-colors ${
                  scope === v ? "bg-forest-900 text-bone-50" : "text-forest-900/65 hover:text-forest-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search topic, IFRS paragraph or SASB"
            aria-label="Search questions"
            className="h-10 min-w-0 flex-1 rounded-xl border border-forest-900/15 bg-bone-50 px-3 text-[16px] placeholder:text-forest-900/35 focus:border-forest-700 focus:outline-none sm:min-w-64 sm:text-[0.875rem]"
          />
        </div>

        <p className="mt-4 text-[0.8125rem] text-forest-900/55" aria-live="polite">
          {ready
            ? `${shown.length} shown. ${ready.inScope} of ${ready.total} are in scope for you, ${ready.answered} answered.`
            : "No stakeholder has answered yet."}
        </p>
      </Panel>

      {track === "stakeholders" && !ready ? (
        <Empty>
          {view.stakeholders.invited === 0
            ? "Invite stakeholders from the Stakeholders tab. Their combined answers to each question appear here."
            : "Nobody has answered yet. This fills in as soon as the first survey comes back."}
        </Empty>
      ) : shown.length === 0 ? (
        <Empty>Nothing matches. Clear the search or widen the scope.</Empty>
      ) : (
        <ol className="flex flex-col gap-3">
          {shown.map((r) => (
            <QuestionCard
              key={r.id}
              row={r}
              answer={track === "clients" ? answers[r.id] : view.stakeholderAnswers?.[r.id]}
              mine={track === "clients" && editable}
              onBase={(v) => onBase(r.id, v)}
              onFollow={(v) => onFollow(r.id, v)}
              onRef={(t) => onRef(r.id, t)}
              onFiles={(f) => onFiles(r.id, f)}
              getSession={getSession}
              onCommit={onCommit}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function QuestionCard({
  row,
  answer,
  mine,
  onBase,
  onFollow,
  onRef,
  onFiles,
  getSession,
  onCommit,
}: {
  row: Row;
  answer: Answers[string] | undefined;
  /** Whether the person can change this answer here. */
  mine: boolean;
  onBase: (v: Response) => void;
  onFollow: (v: Response) => void;
  onRef: (text: string) => void;
  onFiles: (files: EvidenceFile[]) => void;
  getSession: () => Promise<{ id: string; token: string }>;
  onCommit: () => void;
}) {
  const base = baseResponse(answer);
  const follow = followResponse(answer);
  const domain = SECTIONS.find((s) => s.id === row.section);
  const affirmed = isAffirmed(answer);

  return (
    <li
      className={`rounded-card border p-5 [content-visibility:auto] [contain-intrinsic-size:auto_14rem] sm:p-6 ${
        row.inScope ? "border-forest-900/10 bg-bone-50" : "border-dashed border-forest-900/15 bg-forest-900/[0.025]"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 text-[0.6875rem] text-forest-900/55">
        <span className={CHIP}>{domain?.short}</span>
        <span className={`${CHIP} font-medium ${row.inScope ? "bg-lime-100 text-forest-700" : ""}`}>
          {row.inScope ? "In scope" : "Out of scope"}
        </span>
        <span className={CHIP} title="IFRS S1 and S2 paragraphs this question answers to">
          {row.ref}
        </span>
        <span className={CHIP} title={LENS_NOTE[row.lens]}>
          {LENS_LABEL[row.lens]}
        </span>
        <span className={CHIP} title="The SASB standard this draws on">
          {row.sectorTag === "ALL" ? row.sasb : sectorLabel(row.sectorTag)}
        </span>
        {row.inScope && (
          <>
            <span className="ml-auto tabular-nums">Weight {row.adjBase.toFixed(2)}%</span>
            <span className="tabular-nums">Earned {(row.baseScore + row.followScore).toFixed(2)}%</span>
          </>
        )}
      </div>

      <p className="mt-3 text-[0.9375rem] leading-snug text-forest-900">
        <strong className="font-medium">{row.topic}.</strong> {row.question}
      </p>
      {row.followUp && (
        <p className="mt-1.5 text-[0.8125rem] leading-snug text-forest-900/55">
          <em>Follow-up:</em> {row.followUp}
        </p>
      )}
      {!row.inScope && row.scopeNote && (
        <p className="mt-2 text-[0.8125rem] text-forest-900/60">{row.scopeNote}</p>
      )}

      {row.inScope && mine && (
        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <p className="mb-1.5 text-[0.75rem] text-forest-900/50">Response</p>
              <ResponseToggle
                name={`dq-${row.id}`}
                legend={row.question}
                value={base}
                onChange={onBase}
                size="sm"
              />
            </div>
            {row.followUp && affirmed && (
              <div>
                <p className="mb-1.5 text-[0.75rem] text-forest-900/50">Follow-up response</p>
                <ResponseToggle
                  name={`dq-${row.id}-f`}
                  legend={row.followUp}
                  value={follow}
                  onChange={onFollow}
                  size="sm"
                  tone="muted"
                />
              </div>
            )}
          </div>
          {affirmed && (
            <EvidenceField
              questionId={row.id}
              answer={answer}
              getSession={getSession}
              onRef={onRef}
              onFiles={onFiles}
              onCommit={onCommit}
              compact
            />
          )}
        </div>
      )}

      {row.inScope && !mine && (
        <p className="mt-4 text-[0.875rem] text-forest-900/70">
          {base ? (
            <>
              <span className="font-medium">{RESPONSE_LABEL[base]}</span>
              {follow && <span className="text-forest-900/55">, follow-up {RESPONSE_LABEL[follow].toLowerCase()}</span>}
            </>
          ) : (
            <span className="text-forest-900/45">Not answered</span>
          )}
          {row.hasEvidence && <span className="ml-3 text-forest-700">Evidence logged</span>}
        </p>
      )}
    </li>
  );
}
