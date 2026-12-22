import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AccountShell } from "@/components/rmi/account-shell";
import { formatDate } from "@/components/dashboard/status";
import { adminSwitchFor } from "@/lib/rmi/admin-link";
import { RESPONSE_LABEL, baseResponse, followResponse } from "@/lib/rmi/answers";
import { invitationFor } from "@/lib/rmi/invitations";
import { SECTIONS, STAKEHOLDER_QUESTIONS } from "@/lib/rmi/questions";
import { assessmentsFor, currentRespondent, maskContactKey } from "@/lib/rmi/respondent-auth";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Your responses",
  description: "What you told us about an organisation you were asked to rate.",
  path: "/rmi/account/responses",
  private: true,
});

export const dynamic = "force-dynamic";

/**
 * What a stakeholder said about one organisation. Only the person the
 * invitation was addressed to can open it, and only while signed in as that
 * email address.
 */
export default async function ResponsesPage({ params }: { params: Promise<{ token: string }> }) {
  const key = await currentRespondent();
  if (!key) redirect("/rmi/login");

  const { token } = await params;
  const found = await invitationFor(key, token);
  if (!found) notFound();

  const { invitation, response } = found;
  const [owned, adminSwitch] = await Promise.all([
    assessmentsFor(key).catch(() => []),
    adminSwitchFor(key),
  ]);

  const answers = response?.answers ?? {};
  const rows = STAKEHOLDER_QUESTIONS.filter((q) => answers[q.id]);

  return (
    <AccountShell contact={maskContactKey(key)} count={owned.length} adminSwitch={adminSwitch}>
      <Link href="/rmi/account" className="text-[0.8125rem] text-forest-900/55 hover:text-forest-900">
        ← Back to your account
      </Link>
      <header className="mt-3">
        <h1 className="display text-[clamp(1.75rem,3.6vw,2.5rem)]">{invitation.organisation}</h1>
        <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-forest-900/60">
          {invitation.relationship ? `You were asked as: ${invitation.relationship}. ` : ""}
          {response
            ? `You answered on ${formatDate(response.createdAt)}.`
            : "You have not answered yet."}
        </p>
      </header>

      {!response ? (
        <div className="mt-8 rounded-card border border-forest-900/10 bg-bone-50 p-7">
          <p className="text-[0.9375rem] text-forest-900/70">
            Nothing to show until you answer. The survey takes a few minutes.
          </p>
          <Link
            href={`/rmi/survey?t=${encodeURIComponent(invitation.token)}`}
            className="mt-5 inline-flex h-11 items-center rounded-full bg-forest-900 px-6 text-[0.9375rem] font-medium text-bone-50 hover:bg-forest-800"
          >
            Answer the survey
          </Link>
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-8">
          {SECTIONS.map((s) => {
            const inSection = rows.filter((q) => q.section === s.id);
            if (inSection.length === 0) return null;
            return (
              <section key={s.id} aria-labelledby={`sec-${s.id}`}>
                <h2 id={`sec-${s.id}`} className="eyebrow text-forest-900/45">
                  {s.title}
                </h2>
                <ul className="mt-3 flex flex-col divide-y divide-forest-900/10 overflow-hidden rounded-card border border-forest-900/10 bg-bone-50">
                  {inSection.map((q) => {
                    const a = answers[q.id];
                    const base = baseResponse(a);
                    const follow = followResponse(a);
                    return (
                      <li key={q.id} className="px-5 py-4 sm:px-6">
                        <p className="text-[0.9375rem] leading-snug">
                          <strong className="font-medium">{q.topic}.</strong> {q.question}
                        </p>
                        <p className="mt-2 text-[0.875rem] text-forest-900/70">
                          <span className="font-medium text-forest-900">
                            {base ? RESPONSE_LABEL[base] : "Not answered"}
                          </span>
                          {follow && (
                            <span className="text-forest-900/55">
                              , follow-up {RESPONSE_LABEL[follow].toLowerCase()}
                            </span>
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </AccountShell>
  );
}
