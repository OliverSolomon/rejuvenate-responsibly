"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { RESPONSE_LABEL } from "@/lib/rmi/answers";
import type { GapRow } from "@/lib/rmi/readiness";
import type { GapView, RespondentView } from "@/lib/rmi/respondent-dashboard";
import { Empty, Panel, PanelHeading } from "./bits";

const SHOWN = 10;

function GapList({
  items,
  empty,
  showFollowUp,
}: {
  items: GapView[];
  empty: string;
  showFollowUp?: boolean;
}) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return <Empty>{empty}</Empty>;

  const visible = all ? items : items.slice(0, SHOWN);
  return (
    <>
      <ol className="flex flex-col gap-3">
        {visible.map((g, i) => (
          <li
            key={`${g.topic}-${i}`}
            className="flex gap-4 rounded-2xl border border-forest-900/10 bg-bone-100/60 p-4"
          >
            <span className="font-[family-name:var(--font-serif)] text-xl tabular-nums text-forest-900/35">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="font-medium text-forest-900">{g.topic}</p>
                <span className="rounded-full bg-forest-900/6 px-2.5 py-0.5 text-[0.75rem] text-forest-900/60">
                  {g.sectionShort}
                </span>
              </div>
              <p className="mt-1 text-[0.875rem] leading-snug text-forest-900/60">
                {showFollowUp && g.followUp ? g.followUp : g.question}
              </p>
            </div>
            <span
              title="What closing this gap adds to the overall score"
              className="h-fit shrink-0 rounded-full bg-lime-100 px-3 py-1 text-[0.8125rem] font-medium tabular-nums text-forest-700"
            >
              +{g.points.toFixed(1)} pts
            </span>
          </li>
        ))}
      </ol>
      {items.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-4 text-[0.875rem] text-forest-900/65 underline underline-offset-4 hover:text-forest-900"
        >
          {all ? "Show the top ten only" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

/** The reference's ranked table: where you stand on each of the biggest gaps, and what proof you hold. */
function TopTable({ gaps, empty, evidence }: { gaps: GapRow[]; empty: string; evidence: boolean }) {
  if (gaps.length === 0) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[52rem] text-left text-[0.875rem]">
        <thead>
          <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
            <th scope="col" className="py-2 pr-3 font-medium">Rank</th>
            <th scope="col" className="px-3 py-2 font-medium">Domain</th>
            <th scope="col" className="px-3 py-2 font-medium">Topic and question</th>
            <th scope="col" className="px-3 py-2 font-medium">Response</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Gap pts</th>
            {evidence && <th scope="col" className="py-2 pl-3 font-medium">Evidence ref</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-forest-900/8 align-top">
          {gaps.map((g) => (
            <tr key={g.id}>
              <td className="py-3.5 pr-3 font-[family-name:var(--font-serif)] text-lg tabular-nums text-forest-900/40">
                {String(g.rank).padStart(2, "0")}
              </td>
              <td className="px-3 py-3.5 text-[0.8125rem] text-forest-900/70">{g.domain}</td>
              <td className="px-3 py-3.5">
                <p className="font-medium">{g.topic}</p>
                <p className="mt-0.5 max-w-[46ch] text-[0.8125rem] leading-snug text-forest-900/60">
                  {g.followUpOnly && g.followUp ? g.followUp : g.question}
                </p>
                <p className="mt-1 text-[0.6875rem] text-forest-900/40">{g.ref}</p>
              </td>
              <td className="px-3 py-3.5">
                {g.response ? RESPONSE_LABEL[g.response] : <span className="text-forest-900/45">Unanswered</span>}
                {g.followUpOnly && <span className="block text-[0.75rem] text-forest-900/45">Deeper step missing</span>}
              </td>
              <td className="px-3 py-3.5 text-right">
                <span className="rounded-full bg-lime-100 px-2.5 py-0.5 font-medium tabular-nums text-forest-700">
                  +{g.points.toFixed(1)}
                </span>
              </td>
              {evidence && (
                <td className="py-3.5 pl-3 text-[0.8125rem]">
                  {g.evidenceRef ? g.evidenceRef : g.hasEvidence ? "File attached" : <span className="text-forest-900/40">None logged</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GapsTab({ view }: { view: RespondentView }) {
  const unanswered = view.total - view.answered;

  return (
    <div className="flex flex-col gap-6">
      {unanswered > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-forest-900/12 bg-lime-50 p-5">
          <p className="max-w-[60ch] text-[0.9375rem] text-forest-900/75">
            {unanswered} {unanswered === 1 ? "question is" : "questions are"} still open and{" "}
            {unanswered === 1 ? "counts" : "count"} as a no in your score, so{" "}
            {unanswered === 1 ? "it does" : "they do"} not appear below.
          </p>
          <ButtonLink
            href={`/rmi/assessment?id=${view.id}&t=${view.token}`}
            variant="ghost"
            size="sm"
          >
            Answer them
          </ButtonLink>
        </div>
      )}

      <Panel>
        <PanelHeading
          eyebrow="Client readiness"
          title="Top 10 readiness gaps"
          blurb="Across every domain that is in scope for you, the ten questions where the most is still on the table. Each figure is the points it would add to your combined readiness."
        />
        <div className="mt-6">
          <TopTable
            gaps={view.ready.client.gaps}
            evidence
            empty="No gaps calculated yet. Answer the questionnaire and the biggest ones rank here."
          />
        </div>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Their view"
          title="Top 10 stakeholder readiness gaps"
          blurb="The same ranking, from what your stakeholders told you about you."
        />
        <div className="mt-6">
          {view.ready.stakeholder ? (
            <TopTable
              gaps={view.ready.stakeholder.gaps}
              evidence={false}
              empty="Your stakeholders confirmed every practice they were asked about."
            />
          ) : (
            <Empty>
              {view.stakeholders.invited === 0
                ? "Invite stakeholders from the Stakeholders tab and their view will show up here."
                : "Nobody has answered yet. This fills in as soon as the first survey comes back."}
            </Empty>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Start here"
          title="Practices you do not have yet"
          blurb="Everything you answered no to in the four pillars, ranked by what it is worth. Each figure is how many points it would add to your overall score."
        />
        <div className="mt-6">
          <GapList
            items={view.gaps}
            empty="You answered yes to everything you were asked. There are no missing practices."
          />
        </div>
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Go further"
          title="Practices in place that stop short"
          blurb="You said yes, but not to the deeper step behind it. These are the cheapest points to win, since the foundation is already there."
        />
        <div className="mt-6">
          <GapList
            showFollowUp
            items={view.nearMisses}
            empty="Every practice you confirmed also has its deeper step."
          />
        </div>
      </Panel>
    </div>
  );
}
