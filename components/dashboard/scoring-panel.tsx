"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DEFAULT_SCORING, type ScoringSettings } from "@/lib/rmi/scoring-settings";
import { ROADMAP } from "@/lib/rmi/roadmap";

/**
 * How assessments are scored: partial credit, how the main question and its
 * follow-up share the score, where the readiness bands begin, and the weight
 * multiplier on dual-lens (impact) questions for each East African country.
 *
 * The inputs hold text while being typed, so clearing a field to retype it does
 * not jump back to a number. Everything is checked and clamped on the server.
 */

type Draft = {
  partialFactor: string;
  baseWeightShare: string;
  advanced: string;
  developing: string;
  emerging: string;
  multipliers: Record<string, string>;
};

const toDraft = (s: ScoringSettings): Draft => ({
  partialFactor: String(s.partialFactor),
  baseWeightShare: String(s.baseWeightShare),
  advanced: String(s.bands.advanced),
  developing: String(s.bands.developing),
  emerging: String(s.bands.emerging),
  multipliers: Object.fromEntries(Object.entries(s.multipliers).map(([k, v]) => [k, String(v)])),
});

const FIELD =
  "mt-1.5 h-11 w-full rounded-xl border border-forest-900/15 bg-bone-50 px-3 text-[16px] tabular-nums focus:border-forest-700 focus:outline-none sm:text-[0.9375rem]";

export function ScoringPanel({
  initial,
  customised,
  readOnly,
}: {
  initial: ScoringSettings;
  customised: boolean;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);

  const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  async function send(body: unknown, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/dashboard/scoring", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "That could not be saved.");
      setDraft(toDraft(data.settings as ScoringSettings));
      setMessage({ kind: "ok", text: done });
      router.refresh();
    } catch (err) {
      setMessage({ kind: "bad", text: err instanceof Error ? err.message : "That could not be saved." });
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const values = [draft.partialFactor, draft.baseWeightShare, draft.advanced, draft.developing, draft.emerging, ...Object.values(draft.multipliers)];
    if (values.some((v) => !Number.isFinite(num(v)))) {
      setMessage({ kind: "bad", text: "Every field needs a number." });
      return;
    }
    void send(
      {
        settings: {
          partialFactor: num(draft.partialFactor),
          baseWeightShare: num(draft.baseWeightShare),
          bands: {
            advanced: num(draft.advanced),
            developing: num(draft.developing),
            emerging: num(draft.emerging),
          },
          multipliers: Object.fromEntries(Object.entries(draft.multipliers).map(([k, v]) => [k, num(v)])),
        },
      },
      "Saved. Scores everywhere now use these settings.",
    );
  }

  const d = DEFAULT_SCORING;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-card border border-forest-900/10 bg-bone-50 p-6 sm:p-8">
        <h2 className="display text-[1.125rem]">Scoring parameters</h2>
        <p className="mt-2 max-w-[62ch] text-[0.875rem] leading-relaxed text-forest-900/60">
          How an answer turns into points. These apply to every assessment in this company, the
          four pillars and the IFRS S1/S2 module alike, and take effect straight away.
        </p>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="text-[0.8125rem] font-medium text-forest-900/70">Partial credit factor, 0 to 1</span>
            <input
              inputMode="decimal"
              className={FIELD}
              value={draft.partialFactor}
              disabled={readOnly}
              onChange={(e) => set({ partialFactor: e.target.value })}
            />
            <span className="mt-1 block text-[0.75rem] text-forest-900/45">
              What a Partial answer earns of a Yes. Default {d.partialFactor}.
            </span>
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-medium text-forest-900/70">
              Base weight share in combined readiness, 0 to 1
            </span>
            <input
              inputMode="decimal"
              className={FIELD}
              value={draft.baseWeightShare}
              disabled={readOnly}
              onChange={(e) => set({ baseWeightShare: e.target.value })}
            />
            <span className="mt-1 block text-[0.75rem] text-forest-900/45">
              How much of the score comes from the main question. The rest comes from the follow-up.
              Default {d.baseWeightShare}.
            </span>
          </label>
        </div>

        <h3 className="mt-8 text-[0.9375rem] font-medium">Readiness bands</h3>
        <p className="mt-1 text-[0.8125rem] text-forest-900/55">
          The lowest combined readiness, as a share of 1, for each band. Under Emerging is Baseline.
        </p>
        <div className="mt-4 grid gap-5 sm:grid-cols-3">
          {(
            [
              ["advanced", "Advanced at or above", d.bands.advanced],
              ["developing", "Developing at or above", d.bands.developing],
              ["emerging", "Emerging at or above", d.bands.emerging],
            ] as const
          ).map(([key, label, def]) => (
            <label key={key} className="block">
              <span className="text-[0.8125rem] font-medium text-forest-900/70">{label}</span>
              <input
                inputMode="decimal"
                className={FIELD}
                value={draft[key]}
                disabled={readOnly}
                onChange={(e) => set({ [key]: e.target.value } as Partial<Draft>)}
              />
              <span className="mt-1 block text-[0.75rem] text-forest-900/45">Default {def}.</span>
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-card border border-forest-900/10 bg-bone-50 p-6 sm:p-8">
        <h2 className="display text-[1.125rem]">Country dual and impact multipliers</h2>
        <p className="mt-2 max-w-[62ch] text-[0.875rem] leading-relaxed text-forest-900/60">
          Dual-lens questions ask about impact on people and land as well as financial effect.
          Their weight is multiplied by the figure for the entity&rsquo;s primary reporting country, so
          where regulators and lenders look harder at impact, those questions count for more. Everything
          is re-normalised to 100 afterwards, so a higher multiplier shifts weight toward impact
          questions rather than inflating scores.
        </p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[26rem] text-left text-[0.875rem]">
            <thead>
              <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                <th scope="col" className="py-2 pr-4 font-medium">Code</th>
                <th scope="col" className="px-3 py-2 font-medium">Country</th>
                <th scope="col" className="px-3 py-2 font-medium">Regime</th>
                <th scope="col" className="py-2 pl-3 font-medium">Multiplier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/8">
              {ROADMAP.map((r) => (
                <tr key={r.code}>
                  <th scope="row" className="py-3 pr-4 font-medium tabular-nums">{r.code}</th>
                  <td className="px-3 py-3">{r.name}</td>
                  <td className="px-3 py-3 text-forest-900/60">{r.regulator}</td>
                  <td className="py-3 pl-3">
                    <input
                      aria-label={`Multiplier for ${r.name}`}
                      inputMode="decimal"
                      value={draft.multipliers[r.code] ?? ""}
                      disabled={readOnly}
                      onChange={(e) => set({ multipliers: { ...draft.multipliers, [r.code]: e.target.value } })}
                      className="h-10 w-24 rounded-xl border border-forest-900/15 bg-bone-50 px-3 text-[16px] tabular-nums focus:border-forest-700 focus:outline-none sm:text-[0.875rem]"
                    />
                    <span className="ml-3 text-[0.75rem] text-forest-900/40">default {d.multipliers[r.code]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="primary" size="md" onClick={save} disabled={busy || readOnly}>
            {busy ? "Saving..." : "Save scoring settings"}
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={() => void send({ reset: true }, "Back to the defaults.")}
            disabled={busy || readOnly || !customised}
          >
            Reset to defaults
          </Button>
          {readOnly && (
            <span className="text-[0.8125rem] text-forest-900/55">A member can look but not change this.</span>
          )}
          {message && (
            <span
              role="status"
              className={`text-[0.875rem] ${message.kind === "ok" ? "text-forest-700" : "text-clay-500"}`}
            >
              {message.text}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
