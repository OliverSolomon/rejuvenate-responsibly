"use client";

import { useRouter } from "next/navigation";
import { ShareStep } from "../share-step";
import type { Session } from "../use-assessment";
import type { RespondentView } from "@/lib/rmi/respondent-dashboard";
import { Empty, Meter, Panel, PanelHeading, longDate, pts } from "./bits";

export function StakeholdersTab({
  view,
  session,
}: {
  view: RespondentView;
  session: Session;
}) {
  const router = useRouter();
  const { stakeholders: st } = view;
  const waiting = st.invited - st.received;

  return (
    <div className="flex flex-col gap-6">
      <Panel>
        <PanelHeading
          eyebrow="Invitations"
          title="Who has answered"
          blurb={
            st.invited === 0
              ? "You have not invited anyone yet. Your report is written once the people you invite have answered."
              : waiting > 0
                ? `${st.received} of ${st.invited} have answered. Your report is written when the last one does, and we email you the link.`
                : "Everyone you invited has answered."
          }
        />

        <div className="mt-6">
          {st.shares.length === 0 ? (
            <Empty>Nobody yet. Use the form below to invite up to five people at a time.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-forest-900/8 border-y border-forest-900/8">
              {st.shares.map((s, i) => (
                <li key={`${s.name}-${s.invitedAt}-${i}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-forest-900">{s.name || "Unnamed guest"}</p>
                    <p className="text-[0.8125rem] text-forest-900/50">
                      {s.relationship || "Relationship not given"} · invited {longDate(s.invitedAt)}
                    </p>
                  </div>
                  {s.respondedAt ? (
                    <span className="rounded-full bg-lime-100 px-3 py-1 text-[0.8125rem] text-forest-700">
                      Answered {longDate(s.respondedAt)}
                    </span>
                  ) : s.undelivered ? (
                    <span className="rounded-full bg-clay-400/12 px-3 py-1 text-[0.8125rem] text-clay-500">
                      Email did not arrive
                    </span>
                  ) : (
                    <span className="rounded-full bg-forest-900/6 px-3 py-1 text-[0.8125rem] text-forest-900/60">
                      Waiting
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {st.shares.some((s) => s.undelivered) && (
          <p className="mt-4 max-w-[62ch] text-[0.875rem] leading-relaxed text-forest-900/60">
            If an email did not arrive, check the address for a typo and invite them again below, or
            reply to any email from us and we will send it for you.
          </p>
        )}
      </Panel>

      <Panel>
        <PanelHeading
          eyebrow="Ratings and responses"
          title="How they rate you"
          blurb="Your own score for each pillar next to what your stakeholders said. Their answers are combined, so no one is named or can be picked out."
        />
        {st.consensus ? (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-[0.875rem]">
              <thead>
                <tr className="border-b border-forest-900/10 text-[0.75rem] text-forest-900/50">
                  <th scope="col" className="py-2 pr-4 font-medium">Pillar</th>
                  <th scope="col" className="px-3 py-2 font-medium">You</th>
                  <th scope="col" className="px-3 py-2 font-medium">Stakeholders</th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">Gap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest-900/8">
                {view.pillars.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="py-3.5 pr-4 font-medium">{p.title}</th>
                    <td className="min-w-36 px-3 py-3.5">
                      <Meter value={p.self.score} label={`Your ${p.title} score`} />
                    </td>
                    <td className="min-w-36 px-3 py-3.5">
                      {p.stakeholder ? (
                        <Meter value={p.stakeholder.score} tone="lime" label={`Stakeholder ${p.title} score`} />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3.5 pl-3 text-right tabular-nums">
                      {p.gap === null ? "—" : pts(p.gap)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-6">
            <Empty>
              {st.invited === 0
                ? "Invite stakeholders below. Their ratings appear here as soon as the first one answers."
                : "Nobody has answered yet. Their ratings appear here as soon as the first one does."}
            </Empty>
          </div>
        )}
        <p className="mt-5 text-[0.8125rem] text-forest-900/50">
          Your own answers, one by one, are in the Audit trail tab.
        </p>
      </Panel>

      <div className="rounded-card bg-forest-900 p-6 text-bone-100 sm:p-9 dark-panel">
        <p className="eyebrow text-bone-100/45">Add people</p>
        <h2 className="display mt-3 text-[clamp(1.4rem,2.6vw,1.9rem)] text-bone-50">
          Invite more stakeholders
        </h2>
        <div className="mt-6">
          <ShareStep session={session} onSent={() => router.refresh()} />
        </div>
      </div>
    </div>
  );
}
