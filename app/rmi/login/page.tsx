import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RespondentLoginForm } from "@/components/rmi/respondent-login-form";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Container, Section } from "@/components/ui/section";
import { currentRespondent } from "@/lib/rmi/respondent-auth";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Log in",
  description: "Log in to follow your Rate My Impact assessment and your stakeholders.",
  path: "/rmi/login",
  private: true,
});

export const dynamic = "force-dynamic";

export default async function RespondentLoginPage({ searchParams }: PageProps<"/rmi/login">) {
  if (await currentRespondent()) redirect("/rmi/account");

  const params = await searchParams;
  const email = typeof params?.email === "string" ? params.email.slice(0, 120) : "";
  const afterSharing = params?.from === "share";

  return (
    <Section tone="bone" className="pt-32 pb-28 sm:pt-40">
      <Container size="default">
        <div className="mx-auto max-w-md">
          <Eyebrow>Rate My Impact</Eyebrow>
          <h1 className="display mt-6 text-[clamp(2rem,4.6vw,2.75rem)]">
            {afterSharing ? "Log in to follow your stakeholders" : "Log in"}
          </h1>
          <p className="mt-4 text-[1.0625rem] leading-relaxed text-forest-900/65">
            {afterSharing
              ? "Your invitations are out. Log in to see who has answered, and to see your ratings and responses as they come in."
              : "See who has answered your stakeholder survey, and your ratings and responses. We use a code instead of a password."}
          </p>
          <RespondentLoginForm initial={email} />
          <p className="mt-10 text-[0.8125rem] text-forest-900/45">
            Prefer to go straight in?{" "}
            <Link href="/rmi/assessment" className="underline underline-offset-4">
              Start the assessment
            </Link>
            . Part of the Rejuvenate Responsibly team?{" "}
            <Link href="/signin" className="underline underline-offset-4">
              Team sign in
            </Link>
            .
          </p>
        </div>
      </Container>
    </Section>
  );
}
