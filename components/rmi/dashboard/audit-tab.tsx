"use client";

import { useState } from "react";
import { SECTIONS, type SectionId } from "@/lib/rmi/questions";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import { Empty, Meter, Panel, PanelHeading } from "./bits";

const MAX_REF = 240;

type Filter = "all" | "missing" | "done";

export function AuditTab({
  view,
  refs,
  onRef,
  onCommit,
}: {
  view: RespondentView;
  refs: Record<string, string>;
  onRef: (questionId: string, text: string) => void;
  /** Called when a field loses focus, so the save does not wait out its delay. */
  onCommit: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [pillar, setPillar] = useState<SectionId | "all">("all");

  const has = (id: string) => (refs[id] ?? "").trim().length > 0;

  const byPillar = SECTIONS.map((s) => {
    const rows = view.evidence.filter((e) => e.section === s.id);
    return { ...s, affirmed: rows.length, documented: rows.filter((r) => has(r.id)).length };
  });

  const total = view.evidence.length;
  const done = view.evidence.filter((e) => has(e.id)).length;

  const rows = view.evidence.filter((e) => {
    if (pillar !== "all" && e.section !== pillar) return false;
    if (filter === "missing") return !has(e.id);
    if (filter === "done") return has(e.id);
    return true;
  });

  if (total === 0) {
    return (
      <Panel>
        <PanelHeading
          eyebrow="Audit trail"
          title="Nothing to document yet"
          blurb="This tab lists every practice you answered yes to, so you can record where the proof lives."
        />
        <div className="mt-6">
          <Empty>Answer yes to at least one question and it will appear here.</Empty>
        </div>
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel>
        <PanelHeading
          eyebrow="Audit trail"
          title="How much of your yes can you prove?"
          blurb="An assurance provider will ask where the proof is for every practice you claim. Note it against each one below, as a policy title, a file name or a folder reference. It does not change your score, it tells you how ready you are to be checked."
        />
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-[0.875rem]">
            <thead>
              <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                <th scope="col" className="py-2 pr-4 font-medium">Pillar</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Answered yes</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Documented</th>
                <th scope="col" className="py-2 pl-3 font-medium">Coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/8">
              {byPillar.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="py-3 pr-4 font-medium">{p.title}</th>
                  <td className="px-3 py-3 text-right tabular-nums">{p.affirmed}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{p.documented}</td>
                  <td className="min-w-40 py-3 pl-3">
                    {p.affirmed ? (
                      <Meter
                        tone="lime"
                        value={(p.documented / p.affirmed) * 100}
                        label={`${p.title} documented`}
                      />
                    ) : (
                      <span className="text-forest-900/40">{"—"}</span>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="font-medium">
                <th scope="row" className="py-3 pr-4">All pillars</th>
                <td className="px-3 py-3 text-right tabular-nums">{total}</td>
                <td className="px-3 py-3 text-right tabular-nums">{done}</td>
                <td className="py-3 pl-3">
                  <Meter tone="lime" value={(done / total) * 100} label="All pillars documented" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Your references"
          title="Where the proof lives"
          aside={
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
          }
        />

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <Pill active={pillar === "all"} onClick={() => setPillar("all")}>
            All pillars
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
                ? "Every practice in this view has a reference. Nicely done."
                : "Nothing matches that filter."}
            </Empty>
          </div>
        ) : (
          <ul className="mt-6 flex flex-col divide-y divide-forest-900/8 border-y border-forest-900/8">
            {rows.map((e) => {
              const filled = has(e.id);
              const inputId = `ref-${e.id}`;
              return (
                <li key={e.id} className="grid gap-4 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:gap-8">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <label htmlFor={inputId} className="font-medium text-forest-900">
                        {e.topic}
                      </label>
                      <span className="rounded-full bg-forest-900/6 px-2.5 py-0.5 text-[0.75rem] text-forest-900/60">
                        {SECTIONS.find((s) => s.id === e.section)?.short}
                      </span>
                      {e.deep === true && (
                        <span className="rounded-full bg-lime-100 px-2.5 py-0.5 text-[0.75rem] text-forest-700">
                          Goes further
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[0.875rem] leading-snug text-forest-900/60">{e.question}</p>
                    {(e.sdg || e.gri) && (
                      <p className="mt-1.5 text-[0.75rem] text-forest-900/40">
                        {[e.sdg, e.gri].filter((x) => x && x !== "N/A").join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-start gap-3">
                    <input
                      id={inputId}
                      value={refs[e.id] ?? ""}
                      maxLength={MAX_REF}
                      placeholder="e.g. Board ESG charter 2025, section 3"
                      onChange={(ev) => onRef(e.id, ev.target.value)}
                      onBlur={onCommit}
                      className="h-11 w-full rounded-xl border border-forest-900/15 bg-bone-100 px-3.5 text-[0.875rem] text-forest-900 placeholder:text-forest-900/35 focus:border-forest-900/40"
                    />
                    <span
                      aria-label={filled ? "Documented" : "No reference yet"}
                      className={`mt-3.5 h-2.5 w-2.5 shrink-0 rounded-full ${filled ? "bg-lime-500" : "bg-forest-900/15"}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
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
