"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ReportDialog, reportLabel, useReportAccess } from "../report-access";
import { cbkScore } from "@/lib/rmi/cbk";
import {
  withBase,
  withFollow,
  type Answers,
  type EvidenceFile,
  type Response,
} from "@/lib/rmi/answers";
import { computeLive, type RespondentView } from "@/lib/rmi/respondent-dashboard";
import { SECTIONS } from "@/lib/rmi/questions";
import { hasClimateData, type Workspace } from "@/lib/rmi/workspace";
import type { Session } from "../use-assessment";
import { RespondentLogoutButton } from "../respondent-logout-button";
import { Meter, Panel, SaveBadge, longDate } from "./bits";
import { AuditTab } from "./audit-tab";
import { CbkTab } from "./cbk-tab";
import { ClimateTab } from "./climate-tab";
import { GapsTab } from "./gaps-tab";
import { OverviewTab } from "./overview-tab";
import { QuestionsTab } from "./questions-tab";
import { ScorecardTab } from "./scorecard-tab";
import {
  DashboardShell,
  Icon,
  SIDEBAR_ROW,
  type NavGroup,
  type SideAction,
} from "./shell";
import { StakeholdersTab } from "./stakeholders-tab";
import { useDashboardSaver } from "./use-saver";

const TABS = [
  {
    id: "overview",
    label: "Overview",
    blurb: "Your score, how it breaks down, and what to do next.",
  },
  {
    id: "scorecard",
    label: "Scorecard",
    blurb: "Your consolidated scorecard and group summary, by domain and by country.",
  },
  {
    id: "questions",
    label: "Questionnaire",
    blurb: "Every question with what it answers to, whether it is in scope, and room for proof.",
  },
  {
    id: "gaps",
    label: "Top gaps",
    blurb: "The ten readiness gaps costing you most, and everything else you can still win.",
  },
  {
    id: "audit",
    label: "Assurance and audit trail",
    blurb: "Evidence coverage by domain, your assurance track, and where the proof for each answer lives.",
  },
  {
    id: "climate",
    label: "GHG and Climate Tracker",
    blurb: "Gross emissions, climate exposure, capital deployed and internal carbon price, as IFRS S2 asks.",
  },
  {
    id: "cbk",
    label: "CBK adherence",
    blurb: "How you measure against the Central Bank of Kenya guidance.",
  },
  {
    id: "stakeholders",
    label: "Stakeholders",
    blurb:
      "Who has answered, and how they rate you compared with how you rate yourself.",
  },
] as const;

type TabId = (typeof TABS)[number]["id"];

const isTab = (v: unknown): v is TabId => TABS.some((t) => t.id === v);

