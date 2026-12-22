"use client";

import { ScoreDial } from "../score-dial";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cbkScore, greenShare } from "@/lib/rmi/cbk";
import { ROADMAP, roadmapFor } from "@/lib/rmi/roadmap";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import type { Workspace } from "@/lib/rmi/workspace";
import { changePct, ghgTotals, hasClimateData } from "@/lib/rmi/workspace";
import { Empty, Kpi, LevelChip, Panel, PanelHeading, RagChip, pts } from "./bits";
import { PillarRadar } from "./pillar-radar";
import { DomainBreakdown, GroupSummary, GroupTable } from "./scorecard-tab";

type Score = NonNullable<RespondentView["score"]>;

export function OverviewTab({
  view,
  score,
  documented,
  workspace,
  onCountry,
  onWorkspace,
  onOpenTab,
}: {
  view: RespondentView;
  score: Score;
  documented: number;
  workspace: Workspace;
  onCountry: (code: string) => void;
  onWorkspace: (next: Workspace) => void;
  onOpenTab: (tab: "cbk" | "climate") => void;
}) {
  const { stakeholders: st } = view;
  const affirmed = view.evidence.length;
  const docPct = affirmed ? Math.round((documented / affirmed) * 100) : null;

  const gap = st.perceptionGap;
  const gapNote =
    gap === null
      ? st.invited > 0
        ? "Shown once the first stakeholder answers."
        : "Invite stakeholders to compare views."
      : gap > 5
        ? "You rate yourself higher than they do."
        : gap < -5
          ? "They rate you higher than you do."
          : "Your views are broadly in line.";

  const country = roadmapFor(workspace.country);
  const cbk = cbkScore(workspace.cbk);
  const green = greenShare(workspace.cbk);

  const { client: ready } = view.ready;
  const climateReadiness = ready.domains.find((d) => d.id === "climate")?.readiness ?? null;
  const ghgTot = ghgTotals(workspace.ghg);
  const ghgChange = changePct(ghgTot.gtot.base, ghgTot.gtot.curr);
  const tonnes = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Your self-assessment"
          value={Math.round(score.overall)}
          unit="/ 100"
          sub={`${score.tier.name} tier, ${score.tier.level.toLowerCase()}`}
        />
        <Kpi
          label="Stakeholder view"
          value={st.consensus ? Math.round(st.consensus.overall) : "Waiting"}
          unit={st.consensus ? "/ 100" : undefined}
          sub={
            st.invited === 0
              ? "Nobody invited yet"
              : `${st.received} of ${st.invited} ${st.invited === 1 ? "has" : "have"} answered`
          }
        />
        <Kpi
          label="Perception gap"
          value={gap === null ? "None yet" : pts(gap)}
          unit={gap === null ? undefined : "pts"}
          sub={gapNote}
        />
        <Kpi
          label="Practices documented"
          value={docPct === null ? "None yet" : `${docPct}%`}
          sub={
            affirmed
              ? `${documented} of ${affirmed} yes answers have a document reference`
              : "Nothing answered yes yet"
          }
        />
      </div>

      <GroupSummary view={view} workspace={workspace} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel className="flex flex-col items-center gap-6 text-center">
          <ScoreDial value={score.overall} size={200} />
          <LevelChip level={score.tier.level} />
          <p className="max-w-[40ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
            {score.tier.blurb}
          </p>
          <dl className="grid w-full grid-cols-2 gap-6 border-t border-forest-900/10 pt-6">
            <div>
              <dt className="text-[0.75rem] text-forest-900/45">Coverage</dt>
              <dd className="font-[family-name:var(--font-serif)] text-3xl">
                {Math.round(score.coverage)}
              </dd>
              <p className="text-[0.75rem] text-forest-900/45">Practices in place</p>
            </div>
            <div>
              <dt className="text-[0.75rem] text-forest-900/45">Depth</dt>
              <dd className="font-[family-name:var(--font-serif)] text-3xl">
                {Math.round(score.depth)}
              </dd>
              <p className="text-[0.75rem] text-forest-900/45">Practices taken further</p>
            </div>
          </dl>
        </Panel>

        <Panel>
          <PanelHeading
            eyebrow="Shape"
            title="Score by pillar"
            blurb={
              st.consensus
                ? "Your own score against what your stakeholders said."
                : "Your own score. A second shape appears here once a stakeholder answers."
            }
          />
          <div className="mt-4">
            <PillarRadar pillars={view.pillars} />
          </div>
        </Panel>
      </div>

      <DomainBreakdown view={view} />

      <Panel>
        <PanelHeading
          eyebrow="GHG and climate"
          title="GHG and Climate Tracker"
          blurb="Gross emissions by scope against your base year, from the figures you enter on the tracker, beside how ready you are on IFRS S2 climate metrics."
          aside={
            <Button variant="ghost" size="sm" onClick={() => onOpenTab("climate")}>
              Open the tracker
            </Button>
          }
        />
        {hasClimateData(workspace) ? (
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Total gross emissions"
              value={tonnes(ghgTot.gtot.curr)}
              unit="tCO2e"
              sub="Scope 1, scope 2 location-based, scope 3 and financed"
            />
            <Kpi
              label="Change on base year"
              value={
                ghgChange === null
                  ? "—"
                  : `${ghgChange > 0 ? "+" : ghgChange < 0 ? "−" : ""}${Math.abs(ghgChange).toFixed(1)}%`
              }
              sub={
                ghgTot.gtot.base
                  ? `Base year ${tonnes(ghgTot.gtot.base)} tCO2e`
                  : "Enter a base year to compare"
              }
            />
            <Kpi
              label="Scope 3 share"
              value={
                ghgTot.gtot.curr > 0
                  ? `${((ghgTot.s3tot.curr / ghgTot.gtot.curr) * 100).toFixed(1)}%`
                  : "—"
              }
              sub={`${tonnes(ghgTot.s3tot.curr)} tCO2e across the value chain`}
            />
            <Kpi
              label="Climate readiness"
              value={climateReadiness === null ? "—" : `${climateReadiness.toFixed(1)}%`}
              sub="IFRS S2 climate measurement and metrics"
            />
          </div>
        ) : (
          <div className="mt-6">
            <Empty>
              No emissions figures entered yet. Open the tracker to add your base year and current figures.
            </Empty>
          </div>
        )}
      </Panel>

      <GroupTable view={view} workspace={workspace} onWorkspace={onWorkspace} />

      {workspace.cbk?.applies && (
        <Panel>
          <PanelHeading
            eyebrow="Central Bank of Kenya"
            title="CBK adherence"
            blurb="How far you are through the CBK climate guidance, green taxonomy and disclosure framework."
            aside={
              <Button variant="ghost" size="sm" onClick={() => onOpenTab("cbk")}>
                Open the register
              </Button>
            }
          />
          <dl className="mt-6 grid gap-6 sm:grid-cols-3">
            <div>
              <dt className="text-[0.75rem] text-forest-900/45">Adherence</dt>
              <dd className="mt-1 font-[family-name:var(--font-serif)] text-3xl tabular-nums">
                {cbk.score === null ? "—" : `${Math.round(cbk.score * 100)}%`}
              </dd>
              <p className="text-[0.75rem] text-forest-900/45">
                {cbk.complete} of {cbk.counted} requirements complete
              </p>
            </div>
            <div>
              <dt className="text-[0.75rem] text-forest-900/45">Rating</dt>
              <dd className="mt-2">{cbk.rag ? <RagChip rag={cbk.rag} /> : "—"}</dd>
            </div>
            <div>
              <dt className="text-[0.75rem] text-forest-900/45">Green share of loan book</dt>
              <dd className="mt-1 font-[family-name:var(--font-serif)] text-3xl tabular-nums">
                {green === null ? "—" : `${green.toFixed(1)}%`}
              </dd>
            </div>
          </dl>
        </Panel>
      )}

      <Panel>
        <PanelHeading
          eyebrow="Regulation"
          title="Your reporting timeline"
          blurb="When IFRS S1 and S2 sustainability reporting starts to apply to you, and what assurance is expected. Pick the country you report in."
          aside={
            <div className="w-full sm:w-64">
              <Select
                aria-label="Country you report in"
                value={workspace.country ?? ""}
                onChange={onCountry}
                placeholder="Choose a country"
                options={ROADMAP.map((r) => ({
                  value: r.code,
                  label: r.name,
                  hint: r.regulator,
                }))}
              />
            </div>
          }
        />

        {country ? (
          <dl className="mt-6 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-[0.75rem] text-forest-900/45">Who sets the rules</dt>
              <dd className="mt-1 text-[0.9375rem]">
                {country.regulator} · reports in {country.currency}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[0.75rem] text-forest-900/45">Timeline</dt>
              <dd className="mt-1 max-w-[70ch] text-[0.9375rem] leading-relaxed">{country.timeline}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[0.75rem] text-forest-900/45">Assurance</dt>
              <dd className="mt-1 max-w-[70ch] text-[0.9375rem] leading-relaxed">{country.assurance}</dd>
            </div>
          </dl>
        ) : (
          <div className="mt-6">
            <Empty>Choose a country above and its timeline and assurance track will show here.</Empty>
          </div>
        )}
        <p className="mt-6 text-[0.8125rem] leading-relaxed text-forest-900/45">
          Taken from the RMI East Africa 2027 workbook. Regulators revise these dates, so check the
          latest circular before you plan around them.
        </p>
      </Panel>
    </div>
  );
}
