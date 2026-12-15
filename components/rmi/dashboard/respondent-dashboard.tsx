"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { cbkScore } from "@/lib/rmi/cbk";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import { SECTIONS } from "@/lib/rmi/questions";
import { hasClimateData, type Workspace } from "@/lib/rmi/workspace";
import type { Session } from "../use-assessment";
import { Meter, Panel, SaveBadge, longDate } from "./bits";
import { AuditTab } from "./audit-tab";
import { CbkTab } from "./cbk-tab";
import { ClimateTab } from "./climate-tab";
import { GapsTab } from "./gaps-tab";
import { OverviewTab } from "./overview-tab";
import { StakeholdersTab } from "./stakeholders-tab";
import { useDashboardSaver } from "./use-saver";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "gaps", label: "Gaps" },
  { id: "audit", label: "Audit trail" },
  { id: "climate", label: "Climate" },
  { id: "cbk", label: "CBK adherence" },
  { id: "stakeholders", label: "Stakeholders" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function RespondentDashboard({ view }: { view: RespondentView }) {
  const uid = useId();
  const [tab, setTab] = useState<TabId>("overview");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const [refs, setRefs] = useState<Record<string, string>>(() =>
    Object.fromEntries(view.evidence.map((e) => [e.id, e.evidenceRef])),
  );
  const [workspace, setWorkspace] = useState<Workspace>(view.workspace);
  const saver = useDashboardSaver(view.id, view.token);

  const editHref = `/rmi/assessment?id=${view.id}&t=${view.token}`;
  const session: Session = useMemo(
    () => ({ id: view.id, token: view.token, resumeUrl: editHref, emailed: true }),
    [view.id, view.token, editHref],
  );

  const documented = view.evidence.filter((e) => (refs[e.id] ?? "").trim()).length;
  const cbkResult = cbkScore(workspace.cbk);

  function changeRef(questionId: string, text: string) {
    setRefs((prev) => ({ ...prev, [questionId]: text }));
    saver.saveEvidence(questionId, text.trim());
  }

  function changeWorkspace(next: Workspace) {
    setWorkspace(next);
    saver.saveWorkspace(next);
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = TABS.length - 1;
    const to =
      e.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : e.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (to === null) return;
    e.preventDefault();
    setTab(TABS[to].id);
    tabRefs.current[TABS[to].id]?.focus();
  }

  function download() {
    const payload = {
      reference: view.id,
      organisation: view.organisation,
      exportedAt: new Date().toISOString(),
      score: view.score,
      pillars: view.pillars,
      stakeholders: {
        invited: view.stakeholders.invited,
        received: view.stakeholders.received,
        consensus: view.stakeholders.consensus,
        perceptionGap: view.stakeholders.perceptionGap,
      },
      gaps: view.gaps,
      nearMisses: view.nearMisses,
      auditTrail: view.evidence.map((e) => ({
        topic: e.topic,
        pillar: e.section,
        question: e.question,
        reference: (refs[e.id] ?? "").trim(),
      })),
      workspace,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${view.id.toLowerCase()}-dashboard.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const submitted = view.status === "submitted" && view.score;

  return (
    <div>
      <header>
        <p className="eyebrow text-forest-900/45">Rate My Impact · Your dashboard</p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="min-w-0">
            <h1 className="display text-[clamp(2rem,4.6vw,3rem)]">{view.organisation}</h1>
            <p className="mt-3 text-[0.9375rem] text-forest-900/60">
              <span className="font-[family-name:var(--font-serif)] tracking-wide text-forest-900">
                {view.id}
              </span>
              {view.sector && ` · ${view.sector}`}
              {view.submittedAt ? ` · submitted ${longDate(view.submittedAt)}` : " · not submitted yet"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={editHref} variant="ghost" size="sm" arrow={false}>
              {submitted ? "Edit my answers" : "Continue my assessment"}
            </ButtonLink>
            {view.report.exists && (
              <ButtonLink
                href={`/rmi/report?id=${view.id}&t=${view.token}`}
                variant="ghost"
                size="sm"
                arrow={false}
              >
                Open my report
              </ButtonLink>
            )}
            {submitted && (
              <Button variant="ghost" size="sm" onClick={download}>
                Export JSON
              </Button>
            )}
          </div>
        </div>
      </header>

      {!submitted ? (
        <DraftState view={view} editHref={editHref} />
      ) : (
        <>
          <div className="sticky top-14 z-20 -mx-5 mt-10 border-b border-forest-900/8 bg-bone-100 px-5 sm:-mx-8 sm:px-8">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
              <div
                role="tablist"
                aria-label="Dashboard sections"
                className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]"
              >
                {TABS.map((t, i) => {
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      ref={(el) => {
                        tabRefs.current[t.id] = el;
                      }}
                      role="tab"
                      type="button"
                      id={`${uid}-tab-${t.id}`}
                      aria-selected={active}
                      aria-controls={`${uid}-panel-${t.id}`}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setTab(t.id)}
                      onKeyDown={(e) => onTabKey(e, i)}
                      className={`shrink-0 border-b-2 px-4 py-3.5 text-[0.875rem] font-medium transition-colors ${
                        active
                          ? "border-forest-900 text-forest-900"
                          : "border-transparent text-forest-900/50 hover:text-forest-900/80"
                      }`}
                    >
                      {t.label}
                      {t.id === "audit" && view.evidence.length > 0 && (
                        <span className="ml-2 text-[0.75rem] font-normal tabular-nums text-forest-900/40">
                          {documented}/{view.evidence.length}
                        </span>
                      )}
                      {t.id === "climate" && hasClimateData(workspace) && (
                        <span aria-hidden className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-lime-500" />
                      )}
                      {t.id === "cbk" && workspace.cbk?.applies && cbkResult.score !== null && (
                        <span className="ml-2 text-[0.75rem] font-normal tabular-nums text-forest-900/40">
                          {Math.round(cbkResult.score * 100)}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {saver.state !== "idle" && (
                <div className="hidden shrink-0 sm:block">
                  <SaveBadge state={saver.state} message={saver.message} />
                </div>
              )}
            </div>
          </div>

          {saver.state === "error" && saver.message && (
            <p
              role="alert"
              className="mt-6 rounded-2xl border border-clay-400/30 bg-clay-400/8 p-4 text-[0.875rem] text-clay-500"
            >
              {saver.message}
            </p>
          )}

          <div
            role="tabpanel"
            id={`${uid}-panel-${tab}`}
            aria-labelledby={`${uid}-tab-${tab}`}
            tabIndex={0}
            className="mt-8 focus:outline-none"
          >
            {tab === "overview" && (
              <OverviewTab
                view={view}
                score={view.score!}
                documented={documented}
                workspace={workspace}
                onCountry={(country) => changeWorkspace({ ...workspace, country })}
                onOpenTab={setTab}
              />
            )}
            {tab === "gaps" && <GapsTab view={view} />}
            {tab === "audit" && (
              <AuditTab view={view} refs={refs} onRef={changeRef} onCommit={() => void saver.flush()} />
            )}
            {tab === "climate" && <ClimateTab workspace={workspace} onChange={changeWorkspace} />}
            {tab === "cbk" && (
              <CbkTab
                workspace={workspace}
                sector={view.sector}
                onChange={changeWorkspace}
                onCommit={() => void saver.flush()}
                onOpenTab={setTab}
              />
            )}
            {tab === "stakeholders" && <StakeholdersTab view={view} session={session} />}
          </div>
        </>
      )}
    </div>
  );
}

/** Before the first submission there is no score to show, only how far along they are. */
function DraftState({ view, editHref }: { view: RespondentView; editHref: string }) {
  const pct = view.total ? Math.round((view.answered / view.total) * 100) : 0;
  return (
    <div className="mt-10">
      <Panel className="sm:p-9">
        <p className="eyebrow text-forest-900/45">Almost there</p>
        <h2 className="display mt-2 text-[clamp(1.5rem,3vw,2.15rem)]">
          Submit your assessment to unlock your dashboard
        </h2>
        <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
          Your score, gaps, audit trail and stakeholder view all build on your answers. You have
          answered {view.answered} of {view.total}. Anything left open counts as a no, so there is no
          need to be perfect before you submit, and you can come back and edit afterwards.
        </p>

        <div className="mt-7 max-w-md">
          <Meter value={pct} label="Questions answered" />
        </div>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {view.pillars.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-forest-900/10 px-4 py-3 text-[0.875rem]"
            >
              <span>{SECTIONS.find((s) => s.id === p.id)?.title}</span>
              <span className="tabular-nums text-forest-900/55">
                {p.self.answered}/{p.self.total}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-8">
          <ButtonLink href={editHref} size="lg">
            {view.answered > 0 ? "Continue my assessment" : "Start my assessment"}
          </ButtonLink>
        </div>
      </Panel>
    </div>
  );
}
