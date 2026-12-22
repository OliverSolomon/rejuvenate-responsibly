"use client";

import { Select } from "@/components/ui/select";
import { bandFor, BAND_NOTES } from "@/lib/rmi/scoring-settings";
import { sectorGroupOf } from "@/lib/rmi/readiness";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import { ROADMAP, roadmapFor } from "@/lib/rmi/roadmap";
import { SECTOR_GROUPS } from "@/lib/rmi/question-meta";
import {
  CONSOLIDATION_OPTIONS,
  FOOTPRINT_OPTIONS,
  MATERIALITY_OPTIONS,
  SASB_OPTIONS,
  type Workspace,
} from "@/lib/rmi/workspace";
import { BandChip, Meter, Panel, PanelHeading } from "./bits";

const pct = (n: number) => `${n.toFixed(1)}%`;

/** A row of radio-style buttons for a short list of exclusive choices. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-[0.8125rem] font-medium text-forest-900/70">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <label
              key={o.value}
              title={o.hint}
              className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-[0.8125rem] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-forest-700 ${
                on
                  ? "border-forest-900 bg-forest-900 text-bone-50"
                  : "border-forest-900/15 bg-bone-50 text-forest-900/70 hover:border-forest-900/40"
              }`}
            >
              <input
                type="radio"
                name={label}
                checked={on}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * The consolidated scorecard and group summary, as one card: both combined
 * readiness figures with their bands, the currency and multiplier in force, the
 * regime and assurance track for the primary country, and what is in scope.
 * Shared by the Overview and Scorecard tabs.
 */
export function GroupSummary({ view, workspace }: { view: RespondentView; workspace: Workspace }) {
  const { client, stakeholder } = view.ready;
  const settings = view.scoring;
  const country = roadmapFor(workspace.country) ?? roadmapFor("KE")!;
  const group = sectorGroupOf(workspace.sasb);
  const cBand = bandFor(client.totals.combined / 100, settings);
  const sBand = stakeholder ? bandFor(stakeholder.totals.combined / 100, settings) : null;

  const stat = "min-w-0";
  const label = "text-[0.75rem] text-forest-900/50";
  const value =
    "mt-2 font-[family-name:var(--font-serif)] text-[2rem] leading-none tabular-nums";

  return (
    <Panel>
      <PanelHeading
        eyebrow="Consolidated scorecard"
        title="Group summary"
        blurb="Where you stand across every domain, weighed for the country you report in."
      />

      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4 lg:divide-x lg:divide-forest-900/10 [&>div]:lg:pl-6 [&>div:first-child]:lg:pl-0">
        <div className={stat}>
          <dt className={label}>Clients combined</dt>
          <dd className={value}>{pct(client.totals.combined)}</dd>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem] text-forest-900/55">
            <BandChip band={cBand} />
            <span>
              {client.answered} of {client.inScope} answered
            </span>
          </p>
        </div>
        <div className={stat}>
          <dt className={label}>Stakeholders combined</dt>
          <dd className={value}>{stakeholder ? pct(stakeholder.totals.combined) : "Waiting"}</dd>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem] text-forest-900/55">
            {stakeholder ? (
              <>
                <BandChip band={sBand} />
                <span>
                  {view.stakeholders.received} of {view.stakeholders.invited} answered
                </span>
              </>
            ) : view.stakeholders.invited > 0 ? (
              "Shown once the first stakeholder answers."
            ) : (
              "Invite stakeholders from the Stakeholders tab."
            )}
          </p>
        </div>
        <div className={stat}>
          <dt className={label}>Active currency</dt>
          <dd className={value}>{country.currency}</dd>
          <p className="mt-2 text-[0.8125rem] text-forest-900/55">{country.name} default</p>
        </div>
        <div className={stat}>
          <dt className={label}>Dual and impact multiplier</dt>
          <dd className={value}>{client.multiplier.toFixed(2)}x</dd>
          <p className="mt-2 text-[0.8125rem] text-forest-900/55">{country.code} primary</p>
        </div>
      </dl>

      <div className="mt-6 grid gap-5 border-t border-forest-900/10 pt-6 sm:grid-cols-2">
        <div>
          <p className={label}>
            {country.name} ({country.regulator}) timeline
          </p>
          <p className="mt-1 text-[0.875rem] leading-relaxed">{country.timeline}</p>
        </div>
        <div>
          <p className={label}>Assurance track</p>
          <p className="mt-1 text-[0.875rem] leading-relaxed">{country.assurance}</p>
        </div>
      </div>

      <p className="mt-5 text-[0.8125rem] leading-relaxed text-forest-900/55">
        Clients in scope: {client.inScope} of {client.total}
        {stakeholder ? ` · Stakeholders in scope: ${stakeholder.inScope} of ${stakeholder.total}` : ""} · Sector
        group: {group === "ALL" ? "all sectors" : SECTOR_GROUPS[group as keyof typeof SECTOR_GROUPS]}.
        {cBand && ` Your band: ${BAND_NOTES[cBand]}`}
      </p>
    </Panel>
  );
}

