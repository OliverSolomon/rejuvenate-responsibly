import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AssessmentFlow } from "@/components/rmi/assessment-flow";
import { Container } from "@/components/ui/section";
import { AccountShell } from "@/components/rmi/account-shell";
import {
  assessmentsFor,
  currentRespondent,
  maskContactKey,
  profileFor,
} from "@/lib/rmi/respondent-auth";

export const metadata: Metadata = pageMeta({
  title: "Sustainability self-assessment",
  description:
    "The 53 question Rate My Impact self-assessment across governance, economic, environmental and social practice.",
  path: "/rmi/assessment",
  private: true,
});

export default async function AssessmentPage({ searchParams }: PageProps<"/rmi/assessment">) {
  const params = await searchParams;
  const pick = (k: string) => {
    const v = params?.[k];
    return typeof v === "string" ? v : undefined;
  };

  const id = pick("id");
  const token = pick("t");

  // Someone signed in who is starting a new assessment brings their contact
  // with them, so what they start is linked to the account they are in.
  const respondent = await currentRespondent();
  // Signed in, About you starts from their profile and the contact they used to
  // sign in stays fixed, since that is what keeps the assessment on their account.
  const profile = respondent ? await profileFor(respondent) : null;
  const flow = (
    <AssessmentFlow
      audience="client"
      resumeWith={id && token ? { id, token } : undefined}
      prefill={profile && !(id && token) ? profile.prefill : undefined}
      lockContact={profile?.lock}
    />
  );

  // Signed in, this is part of the app: the same sidebar and top bar as the
  // dashboard they came from, and no website header or footer on top.
  if (respondent) {
    const owned = await assessmentsFor(respondent);
    return (
      <>
        <style>{"[data-site-chrome]{display:none}"}</style>
        <AccountShell contact={maskContactKey(respondent)} count={owned.length} mode="assessment">
          {/* The form's own gutters are a little wider than the shell's; clip, not scroll. */}
          <div className="overflow-x-clip">{flow}</div>
        </AccountShell>
      </>
    );
  }

  return (
    <div className="bg-bone-100 pt-28 pb-28 sm:pt-32">
      <Container size="default">{flow}</Container>
    </div>
  );
}
