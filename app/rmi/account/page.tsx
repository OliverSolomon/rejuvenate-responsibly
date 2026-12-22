import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "@/components/rmi/account-shell";
import { ButtonLink } from "@/components/ui/button";
import { formatDate } from "@/components/dashboard/status";
import { adminSwitchFor } from "@/lib/rmi/admin-link";
import { invitationsFor } from "@/lib/rmi/invitations";
import { assessmentsFor, currentRespondent, maskContactKey } from "@/lib/rmi/respondent-auth";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Your assessments",
  description: "The assessments you have started with Rate My Impact.",
  path: "/rmi/account",
  private: true,
});

export const dynamic = "force-dynamic";

const href = (id: string, token: string) =>
  `/rmi/dashboard?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;

/**
 * Where a signed in respondent lands. One assessment goes straight to its
 * dashboard; several are listed so they can pick.
 */
export default async function AccountPage() {
  const key = await currentRespondent();
  if (!key) redirect("/rmi/login");

  const owned = await assessmentsFor(key);
  const [adminSwitch, invitations] = await Promise.all([
    adminSwitchFor(key),
    invitationsFor(key).catch(() => []),
  ]);
  // Someone who is also on the team, or has been asked to rate another
  // organisation, lands here even with one assessment, so the choice between
  // the hats they wear is never skipped.
  if (owned.length === 1 && !adminSwitch && invitations.length === 0) {
    redirect(href(owned[0].id, owned[0].token));
  }
  const waiting = invitations.filter((i) => !i.respondedAt).length;

  return (
    <AccountShell contact={maskContactKey(key)} count={owned.length} adminSwitch={adminSwitch}>
      <header>
        <h1 className="display text-[clamp(1.75rem,3.6vw,2.5rem)]">
          {owned.length === 0 ? "Welcome" : "Your assessments"}
        </h1>
        <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-forest-900/60">
          {owned.length === 0
            ? "You are signed in. Nothing has been started with this contact yet."
            : "Pick one to open its dashboard, or start another."}
        </p>
      </header>

      {owned.length === 0 ? (
        <div className="mt-8 rounded-card border border-forest-900/10 bg-bone-50 p-7 sm:p-9">
          <p className="eyebrow text-forest-900/45">Rate My Impact</p>
          <h2 className="display mt-2 text-[clamp(1.4rem,2.6vw,1.9rem)]">
            Start your sustainability assessment
          </h2>
          <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
            53 yes or no questions across governance, economic, environmental and social practice.
            Your answers save as you go, you see your score as soon as you submit, and you can
            invite the people who deal with you to rate you as well. Your report is a later,
            optional step.
          </p>
          <div className="mt-7">
            <ButtonLink href="/rmi/assessment" size="lg">
              Start assessment
            </ButtonLink>
          </div>
          <p className="mt-4 text-[0.8125rem] text-forest-900/45">
            What you start is linked to the contact you signed in with, so it appears here next
            time.
          </p>
        </div>
      ) : (
        <>
          <ul className="mt-8 flex flex-col divide-y divide-forest-900/10 overflow-hidden rounded-card border border-forest-900/10 bg-bone-50">
            {owned.map((a) => (
              <li key={a.id}>
                <Link
                  href={href(a.id, a.token)}
                  className="flex items-center justify-between gap-4 px-6 py-5 transition-colors hover:bg-forest-900/[0.03]"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.profile.organisation}</span>
                    <span className="mt-1 block text-[0.8125rem] text-forest-900/50">
                      {a.id} · {a.status === "submitted" ? "submitted" : "in progress"}
                    </span>
                  </span>
                  <span aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <ButtonLink href="/rmi/assessment" variant="ghost" size="lg" arrow={false}>
              Start another assessment
            </ButtonLink>
          </div>
        </>
      )}

      {invitations.length > 0 && (
        <section aria-labelledby="invitations-h" className="mt-12">
          <h2 id="invitations-h" className="display text-[1.375rem]">
            Organisations that asked for your view
          </h2>
          <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-forest-900/60">
            You were invited to rate these as a stakeholder.
            {waiting > 0
              ? ` ${waiting} ${waiting === 1 ? "is" : "are"} waiting for you.`
              : " You have answered all of them."}
          </p>
          <ul className="mt-5 flex flex-col divide-y divide-forest-900/10 overflow-hidden rounded-card border border-forest-900/10 bg-bone-50">
            {invitations.map((i) => (
              <li key={i.token}>
                <Link
                  href={
                    i.respondedAt
                      ? `/rmi/account/responses/${encodeURIComponent(i.token)}`
                      : `/rmi/survey?t=${encodeURIComponent(i.token)}`
                  }
                  className="flex items-center justify-between gap-4 px-6 py-5 transition-colors hover:bg-forest-900/[0.03]"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{i.organisation}</span>
                    <span className="mt-1 block text-[0.8125rem] text-forest-900/50">
                      {i.relationship ? `${i.relationship} · ` : ""}
                      {i.respondedAt
                        ? `answered ${formatDate(i.respondedAt)}`
                        : `invited ${formatDate(i.invitedAt)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-[0.8125rem] font-medium text-forest-900/70">
                    {i.respondedAt ? "View my responses" : "Answer now"} <span aria-hidden>→</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AccountShell>
  );
}
