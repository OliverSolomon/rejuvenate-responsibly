"use client";

import { useState } from "react";
import { Select } from "@/components/ui/select";
import {
  CONSOLIDATION_OPTIONS,
  EXPOSURE_ROWS,
  GHG_ROWS,
  changePct,
  ghgTotals,
  hasClimateData,
  type Consolidation,
  type Workspace,
} from "@/lib/rmi/workspace";
import { Kpi, Panel, PanelHeading } from "./bits";

const MAX_FIGURE = 1e15;

const tonnes = (n: number) =>
  n.toLocaleString("en-GB", { maximumFractionDigits: 1 });

function change(base: number, curr: number): string {
  const c = changePct(base, curr);
  if (c === null) return "—";
  return `${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(c).toFixed(1)}%`;
}

/**
 * A number box that lets you type "1." or clear it without the value jumping
 * back, which a box bound straight to a number cannot do. The figure it reports
 * is always a finite number, and zero when the box is empty.
 */
export function NumField({
  value,
  onChange,
  label,
  max = MAX_FIGURE,
  className = "w-36",
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  max?: number;
  className?: string;
}) {
  const [text, setText] = useState(value ? String(value) : "");
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      max={max}
      step="any"
      value={text}
      aria-label={label}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        onChange(Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0);
      }}
      className={`h-10 rounded-lg border border-forest-900/15 bg-bone-100 px-3 text-right text-[0.875rem] tabular-nums text-forest-900 focus:border-forest-900/40 ${className}`}
    />
  );
}

