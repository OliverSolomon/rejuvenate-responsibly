import type { ReactNode } from "react";
import { RAG_LABEL, type Rag } from "@/lib/rmi/cbk";
import type { Level } from "@/lib/rmi/respondent-dashboard";
import type { BandName } from "@/lib/rmi/scoring-settings";
import type { SaveState } from "./use-saver";

/** The small pieces every tab is built from, so they all read the same. */

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-card border border-forest-900/10 bg-bone-50 p-5 sm:p-7 ${className}`}
    >
      {children}
    </div>
  );
}

export function PanelHeading({
  eyebrow,
  title,
  blurb,
  aside,
}: {
  eyebrow?: string;
  title: string;
  blurb?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow text-forest-900/45">{eyebrow}</p>}
        <h2 className="display mt-1 text-[clamp(1.35rem,2.4vw,1.75rem)]">{title}</h2>
        {blurb && (
          <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-forest-900/60">
            {blurb}
          </p>
        )}
      </div>
      {aside}
    </div>
  );
}

export function Kpi({
  label,
  value,
  unit,
  sub,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-forest-900/10 bg-bone-50 p-4 sm:p-5">
      <p className="text-[0.75rem] text-forest-900/50">{label}</p>
      <p className="mt-2 flex items-baseline gap-1.5 font-[family-name:var(--font-serif)] text-[2rem] leading-none tabular-nums">
        {value}
        {unit && <span className="text-[0.875rem] text-forest-900/40">{unit}</span>}
      </p>
      {sub && <p className="mt-2 text-[0.8125rem] leading-snug text-forest-900/55">{sub}</p>}
    </div>
  );
}

const LEVEL_STYLE: Record<Level, string> = {
  Emerging: "bg-clay-400/12 text-clay-500",
  Adequate: "bg-forest-900/6 text-forest-900/70",
  Strategic: "bg-lime-100 text-forest-700",
  Excellent: "bg-lime-200 text-forest-800",
};

export function LevelChip({ level }: { level: Level }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-[0.75rem] font-medium ${LEVEL_STYLE[level]}`}
    >
      {level}
    </span>
  );
}

const BAND_STYLE: Record<BandName, string> = {
  Advanced: "bg-lime-200 text-forest-800",
  Developing: "bg-lime-100 text-forest-700",
  Emerging: "bg-[#f4e4b8] text-[#6f5208]",
  Baseline: "bg-clay-400/15 text-clay-500",
};

/** The readiness band, in words as well as colour. */
export function BandChip({ band }: { band: BandName | null }) {
  if (!band) return <span className="text-forest-900/40">{"—"}</span>;
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[0.75rem] font-medium ${BAND_STYLE[band]}`}>
      {band}
    </span>
  );
}

const RAG_STYLE: Record<Rag, string> = {
  green: "bg-lime-200 text-forest-800",
  amber: "bg-[#f4e4b8] text-[#6f5208]",
  red: "bg-clay-400/15 text-clay-500",
};

/** Red, amber or green, in words as well as colour. */
export function RagChip({ rag }: { rag: Rag }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-[0.75rem] font-medium ${RAG_STYLE[rag]}`}
    >
      {RAG_LABEL[rag]}
    </span>
  );
}

/** A thin horizontal bar, 0 to 100, with the figure beside it. */
export function Meter({
  value,
  tone = "forest",
  label,
}: {
  value: number;
  tone?: "forest" | "lime";
  label: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-3">
      <span
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped)}
        className="relative h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-forest-900/8"
      >
        <span
          className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ${
            tone === "lime" ? "bg-lime-500" : "bg-forest-700"
          }`}
          style={{ width: `${clamped}%` }}
        />
      </span>
      <span className="w-9 shrink-0 text-right text-[0.875rem] tabular-nums">
        {Math.round(clamped)}
      </span>
    </div>
  );
}

const SAVE_LABEL: Record<SaveState, string> = {
  idle: "Saved to your reference",
  saving: "Saving...",
  saved: "Saved",
  error: "Not saved",
};

export function SaveBadge({ state, message }: { state: SaveState; message?: string | null }) {
  return (
    <span
      role="status"
      title={state === "error" && message ? message : undefined}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[0.75rem] ${
        state === "error" ? "bg-clay-400/12 text-clay-500" : "bg-forest-900/6 text-forest-900/55"
      }`}
    >
      <span
        aria-hidden
        className={`h-1.5 w-1.5 rounded-full ${
          state === "saving"
            ? "bg-forest-500"
            : state === "error"
              ? "bg-clay-400"
              : "bg-lime-500"
        }`}
      />
      {SAVE_LABEL[state]}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-forest-900/15 p-5 text-[0.9375rem] leading-relaxed text-forest-900/55">
      {children}
    </p>
  );
}

export const pts = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;
export const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
