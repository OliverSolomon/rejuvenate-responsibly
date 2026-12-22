import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { AssessmentFlow } from "@/components/rmi/assessment-flow";
import { Container } from "@/components/ui/section";
import { entityOf } from "@/lib/rmi/readiness";
import { findShare } from "@/lib/rmi/store";

export const metadata: Metadata = pageMeta({
  title: "Stakeholder survey",
  description:
    "A short survey about an organisation you work with.",
  path: "/rmi/survey",
  private: true,
});

export default async function SurveyPage({ searchParams }: PageProps<"/rmi/survey">) {
  const params = await searchParams;
  const raw = params?.t;
  const token = typeof raw === "string" ? raw : undefined;

  // What applies to the organisation being asked about decides which questions are shown.
  const found = token ? await findShare(token).catch(() => null) : null;
  const entity = found ? entityOf(found.assessment.workspace) : undefined;

  return (
    <div className="bg-bone-100 pt-28 pb-28 sm:pt-32">
      <Container size="default">
        <AssessmentFlow audience="stakeholder" reference={token} entity={entity} />
      </Container>
    </div>
  );
}
