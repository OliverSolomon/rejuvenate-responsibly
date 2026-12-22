"use client";

import { ScoreDial } from "../score-dial";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cbkScore, greenShare } from "@/lib/rmi/cbk";
import { ROADMAP, roadmapFor } from "@/lib/rmi/roadmap";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import type { Workspace } from "@/lib/rmi/workspace";
import { changePct, ghgTotals, hasClimateData } from "@/lib/rmi/workspace";
import { BandChip, Empty, Kpi, LevelChip, Meter, Panel, PanelHeading, RagChip, pts } from "./bits";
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

  // The three domains beyond the four pillars: IFRS S1/S2 readiness, climate
  // metrics and group coordination. They come from the shared readiness engine.
  const { client: ready, stakeholder: readyStake } = view.ready;
  const extraDomains = ready.domains.filter((d) => d.kind === "ifrs");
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

      <Panel>
        <PanelHeading
          eyebrow="Breakdown"
          title="Pillar by pillar"
          blurb="The four pillars, then the IFRS S1/S2 readiness, climate metrics and group domains. For a pillar, coverage is how many practices exist, depth is how many go the extra step, and the score is the average of the two. For the IFRS domains the figure is readiness, re-normalised over what is in scope for you."
        />
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-[0.875rem]">
            <thead>
              <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                <th scope="col" className="py-2 pr-4 font-medium">Pillar</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Coverage</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Depth</th>
                <th scope="col" className="px-3 py-2 font-medium">Score or readiness</th>
                <th scope="col" className="px-3 py-2 font-medium">Level or band</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Stakeholders</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">Gap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/8">
              {view.pillars.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="py-3.5 pr-4 font-medium">
                    {p.title}
                    <span className="block text-[0.75rem] font-normal text-forest-900/45">
                      {p.self.answered} of {p.self.total} answered
                    </span>
                  </th>
                  <td className="px-3 py-3.5 text-right tabular-nums">{Math.round(p.self.coverage)}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums">{Math.round(p.self.depth)}</td>
                  <td className="min-w-40 px-3 py-3.5">
                    <Meter value={p.self.score} label={`${p.title} score`} />
                  </td>
                  <td className="px-3 py-3.5">
                    <LevelChip level={p.self.level} />
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    {p.stakeholder ? Math.round(p.stakeholder.score) : "—"}
                  </td>
                  <td className="py-3.5 pl-3 text-right tabular-nums">
                    {p.gap === null ? "—" : pts(p.gap)}
                  </td>
                </tr>
              ))}
              {extraDomains.length > 0 && (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={7}
                    className="bg-forest-900/[0.03] px-3 py-2 text-left text-[0.6875rem] font-medium tracking-wide text-forest-900/55 uppercase"
                  >
                    IFRS S1/S2, climate and group domains
                  </th>
                </tr>
              )}
              {extraDomains.map((d) => {
                const sd = readyStake?.domains.find((x) => x.id === d.id);
                const gapPts = d.readiness !== null && sd?.readiness != null ? d.readiness - sd.readiness : null;
                return (
                  <tr key={d.id} className={d.inScope === 0 ? "text-forest-900/40" : undefined}>
                    <th scope="row" className="py-3.5 pr-4 font-medium">
                      {d.title}
                      <span className="ml-2 rounded-full bg-forest-900/6 px-2 py-0.5 text-[0.6875rem] font-normal text-forest-900/55">
                        IFRS
                      </span>
                      <span className="block text-[0.75rem] font-normal text-forest-900/45">
                        {d.inScope === 0
                          ? "Nothing in scope for your profile"
                          : `${d.answered} of ${d.inScope} answered`}
                      </span>
                    </th>
                    <td className="px-3 py-3.5 text-right tabular-nums text-forest-900/35">—</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-forest-900/35">—</td>
                    <td className="min-w-40 px-3 py-3.5">
                      {d.readiness === null ? (
                        <span className="text-forest-900/40">N/A</span>
                      ) : (
                        <Meter value={d.readiness} label={`${d.title} readiness`} />
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <BandChip band={d.band} />
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      {sd?.readiness == null ? "—" : Math.round(sd.readiness)}
                    </td>
                    <td className="py-3.5 pl-3 text-right tabular-nums">
                      {gapPts === null ? "—" : pts(gapPts)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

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
