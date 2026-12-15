import { NextResponse } from "next/server";
import {
  getAssessment,
  listStakeholderResponses,
  normaliseCode,
  setReport,
} from "@/lib/rmi/store";
import { generateReport } from "@/lib/rmi/report";
import { reportConfigured } from "@/lib/rmi/settings";
import { reportReadyEmail, send } from "@/lib/rmi/mailer";
import { dashboardUrl, siteUrl } from "@/lib/rmi/urls";
import { composeReport } from "@/lib/rmi/compose";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const token = url.searchParams.get("t");
  if (!id || !token) {
    return NextResponse.json({ error: "Missing assessment ID or link." }, { status: 400 });
  }

  const assessment = await getAssessment(normaliseCode(id), token);
  if (!assessment) {
    return NextResponse.json({ error: "That assessment link is not valid." }, { status: 404 });
  }
  if (!assessment.report) {
    return NextResponse.json({ error: "No report has been generated yet." }, { status: 404 });
  }

  // The whole document, letterhead and all, built the same way as the preview
  // an admin approved and the PDF that was attached to their email.
  const composed = await composeReport(assessment);

  return NextResponse.json({
    ...assessment.report,
    documentHtml: composed?.html ?? null,
    expired: composed?.expired ?? false,
    expiresAt: composed?.expiresAt ?? null,
    /** Whether there is an issued PDF to download, as opposed to printing the page. */
    hasPdf: Boolean(assessment.report.pdfPath),
  });
}

export async function POST(request: Request) {
  let body: { id?: string; token?: string; force?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }
  if (!body.id || !body.token) {
    return NextResponse.json({ error: "Missing assessment ID or link." }, { status: 400 });
  }

  const assessment = await getAssessment(normaliseCode(body.id), body.token);
  if (!assessment) {
    return NextResponse.json({ error: "That assessment link is not valid." }, { status: 404 });
  }
  if (assessment.status !== "submitted") {
    return NextResponse.json(
      { error: "Finish and submit the assessment before generating a report." },
      { status: 409 },
    );
  }
  if (assessment.report && !body.force) {
    return NextResponse.json(assessment.report);
  }
  if (!(await reportConfigured(assessment.companyId))) {
    return NextResponse.json(
      {
        error:
          "Report generation is not switched on yet. The firm running this assessment has been asked to set it up.",
      },
      { status: 503 },
    );
  }

  try {
    const stakeholders = await listStakeholderResponses(assessment.id);
    const generated = await generateReport(assessment, stakeholders);
    const report = { ...generated, generatedAt: new Date().toISOString() };
    await setReport(assessment.id, report);

    // Put the link in their inbox too, so the report is not trapped behind
    // whichever tab happened to be open when they pressed the button.
    await send({
      kind: "report",
      to: assessment.profile.email,
      ...reportReadyEmail({
        organisation: assessment.profile.organisation,
        code: assessment.id,
        link: `${siteUrl()}/rmi/report?id=${assessment.id}&t=${assessment.token}`,
        dashboardLink: dashboardUrl(assessment.id, assessment.token),
        respondents: stakeholders.length,
      }),
    }).catch(() => undefined);

    return NextResponse.json(report, { status: 201 });
  } catch (err) {
    console.error("[rmi:report] generation failed", err);
    return NextResponse.json(
      { error: "The report could not be generated. Try again in a moment." },
      { status: 502 },
    );
  }
}