export function RespondentDashboard({
  view: initial,
  signedIn = false,
  accountLabel = null,
  adminSwitch = null,
  initialTab,
  openReport = false,
}: {
  view: RespondentView;
  /** Whether this browser also holds a respondent login. */
  signedIn?: boolean;
  /** The masked email or number they signed in with, for the foot of the sidebar. */
  accountLabel?: string | null;
  /** Set when the signed-in contact also has a dashboard account: the way to the admin side. */
  adminSwitch?: { href: string; live: boolean } | null;
  initialTab?: string;
  /** Open the report dialog straight away, as when returning from the payment page. */
  openReport?: boolean;
}) {
  const submitted = Boolean(initial.status === "submitted" && initial.score);
  const [tab, setTab] = useState<TabId>(
    isTab(initialTab) && submitted ? initialTab : "overview",
  );

  const [answers, setAnswers] = useState<Answers>(initial.answers);
  const [workspace, setWorkspace] = useState<Workspace>(initial.workspace);
  const saver = useDashboardSaver(initial.id, initial.token);

  // Everything that follows from the answers is worked out again here on each
  // edit, with the same pure function the server used to render the page, so
  // every tab moves as soon as an answer or the entity profile changes.
  const view: RespondentView = useMemo(() => {
    const live = computeLive({
      answers,
      stakeholderAnswers: initial.stakeholderAnswers,
      workspace,
      scoring: initial.scoring,
      submitted: initial.status === "submitted",
    });
    return {
      ...initial,
      ...live,
      answers,
      workspace,
      stakeholders: {
        ...initial.stakeholders,
        consensus: live.consensus,
        perceptionGap: live.perceptionGap,
      },
    };
  }, [initial, answers, workspace]);

  const refs = useMemo(
    () => Object.fromEntries(view.evidence.map((e) => [e.id, answers[e.id]?.evidenceRef ?? ""])),
    [view.evidence, answers],
  );

  const editHref = `/rmi/assessment?id=${view.id}&t=${view.token}`;
  const session: Session = useMemo(
    () => ({
      id: view.id,
      token: view.token,
      resumeUrl: editHref,
      emailed: true,
    }),
    [view.id, view.token, editHref],
  );

  const flow = useReportAccess(
    session,
    { exists: view.report.exists, released: view.report.sent },
    openReport,
  );

  const documented = view.evidence.filter(
    (e) => e.evidenceRef.trim() || e.files.length > 0,
  ).length;
  const cbkResult = cbkScore(workspace.cbk);

  function changeRef(questionId: string, text: string) {
    setAnswers((prev) => {
      const cur = prev[questionId];
      if (!cur) return prev;
      const next = { ...cur };
      if (text.trim()) next.evidenceRef = text;
      else delete next.evidenceRef;
      return { ...prev, [questionId]: next };
    });
    saver.saveEvidence(questionId, text.trim());
  }

  function changeFiles(questionId: string, files: EvidenceFile[]) {
    setAnswers((prev) => {
      const cur = prev[questionId];
      if (!cur) return prev;
      const next = { ...cur };
      if (files.length) next.evidence = files;
      else delete next.evidence;
      return { ...prev, [questionId]: next };
    });
  }

  function changeBase(questionId: string, value: Response) {
    setAnswers((prev) => ({ ...prev, [questionId]: withBase(prev[questionId], value) }));
    saver.saveAnswer(questionId, { base: value });
  }

  function changeFollow(questionId: string, value: Response) {
    setAnswers((prev) => ({ ...prev, [questionId]: withFollow(prev[questionId], value) }));
    saver.saveAnswer(questionId, { follow: value });
  }

  function changeWorkspace(next: Workspace) {
    setWorkspace(next);
    saver.saveWorkspace(next);
  }

  /** Where a section lives, so a copied link or a new tab lands on it. */
  const hrefFor = (id: string) =>
    `/rmi/dashboard?id=${encodeURIComponent(view.id)}&t=${encodeURIComponent(view.token)}${
      id === "overview" ? "" : `&tab=${id}`
    }`;

  function select(id: string) {
    if (!isTab(id)) return;
    setTab(id);
    window.history.replaceState(null, "", hrefFor(id));
    window.scrollTo({ top: 0 });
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
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${view.id.toLowerCase()}-dashboard.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const lock = !submitted;
  const groups: NavGroup[] = [
    {
      label: "Assessment",
      items: [
        { id: "overview", label: "Overview", icon: "overview" },
        { id: "scorecard", label: "Scorecard", icon: "overview", disabled: lock },
        {
          id: "questions",
          label: "Questionnaire",
          icon: "edit",
          disabled: lock,
          meta: `${view.ready.client.answered}/${view.ready.client.inScope}`,
        },
        { id: "gaps", label: "Top gaps", icon: "gaps", disabled: lock },
        {
          id: "audit",
          label: "Assurance and audit trail",
          icon: "audit",
          disabled: lock,
          meta:
            view.evidence.length > 0
              ? `${documented}/${view.evidence.length}`
              : undefined,
        },
      ],
    },
    {
      label: "Frameworks",
      items: [
        {
          id: "climate",
          label: "GHG and Climate Tracker",
          icon: "climate",
          disabled: lock,
          dot: hasClimateData(workspace),
        },
        {
          id: "cbk",
          label: "CBK adherence",
          icon: "cbk",
          disabled: lock,
          meta:
            workspace.cbk?.applies && cbkResult.score !== null
              ? `${Math.round(cbkResult.score * 100)}%`
              : undefined,
        },
      ],
    },
    {
      label: "People",
      items: [
        {
          id: "stakeholders",
          label: "Stakeholders",
          icon: "people",
          disabled: lock,
          meta:
            view.stakeholders.invited > 0
              ? `${view.stakeholders.received}/${view.stakeholders.invited}`
              : undefined,
        },
      ],
    },
  ];

  const actions: SideAction[] = [
    {
      kind: "link",
      label: submitted ? "Edit my answers" : "Continue my assessment",
      icon: "edit",
      href: editHref,
    },
    ...(submitted
      ? ([
          {
            kind: "button",
            label: "Export JSON",
            icon: "export",
            onClick: download,
          },
        ] as SideAction[])
      : []),
  ];

  const reportHint =
    flow.phase === "done"
      ? "Your report is ready."
      : flow.phase === "review"
        ? "Written, and with our team to review and stamp before release."
        : flow.phase === "paywall"
        ? "Your score is free. The written report is a paid step."
        : flow.phase === "settling"
          ? "Waiting for your payment to clear."
          : undefined;

  const account = signedIn ? (
    <div>
      {accountLabel && (
        <p className="truncate px-3 pb-1 text-[0.75rem] text-bone-50/45">
          Signed in as <span className="text-bone-50/70">{accountLabel}</span>
        </p>
      )}
      {adminSwitch && (
        <Link href={adminSwitch.href} className={SIDEBAR_ROW}>
          <Icon name="switch" className="h-[1.125rem] w-[1.125rem] shrink-0" />
          <span>Switch to admin side</span>
        </Link>
      )}
      <RespondentLogoutButton bare className={`${SIDEBAR_ROW} cursor-pointer`}>
        <Icon name="logout" className="h-[1.125rem] w-[1.125rem] shrink-0" />
        <span>Log out</span>
      </RespondentLogoutButton>
    </div>
  ) : (
    <div>
      <p className="px-3 pb-1 text-[0.75rem] leading-snug text-bone-50/45">
        You opened this from a link. Log in to find it again from any device.
      </p>
      <Link href="/rmi/login" className={SIDEBAR_ROW}>
        <Icon name="login" className="h-[1.125rem] w-[1.125rem] shrink-0" />
        <span>Log in</span>
      </Link>
    </div>
  );

  const current = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <>
      <DashboardShell
        groups={groups}
        active={tab}
        onSelect={select}
        hrefFor={hrefFor}
        organisation={view.organisation}
        reference={view.id}
        statusLabel={submitted ? "Submitted" : "Draft"}
        actions={actions}
          account={account}
        topRight={
          <>
            {saver.state !== "idle" && (
              <SaveBadge state={saver.state} message={saver.message} />
            )}
            {submitted && (
              <button
                type="button"
                onClick={flow.request}
                title={reportHint}
                className="inline-flex h-9 items-center rounded-full bg-forest-900 px-5 text-[0.875rem] font-medium text-bone-50 transition-[background-color,transform] duration-150 hover:bg-forest-800 active:scale-[0.97]"
              >
                {reportLabel(flow)}
              </button>
            )}
          </>
        }
      >
        <header>
          {view.sample && (
            <Badge tone="quiet" className="mb-3">
              Sample
            </Badge>
          )}
          <h1 className="display text-[clamp(1.75rem,3.6vw,2.5rem)]">
            {submitted ? current.label : "Your dashboard"}
          </h1>
          <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-forest-900/60">
            {submitted
              ? current.blurb
              : "Submit your assessment to unlock your score and the rest of this dashboard."}
            {view.sector && ` ${view.sector}.`}
            {view.submittedAt
              ? ` Submitted ${longDate(view.submittedAt)}.`
              : ""}
          </p>
        </header>

        {saver.state === "error" && saver.message && (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-clay-400/30 bg-clay-400/8 p-4 text-[0.875rem] text-clay-500"
          >
            {saver.message}
          </p>
        )}

        {!submitted ? (
          <DraftState view={view} editHref={editHref} />
        ) : (
          <div className="mt-8 focus:outline-none">
            {tab === "overview" && (
              <OverviewTab
                view={view}
                score={view.score!}
                documented={documented}
                workspace={workspace}
                onCountry={(country) =>
                  changeWorkspace({ ...workspace, country })
                }
                onWorkspace={changeWorkspace}
                onOpenTab={(id) => select(id)}
              />
            )}
            {tab === "scorecard" && (
              <ScorecardTab view={view} workspace={workspace} onWorkspace={changeWorkspace} />
            )}
            {tab === "questions" && (
              <QuestionsTab
                view={view}
                answers={answers}
                editable={submitted}
                onBase={changeBase}
                onFollow={changeFollow}
                onRef={changeRef}
                onFiles={changeFiles}
                onCommit={() => void saver.flush()}
              />
            )}
            {tab === "gaps" && <GapsTab view={view} />}
            {tab === "audit" && (
              <AuditTab
                view={view}
                workspace={workspace}
                refs={refs}
                onRef={changeRef}
                onFiles={changeFiles}
                onCommit={() => void saver.flush()}
              />
            )}
            {tab === "climate" && (
              <ClimateTab workspace={workspace} onChange={changeWorkspace} />
            )}
            {tab === "cbk" && (
              <CbkTab
                workspace={workspace}
                sector={view.sector}
                onChange={changeWorkspace}
                onCommit={() => void saver.flush()}
                onOpenTab={(id) => select(id)}
              />
            )}
            {tab === "stakeholders" && (
              <StakeholdersTab view={view} session={session} />
            )}
          </div>
        )}
      </DashboardShell>
      {submitted && (
        <ReportDialog
          flow={flow}
          session={session}
          stakeholders={{
            invited: view.stakeholders.invited,
            received: view.stakeholders.received,
          }}
        />
      )}
    </>
  );
}

/** Before the first submission there is no score to show, only how far along they are. */
function DraftState({
  view,
  editHref,
}: {
  view: RespondentView;
  editHref: string;
}) {
  const pct = view.total ? Math.round((view.answered / view.total) * 100) : 0;
  return (
    <div className="mt-8">
      <Panel className="sm:p-9">
        <p className="eyebrow text-forest-900/45">Almost there</p>
        <h2 className="display mt-2 text-[clamp(1.5rem,3vw,2.15rem)]">
          Submit your assessment to unlock your dashboard
        </h2>
        <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
          Your score, gaps, audit trail and stakeholder view all build on your
          answers. You have answered {view.answered} of {view.total}. Anything
          left open counts as a no, so there is no need to be perfect before you
          submit, and you can come back and edit afterwards.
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
            {view.answered > 0
              ? "Continue my assessment"
              : "Start my assessment"}
          </ButtonLink>
        </div>
      </Panel>
    </div>
  );
}
