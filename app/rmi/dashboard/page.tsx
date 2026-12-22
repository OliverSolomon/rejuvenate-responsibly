import Link from "next/link";
import { adminSwitchFor } from "@/lib/rmi/admin-link";
import { currentRespondent, maskContactKey } from "@/lib/rmi/respondent-auth";
import { Logo } from "@/components/ui/logo";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { RespondentDashboard } from "@/components/rmi/dashboard/respondent-dashboard";
import { ButtonLink } from "@/components/ui/button";
import { buildRespondentView } from "@/lib/rmi/respondent-dashboard";
import { scoringFor } from "@/lib/rmi/settings";
import { getAssessment, listStakeholderResponses, normaliseCode } from "@/lib/rmi/store";

export const metadata: Metadata = pageMeta({
  title: "Your dashboard",
  description: "Your Rate My Impact scores, gaps, audit trail and stakeholder view in one place.",
  path: "/rmi/dashboard",
  private: true,
});

type Outcome =
  | { kind: "ok"; view: ReturnType<typeof buildRespondentView> }
  | { kind: "missing-link" }
  | { kind: "not-found" }
  | { kind: "unavailable" };

async function load(id: string | undefined, token: string | undefined): Promise<Outcome> {
  if (!id || !token) return { kind: "missing-link" };
  try {
    const assessment = await getAssessment(normaliseCode(id), token);
    if (!assessment) return { kind: "not-found" };
    const responses = await listStakeholderResponses(assessment.id);
    const scoring = await scoringFor(assessment.companyId);
    return { kind: "ok", view: buildRespondentView(assessment, responses, scoring) };
  } catch (err) {
    console.error("[rmi:dashboard] could not load", err);
    return { kind: "unavailable" };
  }
}

const PROBLEM: Record<Exclude<Outcome["kind"], "ok">, { title: string; body: string }> = {
  "missing-link": {
    title: "This link is missing its reference",
    body: "Open the link from the email we sent when you started your assessment, or enter your reference and we will send it again.",
  },
  "not-found": {
    title: "We could not open that dashboard",
    body: "The reference and link do not match an assessment. Check the link in your email, or enter your reference and we will send a fresh copy.",
  },
  unavailable: {
    title: "The dashboard is not available right now",
    body: "Your answers are safe. Please try again in a minute, and get in touch if it keeps happening.",
  },
};

export default async function DashboardPage({ searchParams }: PageProps<"/rmi/dashboard">) {
  const params = await searchParams;
  const pick = (k: string) => {
    const v = params?.[k];
    return typeof v === "string" ? v : undefined;
  };

  const outcome = await load(pick("id"), pick("t"));
  const respondent = await currentRespondent();
  const adminSwitch = await adminSwitchFor(respondent);

  if (outcome.kind === "ok") {
    return (
      <RespondentDashboard
        view={outcome.view}
        signedIn={respondent !== null}
        accountLabel={respondent ? maskContactKey(respondent) : null}
        adminSwitch={adminSwitch}
        initialTab={pick("tab")}
        openReport={pick("report") === "1"}
      />
    );
  }

  // The website header is left out of this route, so a problem page carries its own.
  return (
    <div className="min-h-screen bg-bone-100">
      <div className="border-b border-forest-900/8 px-5 py-3 sm:px-8">
        <Link href="/" aria-label="Rejuvenate Responsibly, home" className="inline-block">
          <Logo />
        </Link>
      </div>
      <div className="mx-auto max-w-xl px-5 py-20">
        <h1 className="display text-3xl">{PROBLEM[outcome.kind].title}</h1>
        <p className="mt-4 text-[1.0625rem] leading-relaxed text-forest-900/65">
          {PROBLEM[outcome.kind].body}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/rmi/resume" size="lg">
            Enter my reference
          </ButtonLink>
          <ButtonLink href="/rmi/login" variant="ghost" size="lg" arrow={false}>
            Log in
          </ButtonLink>
          {outcome.kind === "unavailable" && (
            <ButtonLink href="/contact" variant="ghost" size="lg" arrow={false}>
              Contact us
            </ButtonLink>
          )}
        </div>
      </div>
    </div>
  );
}