/**
 * One table for every domain: the four pillars and the IFRS S1/S2, climate and
 * group domains, for clients and stakeholders, on the shared engine.
 */
export function DomainBreakdown({ view }: { view: RespondentView }) {
  const { client, stakeholder } = view.ready;

  return (
    <Panel>
      <PanelHeading
        eyebrow="Domain breakdown"
        title="Re-normalised across in-scope items"
        blurb="All seven domains in one place: the four pillars, then IFRS S1/S2 readiness, climate metrics and group coordination. Each domain's share of the whole assessment, what you have earned on the main questions and the follow-ups, and how ready you are within it. Questions out of scope or marked N/A leave the pool, so they never count for or against you."
      />
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[64rem] text-left text-[0.875rem]">
          <thead>
            <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
              <th scope="col" className="py-2 pr-4 font-medium">Domain</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">In scope</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Clients max</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Base</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Follow-up</th>
              <th scope="col" className="px-3 py-2 font-medium">Clients readiness</th>
              <th scope="col" className="px-3 py-2 font-medium">Band</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Stakeholders max</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Base</th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">Stakeholders readiness</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-forest-900/8">
            {client.domains.map((d) => {
              const s = stakeholder?.domains.find((x) => x.id === d.id);
              const sIn = Boolean(s && s.inScope > 0);
              return (
                <tr key={d.id} className={d.inScope === 0 ? "text-forest-900/40" : undefined}>
                  <th scope="row" className="py-3.5 pr-4 font-medium">
                    {d.title}
                    {d.kind === "ifrs" && (
                      <span className="ml-2 rounded-full bg-forest-900/6 px-2 py-0.5 text-[0.6875rem] font-normal text-forest-900/55">
                        IFRS
                      </span>
                    )}
                    <span className="block text-[0.75rem] font-normal text-forest-900/45">
                      {d.inScope === 0
                        ? "Nothing in scope for your profile"
                        : `${d.answered} of ${d.inScope} answered`}
                    </span>
                  </th>
                  <td className="px-3 py-3.5 text-right tabular-nums">{d.inScope}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums">{pct(d.max)}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums">{pct(d.base)}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums">{pct(d.follow)}</td>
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
                  <td className="px-3 py-3.5 text-right tabular-nums">{s ? pct(s.max) : "—"}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums">{s ? pct(s.base) : "—"}</td>
                  <td className="py-3.5 pl-3 text-right tabular-nums">
                    {!sIn || s?.readiness == null ? "N/A" : `${s.readiness.toFixed(1)}%`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Readiness by country, with the timeline gap and room for estimates for the other countries in a group. */
export function GroupTable({
  view,
  workspace,
  onWorkspace,
}: {
  view: RespondentView;
  workspace: Workspace;
  onWorkspace: (next: Workspace) => void;
}) {
  const { client, stakeholder } = view.ready;
  const settings = view.scoring;
  const set = (patch: Partial<Workspace>) => onWorkspace({ ...workspace, ...patch });
  const additional = new Set(workspace.additionalCountries ?? []);
  const primaryReadiness = stakeholder
    ? (client.totals.combined + stakeholder.totals.combined) / 2
    : client.totals.combined;

  return (
    <Panel>
      <PanelHeading
        eyebrow="Group"
        title="Multi-country readiness and timeline gap analysis"
        blurb="Your primary country is scored from your answers. For the other countries in your group, enter your own estimate of readiness and it is banded the same way."
      />
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[52rem] text-left text-[0.875rem]">
          <thead>
            <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
              <th scope="col" className="py-2 pr-4 font-medium">Country or subsidiary</th>
              <th scope="col" className="px-3 py-2 font-medium">Role</th>
              <th scope="col" className="px-3 py-2 font-medium">Key timeline and regime</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Readiness</th>
              <th scope="col" className="px-3 py-2 font-medium">Band</th>
              <th scope="col" className="py-2 pl-3 font-medium">Estimate for other countries</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-forest-900/8">
            {ROADMAP.map((r) => {
              const primary = r.code === (workspace.country ?? "KE");
              const role = primary
                ? "Primary reporting country"
                : additional.has(r.code)
                  ? "Additional operating country"
                  : "Not selected";
              const manual = workspace.countryReadiness?.[r.code];
              const value = primary ? primaryReadiness : manual;
              const band = typeof value === "number" ? bandFor(value / 100, settings) : null;
              return (
                <tr key={r.code} className={role === "Not selected" ? "text-forest-900/45" : undefined}>
                  <th scope="row" className="py-3.5 pr-4 font-medium">
                    {r.name} <span className="font-normal text-forest-900/45">({r.regulator})</span>
                  </th>
                  <td className="px-3 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[0.75rem] ${
                        primary ? "bg-forest-900 text-bone-50" : "bg-forest-900/6"
                      }`}
                    >
                      {role}
                    </span>
                  </td>
                  <td className="max-w-[26rem] px-3 py-3.5 text-[0.8125rem] leading-snug">{r.timeline}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    {typeof value === "number" ? pct(value) : "—"}
                  </td>
                  <td className="px-3 py-3.5">
                    <BandChip band={band} />
                  </td>
                  <td className="py-3.5 pl-3">
                    {primary ? (
                      <span className="text-[0.8125rem] text-forest-900/50">{stakeholder ? "Auto, average of your answers and your stakeholders'" : "Auto, from your answers"}</span>
                    ) : (
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={100}
                        step={0.1}
                        aria-label={`Estimated readiness for ${r.name}, percent`}
                        value={manual ?? ""}
                        onChange={(e) => {
                          const next = { ...(workspace.countryReadiness ?? {}) };
                          if (e.target.value === "") delete next[r.code];
                          else next[r.code] = Math.min(100, Math.max(0, Number(e.target.value)));
                          set({ countryReadiness: next });
                        }}
                        className="h-10 w-28 rounded-xl border border-forest-900/15 bg-bone-50 px-3 text-[16px] tabular-nums focus:border-forest-700 focus:outline-none sm:text-[0.875rem]"
                        placeholder="%"
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function ScorecardTab({
  view,
  workspace,
  onWorkspace,
}: {
  view: RespondentView;
  workspace: Workspace;
  onWorkspace: (next: Workspace) => void;
}) {
  const country = roadmapFor(workspace.country) ?? roadmapFor("KE")!;
  const sector = SASB_OPTIONS.find((o) => o.value === workspace.sasb);
  const isMulti = workspace.footprint === "multi";


  const set = (patch: Partial<Workspace>) => onWorkspace({ ...workspace, ...patch });

  const others = ROADMAP.filter((r) => r.code !== (workspace.country ?? "KE"));
  const additional = new Set(workspace.additionalCountries ?? []);

  function toggleCountry(code: string) {
    const next = new Set(additional);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    set({ additionalCountries: [...next] });
  }

  return (
    <div className="flex flex-col gap-6">
      <GroupSummary view={view} workspace={workspace} />

      {/* ------------------------------- profile ------------------------------- */}
      <Panel>
        <PanelHeading
          eyebrow="Entity profile"
          title="Country, group scope and materiality"
          blurb="These choices decide which questions are in scope, whether the group questions are asked, and which country multiplier applies. Change one and every figure here moves."
        />
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div>
            <p className="text-[0.8125rem] font-medium text-forest-900/70">Primary reporting country</p>
            <div className="mt-2 max-w-sm">
              <Select
                aria-label="Primary reporting country"
                value={workspace.country ?? ""}
                onChange={(country) =>
                  set({
                    country,
                    additionalCountries: (workspace.additionalCountries ?? []).filter((c) => c !== country),
                  })
                }
                placeholder="Choose a country"
                options={ROADMAP.map((r) => ({ value: r.code, label: r.name, hint: r.regulator }))}
              />
            </div>
          </div>
          <div>
            <p className="text-[0.8125rem] font-medium text-forest-900/70">SASB industry standard</p>
            <div className="mt-2 max-w-sm">
              <Select
                aria-label="SASB industry standard"
                value={workspace.sasb ?? ""}
                onChange={(sasb) => set({ sasb: sasb as Workspace["sasb"] })}
                placeholder="All sectors"
                options={SASB_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              />
            </div>
          </div>
          <Choice
            label="Operating footprint"
            value={workspace.footprint}
            options={FOOTPRINT_OPTIONS}
            onChange={(footprint) =>
              set({ footprint, additionalCountries: footprint === "single" ? [] : workspace.additionalCountries })
            }
          />
          <Choice
            label="Assessment materiality"
            value={workspace.materiality}
            options={MATERIALITY_OPTIONS}
            onChange={(materiality) => set({ materiality })}
          />
          <Choice
            label="GHG consolidation approach"
            value={workspace.consolidation}
            options={CONSOLIDATION_OPTIONS}
            onChange={(consolidation) => set({ consolidation })}
          />
          {isMulti && (
            <fieldset>
              <legend className="text-[0.8125rem] font-medium text-forest-900/70">Additional operating countries</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {others.map((r) => {
                  const on = additional.has(r.code);
                  return (
                    <label
                      key={r.code}
                      className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-[0.8125rem] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-forest-700 ${
                        on
                          ? "border-forest-700 bg-lime-100 text-forest-800"
                          : "border-forest-900/15 bg-bone-50 text-forest-900/70 hover:border-forest-900/40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggleCountry(r.code)}
                        className="sr-only"
                      />
                      {r.name}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        </div>
        <dl className="mt-6 grid gap-4 border-t border-forest-900/10 pt-6 sm:grid-cols-2">
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">
              {country.name} ({country.regulator}) timeline
            </dt>
            <dd className="mt-1 text-[0.875rem] leading-relaxed">{country.timeline}</dd>
          </div>
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">Assurance track</dt>
            <dd className="mt-1 text-[0.875rem] leading-relaxed">{country.assurance}</dd>
          </div>
        </dl>
        {sector && (
          <p className="mt-4 text-[0.8125rem] text-forest-900/50">Industry: {sector.label}.</p>
        )}
      </Panel>

      <DomainBreakdown view={view} />

      <GroupTable view={view} workspace={workspace} onWorkspace={onWorkspace} />
    </div>
  );
}
