"use client";

import { useState } from "react";
import { RESPONSE_LABEL, type EvidenceFile } from "@/lib/rmi/answers";
import { SECTIONS, type SectionId } from "@/lib/rmi/questions";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import { roadmapFor } from "@/lib/rmi/roadmap";
import type { Workspace } from "@/lib/rmi/workspace";
import { EvidenceField } from "../evidence-field";
import { Empty, Meter, Panel, PanelHeading } from "./bits";

type Filter = "all" | "missing" | "done";

export function AuditTab({
  view,
  workspace,
  refs,
  onRef,
  onFiles,
  onCommit,
}: {
  view: RespondentView;
  workspace: Workspace;
  refs: Record<string, string>;
  onRef: (questionId: string, text: string) => void;
  onFiles: (questionId: string, files: EvidenceFile[]) => void;
  /** Called when a field loses focus, so the save does not wait out its delay. */
  onCommit: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [pillar, setPillar] = useState<SectionId | "all">("all");

  const has = (e: RespondentView["evidence"][number]) =>
    (refs[e.id] ?? "").trim().length > 0 || e.files.length > 0;

  const coverage = view.ready.client.evidence;
  const theirs = view.ready.stakeholder?.evidence ?? null;
  const country = roadmapFor(workspace.country) ?? roadmapFor("KE")!;

  const byPillar = SECTIONS.map((s) => {
    const rows = view.evidence.filter((e) => e.section === s.id);
    return { ...s, affirmed: rows.length, documented: rows.filter(has).length };
  }).filter((p) => p.affirmed > 0);

  const total = view.evidence.length;
  const done = view.evidence.filter(has).length;
  const files = view.evidence.reduce((n, e) => n + e.files.length, 0);

  const rows = view.evidence.filter((e) => {
    if (pillar !== "all" && e.section !== pillar) return false;
    if (filter === "missing") return !has(e);
    if (filter === "done") return has(e);
    return true;
  });

  const getSession = async () => ({ id: view.id, token: view.token });

  return (
    <div className="flex flex-col gap-6">
      <Panel>
        <PanelHeading
          eyebrow="EA assurance"
          title={`${country.name}: what an assessor will expect`}
          blurb="Independent assurance is where IFRS S1 and S2 reporting is heading in every East African market. What a practitioner asks for first is an evidence trail: who owns each number, where it comes from, and the document that shows it."
        />
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">Assurance track</dt>
            <dd className="mt-1 text-[0.9375rem] leading-relaxed">{country.assurance}</dd>
          </div>
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">Your evidence so far</dt>
            <dd className="mt-1 text-[0.9375rem] leading-relaxed">
              {total === 0
                ? "No practices claimed yet."
                : `${done} of ${total} claimed practices documented, with ${files} ${files === 1 ? "file" : "files"} attached.`}
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Evidence coverage"
          title="How much of your yes and partial can you prove?"
          blurb="Counted on answers of yes or partial that are in scope for you. A reference or an attached file counts. It does not change your score. It tells you how ready you are to be checked."
        />
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-[0.875rem]">
            <thead>
              <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                <th scope="col" className="py-2 pr-4 font-medium">Domain</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Yes or partial</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">With evidence</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Files</th>
                <th scope="col" className="px-3 py-2 font-medium">Evidence coverage</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">Stakeholders yes or partial</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/8">
              {coverage.map((c) => {
                const t = theirs?.find((x) => x.id === c.id);
                return (
                  <tr key={c.id} className={c.affirmed === 0 ? "text-forest-900/40" : undefined}>
                    <th scope="row" className="py-3 pr-4 font-medium">{c.title}</th>
                    <td className="px-3 py-3 text-right tabular-nums">{c.affirmed}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.withEvidence}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.files}</td>
                    <td className="min-w-40 px-3 py-3">
                      {c.percent === null ? (
                        <span className="text-forest-900/40">N/A</span>
                      ) : (
                        <Meter tone="lime" value={c.percent} label={`${c.title} evidence coverage`} />
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right tabular-nums">{t ? t.affirmed : "\u2014"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[0.8125rem] text-forest-900/50">
          Stakeholders are not asked for evidence, so their column shows only how many practices they confirm.
        </p>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Audit trail"
          title="Where the proof lives"
          blurb="Note where the proof sits for each practice, as a policy title, a folder reference, an attached file, or all three."
          aside={
            total > 0 ? (
              <div className="flex flex-wrap gap-2">
                <FilterPills
                  label="Show"
                  value={filter}
                  onChange={(v) => setFilter(v as Filter)}
                  options={[
                    ["all", `All ${total}`],
                    ["missing", `Missing ${total - done}`],
                    ["done", `Done ${done}`],
                  ]}
                />
              </div>
            ) : undefined
          }
        />

        {total === 0 ? (
          <div className="mt-6">
            <Empty>Answer yes or partial to at least one question and it will appear here.</Empty>
          </div>
        ) : (
          <>
            <div className="mt-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              <Pill active={pillar === "all"} onClick={() => setPillar("all")}>
                All domains
              </Pill>
              {byPillar.map((p) => (
                <Pill key={p.id} active={pillar === p.id} onClick={() => setPillar(p.id)}>
                  {p.short}
                  <span className="ml-1.5 text-forest-900/40">
                    {p.documented}/{p.affirmed}
                  </span>
                </Pill>
              ))}
            </div>

            {rows.length === 0 ? (
              <div className="mt-6">
                <Empty>
                  {filter === "missing"
                    ? "Every practice in this view has evidence. Nicely done."
                    : "Nothing matches that filter."}
                </Empty>
              </div>
            ) : (
              <ul className="mt-6 flex flex-col divide-y divide-forest-900/8 border-y border-forest-900/8">
                {rows.map((e) => {
                  const filled = has(e);
                  const answer = view.answers[e.id];
                  return (
                    <li key={e.id} className="grid gap-4 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-8">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium text-forest-900">{e.topic}</span>
                          <span className="rounded-full bg-forest-900/6 px-2.5 py-0.5 text-[0.75rem] text-forest-900/60">
                            {SECTIONS.find((s) => s.id === e.section)?.short}
                          </span>
                          <span className="rounded-full bg-forest-900/6 px-2.5 py-0.5 text-[0.75rem] text-forest-900/60">
                            {RESPONSE_LABEL[e.response]}
                          </span>
                          {e.deep === true && (
                            <span className="rounded-full bg-lime-100 px-2.5 py-0.5 text-[0.75rem] text-forest-700">
                              Goes further
                            </span>
                          )}
                          <span
                            aria-label={filled ? "Documented" : "No evidence yet"}
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${filled ? "bg-lime-500" : "bg-forest-900/15"}`}
                          />
                        </div>
                        <p className="mt-1 text-[0.875rem] leading-snug text-forest-900/60">{e.question}</p>
                        <p className="mt-1.5 text-[0.75rem] text-forest-900/40">
                          {[e.ref, e.sdg, e.gri].filter((x) => x && x !== "N/A").join(" \u00b7 ")}
                        </p>
                      </div>
                      <EvidenceField
                        questionId={e.id}
                        answer={answer}
                        getSession={getSession}
                        onRef={(text) => onRef(e.id, text)}
                        onFiles={(f) => onFiles(e.id, f)}
                        onCommit={onCommit}
                        compact
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[0.8125rem] transition-colors ${
        active
          ? "border-forest-900 bg-forest-900 text-bone-50"
          : "border-forest-900/15 text-forest-900/65 hover:border-forest-900/35"
      }`}
    >
      {children}
    </button>
  );
}

function FilterPills({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-forest-900/6 p-1">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`rounded-full px-3 py-1 text-[0.8125rem] transition-colors ${
            value === v ? "bg-bone-50 text-forest-900 shadow-sm" : "text-forest-900/55"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
