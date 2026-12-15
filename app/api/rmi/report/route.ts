import { NextResponse } from "next/server";
import {
  getAssessment,
  listStakeholderResponses,
  normaliseCode,
  setReport,
} from "@/lib/rmi/store";
import { generateReport } from "@/lib/rmi/report";
import { reportConfigured } from "@/lib/rmi/settings";
import { composeReport } from "@/lib/rmi/compose";
import { paymentHold } from "@/lib/rmi/payment-gate";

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

  // Nothing leaves until an admin has read it and released it. Until then the
  // client only learns that it is with the team.
  if (!assessment.report.sentAt) {
    return NextResponse.json(
      {
        pending: true,
        generatedAt: assessment.report.generatedAt,
        message: "Your report is with our team for review. We release it once it has been checked.",
      },
      { status: 202 },
    );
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
    return NextResponse.json({
      pending: !assessment.report.sentAt,
      generatedAt: assessment.report.generatedAt,
    });
  }
  if (assessment.report?.sentAt) {
    return NextResponse.json(
      { error: "This report has already been released. Get in touch if it needs to change." },
      { status: 409 },
    );
  }
  const hold = await paymentHold(assessment);
  if (hold) {
    return NextResponse.json({ error: hold, paymentRequired: true }, { status: 402 });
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

    // No email here: the report is a draft until an admin authorises its
    // release, and that is what tells the client it is ready.
    return NextResponse.json({ pending: true, generatedAt: report.generatedAt }, { status: 201 });
  } catch (err) {
    console.error("[rmi:report] generation failed", err);
    return NextResponse.json(
      { error: "The report could not be generated. Try again in a moment." },
      { status: 502 },
    );
  }
}
