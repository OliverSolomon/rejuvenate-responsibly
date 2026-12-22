"use client";

import Link from "next/link";
import { SECTIONS, type SectionId } from "@/lib/rmi/questions";

export type SectionCount = { answered: number; total: number };

export function SectionRail({
  counts,
  active,
  profileComplete,
  answered,
  total,
  exitHref,
  stakeholders,
  onJump,
}: {
  counts: Record<SectionId, SectionCount>;
  active: string;
  profileComplete: boolean;
  /** Questions answered of all of them, shown here so no bar is needed across the top. */
  answered: number;
  total: number;
  /** Leave and come back later. Everything has already saved. */
  exitHref?: string;
  /** People invited so far. Left out for surveys that have no such section. */
  stakeholders?: number;
  /** A link was pressed, so a folded section can open. */
  onJump?: (id: string) => void;
}) {
  const overall = total ? Math.round((answered / total) * 100) : 0;
  const items = [
    { id: "about-you", label: "About you", answered: profileComplete ? 1 : 0, total: 1 },
    ...(stakeholders === undefined
      ? []
      : [{ id: "stakeholders", label: "Stakeholders", answered: Math.min(1, stakeholders), total: 1 }]),
    ...SECTIONS.filter((s) => counts[s.id].total > 0).map((s) => ({
      id: s.id,
      label: s.title,
      answered: counts[s.id].answered,
      total: counts[s.id].total,
    })),
  ];

  return (
    <nav aria-label="Assessment sections" className={`sticky ${exitHref ? "top-8" : "top-24"}`}>
      <div className="mb-4 px-3">
        <p className="flex items-baseline justify-between gap-2">
          <span className="eyebrow text-forest-900/40">Progress</span>
          <span className="text-[0.8125rem] tabular-nums text-forest-900/60">
            {answered} of {total}
          </span>
        </p>
        <div
          role="progressbar"
          aria-label="Questions answered"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={answered}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-forest-900/10"
        >
          <div
            className="h-full rounded-full bg-forest-700 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${overall}%` }}
          />
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {items.map((item) => {
          const done = item.answered === item.total;
          const isActive = active === item.id;
          const pct = item.total ? (item.answered / item.total) * 100 : 0;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={() => onJump?.(item.id)}
                aria-current={isActive ? "true" : undefined}
                className={`block rounded-xl px-3 py-2.5 transition-colors ${
                  isActive ? "bg-forest-900/6" : "hover:bg-forest-900/[0.035]"
                }`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span
                    className={`text-[0.875rem] leading-snug ${
                      isActive ? "font-medium text-forest-900" : "text-forest-900/65"
                    }`}
                  >
                    {item.label}
                  </span>
                  {done ? (
                    <svg
                      viewBox="0 0 14 14"
                      aria-hidden
                      className="h-3.5 w-3.5 shrink-0 text-lime-600"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    >
                      <path d="m2.5 7.3 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <span className="shrink-0 text-[0.75rem] tabular-nums text-forest-900/40">
                      {item.answered}/{item.total}
                    </span>
                  )}
                </span>
                {item.total > 1 && (
                  <span className="mt-2 block h-1 overflow-hidden rounded-full bg-forest-900/8">
                    <span
                      className="block h-full rounded-full bg-forest-700 transition-[width] duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ol>
      {exitHref && (
        <div className="mt-5 px-3">
          <Link
            href={exitHref}
            className="flex h-10 w-full items-center justify-center rounded-full bg-forest-900 text-[0.875rem] font-medium text-bone-50 transition-[background-color,transform] duration-150 hover:bg-forest-800 active:scale-[0.97] motion-reduce:transition-none"
          >
            Save and exit
          </Link>
          <p className="mt-2 text-center text-[0.75rem] leading-snug text-forest-900/45">
            Your answers save as you go.
          </p>
        </div>
      )}
    </nav>
  );
}
