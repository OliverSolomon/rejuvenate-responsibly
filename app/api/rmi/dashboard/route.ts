import { NextResponse } from "next/server";
import { CLIENT_QUESTIONS } from "@/lib/rmi/questions";
import { getAssessment, normaliseCode, setWorkspace, updateAssessment } from "@/lib/rmi/store";
import { cleanWorkspace } from "@/lib/rmi/workspace";

export const runtime = "nodejs";

/** Long enough for a policy title and a section number, short enough to stay a reference. */
const MAX_REF = 240;

const CLIENT_IDS = new Set(CLIENT_QUESTIONS.map((q) => q.id));

/**
 * Saves what a respondent adds from their dashboard.
 *
 *   evidence   { [questionId]: "reference" }. Merged into the stored answers, so
 *              nothing the form saved is touched. An empty string removes one.
 *   workspace  The country, climate figures and CBK adherence, replaced as a whole.
 *
 * The id and the secret token together are what authorise it, the same as every
 * other respondent route.
 */
export async function PATCH(request: Request) {
  let body: { id?: string; token?: string; evidence?: unknown; workspace?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  if (!body.id || !body.token) {
    return NextResponse.json({ error: "Missing assessment ID or link." }, { status: 400 });
  }
  const id = normaliseCode(body.id);

  try {
    const found = await getAssessment(id, body.token);
    if (!found) {
      return NextResponse.json({ error: "That assessment link is not valid." }, { status: 404 });
    }

    if (body.evidence && typeof body.evidence === "object") {
      const answers = { ...found.answers };
      let changed = false;

      for (const [qid, value] of Object.entries(body.evidence as Record<string, unknown>)) {
        // Only a practice that was answered "yes" has anything to document.
        if (!CLIENT_IDS.has(qid) || answers[qid]?.base !== true) continue;
        const ref = typeof value === "string" ? value.trim().slice(0, MAX_REF) : "";
        const next = { ...answers[qid] };
        if (ref) next.evidenceRef = ref;
        else delete next.evidenceRef;
        answers[qid] = next;
        changed = true;
      }

      if (changed) await updateAssessment(id, body.token, { answers });
    }

    if (body.workspace !== undefined) {
      await setWorkspace(id, body.token, cleanWorkspace(body.workspace));
    }

    return NextResponse.json({ saved: true, at: new Date().toISOString() });
  } catch (err) {
    console.error("[rmi:dashboard] save failed", err);
    return NextResponse.json(
      { error: "That could not be saved just now. Your entries are still on this page, so try again in a moment." },
      { status: 503 },
    );
  }
}