export function ClimateTab({
  workspace,
  onChange,
}: {
  workspace: Workspace;
  onChange: (next: Workspace) => void;
}) {
  const ghg = workspace.ghg ?? {};
  const exposure = workspace.exposure ?? {};
  const totals = ghgTotals(ghg);

  const setGhg = (key: string, side: "base" | "curr", n: number) => {
    const row = ghg[key] ?? { base: 0, curr: 0 };
    onChange({ ...workspace, ghg: { ...ghg, [key]: { ...row, [side]: n } } });
  };

  const setExposure = (
    key: string,
    patch: Partial<{ amount: number; share: number; horizon: string }>,
  ) => {
    const meta = EXPOSURE_ROWS.find((r) => r.key === key)!;
    const row = exposure[key] ?? { amount: 0, share: 0, horizon: meta.horizon };
    onChange({ ...workspace, exposure: { ...exposure, [key]: { ...row, ...patch } } });
  };

  const scope3Share = totals.gtot.curr > 0 ? (totals.s3tot.curr / totals.gtot.curr) * 100 : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          label="Total gross emissions, this year"
          value={tonnes(totals.gtot.curr)}
          unit="tCO2e"
          sub="Before any carbon credits"
        />
        <Kpi
          label="Change since your base year"
          value={change(totals.gtot.base, totals.gtot.curr)}
          sub={totals.gtot.base ? `Base year ${tonnes(totals.gtot.base)} tCO2e` : "Enter a base year to compare"}
        />
        <Kpi
          label="Share that is scope 3"
          value={scope3Share === null ? "—" : `${Math.round(scope3Share)}%`}
          sub="Value chain emissions, which are usually the largest part"
        />
      </div>

      <Panel>
        <PanelHeading
          eyebrow="Greenhouse gases"
          title="Emissions inventory and targets, gross basis (IFRS S2.29(a))"
          blurb="The figures IFRS S2 asks every reporter to disclose, in tonnes of CO2 equivalent. Fill in what you have measured and leave the rest at zero. Your totals add up as you type."
          aside={
            <div className="w-full sm:w-64">
              <Select
                aria-label="How you decide what counts as yours"
                value={workspace.consolidation ?? ""}
                onChange={(v) => onChange({ ...workspace, consolidation: v as Consolidation })}
                placeholder="How you consolidate"
                options={CONSOLIDATION_OPTIONS.map((o) => ({
                  value: o.value,
                  label: o.label,
                  hint: o.hint,
                }))}
              />
            </div>
          }
        />

        {!hasClimateData(workspace) && (
          <p className="mt-5 rounded-2xl border border-dashed border-forest-900/15 p-4 text-[0.875rem] leading-relaxed text-forest-900/55">
            Nothing entered yet. If you have not measured emissions, that is itself a finding, and the
            gap shows up in your climate answers. Start with scope 1 and scope 2, which are the easiest
            to source.
          </p>
        )}

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-[0.875rem]">
            <thead>
              <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                <th scope="col" className="py-2 pr-4 font-medium">Source</th>
                <th scope="col" className="px-3 py-2 font-medium">Reference</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Base year</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">This year</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Change</th>
                <th scope="col" className="py-2 pl-3 font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/8">
              {GHG_ROWS.map((row) => {
                const computed = row.key === "s3tot" ? totals.s3tot : row.key === "gtot" ? totals.gtot : null;
                const f = ghg[row.key] ?? { base: 0, curr: 0 };
                const base = computed ? computed.base : f.base;
                const curr = computed ? computed.curr : f.curr;
                return (
                  <tr key={row.key} className={computed ? "bg-forest-900/[0.03] font-medium" : ""}>
                    <th scope="row" className="py-3 pr-4 font-medium">{row.metric}</th>
                    <td className="px-3 py-3 text-[0.8125rem] text-forest-900/55">{row.ref}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {computed ? (
                        tonnes(base)
                      ) : (
                        <NumField
                          label={`${row.metric}, base year`}
                          value={f.base}
                          onChange={(n) => setGhg(row.key, "base", n)}
                        />
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {computed ? (
                        tonnes(curr)
                      ) : (
                        <NumField
                          label={`${row.metric}, this year`}
                          value={f.curr}
                          onChange={(n) => setGhg(row.key, "curr", n)}
                        />
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{change(base, curr)}</td>
                    <td className="py-3 pl-3 text-[0.8125rem] font-normal text-forest-900/55">{row.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Exposure and investment"
          title="Climate exposure, capital deployment and internal carbon price (IFRS S2.29(b) to (f))"
          blurb="How much of the business sits in the path of climate risk, how much is aligned with the opportunity, and what you are putting behind it. Enter amounts in the currency you report in."
        />
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-[0.875rem]">
            <thead>
              <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                <th scope="col" className="py-2 pr-4 font-medium">Measure</th>
                <th scope="col" className="px-3 py-2 font-medium">Reference</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Amount</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Share of total, %</th>
                <th scope="col" className="px-3 py-2 font-medium">Time frame</th>
                <th scope="col" className="py-2 pl-3 font-medium">Shows up in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/8">
              {EXPOSURE_ROWS.map((row) => {
                const f = exposure[row.key] ?? { amount: 0, share: 0, horizon: row.horizon };
                return (
                  <tr key={row.key}>
                    <th scope="row" className="py-3 pr-4 font-medium">{row.metric}</th>
                    <td className="px-3 py-3 text-[0.8125rem] text-forest-900/55">{row.ref}</td>
                    <td className="px-3 py-3 text-right">
                      <NumField
                        label={`${row.metric}, amount`}
                        value={f.amount}
                        onChange={(n) => setExposure(row.key, { amount: n })}
                      />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <NumField
                        label={`${row.metric}, share of total`}
                        value={f.share}
                        max={100}
                        className="w-24"
                        onChange={(n) => setExposure(row.key, { share: n })}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        value={f.horizon}
                        maxLength={80}
                        aria-label={`${row.metric}, time frame`}
                        onChange={(e) => setExposure(row.key, { horizon: e.target.value })}
                        className="h-10 w-56 rounded-lg border border-forest-900/15 bg-bone-100 px-3 text-[0.875rem] text-forest-900 focus:border-forest-900/40"
                      />
                    </td>
                    <td className="py-3 pl-3 text-[0.8125rem] text-forest-900/55">{row.link}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-5 text-[0.8125rem] leading-relaxed text-forest-900/45">
          These figures are kept for your own tracking and for the consultants reviewing your
          assessment. They do not change your score.
        </p>
      </Panel>
    </div>
  );
}
