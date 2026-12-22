import { NextResponse } from "next/server";
import { isAffirmed, withBase, withFollow, type Response } from "@/lib/rmi/answers";
import { CLIENT_QUESTIONS } from "@/lib/rmi/questions";
import { context, entityOf } from "@/lib/rmi/readiness";
import { scoreAssessment } from "@/lib/rmi/scoring";
import { scoringFor } from "@/lib/rmi/settings";
import { getAssessment, normaliseCode, setWorkspace, updateAssessment } from "@/lib/rmi/store";
import { cleanWorkspace } from "@/lib/rmi/workspace";

export const runtime = "nodejs";

/** Long enough for a policy title and a section number, short enough to stay a reference. */
const MAX_REF = 240;

const CLIENT_IDS = new Set(CLIENT_QUESTIONS.map((q) => q.id));
const RESPONSES = new Set<string>(["yes", "partial", "no", "na"]);

/**
 * Saves what a respondent adds from their dashboard.
 *
 *   evidence   { [questionId]: "reference" }. Merged into the stored answers, so
 *              nothing the form saved is touched. An empty string removes one.
 *   answers    { [questionId]: { base?: "yes" | "partial" | "no" | "na", follow?: ... } }.
 *              Changes one answer without disturbing the rest, so the whole
 *              questionnaire can be refined from the dashboard.
 *   workspace  The country, climate figures and CBK adherence, replaced as a whole.
 *
 * The id and the secret token together are what authorise it, the same as every
 * other respondent route.
 */
export async function PATCH(request: Request) {
  let body: { id?: string; token?: string; evidence?: unknown; answers?: unknown; workspace?: unknown };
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

    const answers = { ...found.answers };
    let changed = false;

    if (body.answers && typeof body.answers === "object") {
      for (const [qid, value] of Object.entries(body.answers as Record<string, unknown>)) {
        if (!CLIENT_IDS.has(qid) || !value || typeof value !== "object") continue;
        const v = value as { base?: unknown; follow?: unknown };
        let next = answers[qid];
        if (typeof v.base === "string" && RESPONSES.has(v.base)) next = withBase(next, v.base as Response);
        if (typeof v.follow === "string" && RESPONSES.has(v.follow) && isAffirmed(next)) {
          next = withFollow(next, v.follow as Response);
        }
        if (next) {
          answers[qid] = next;
          changed = true;
        }
      }
    }

    if (body.evidence && typeof body.evidence === "object") {

      for (const [qid, value] of Object.entries(body.evidence as Record<string, unknown>)) {
        // Only a practice that was answered yes or partial has anything to document.
        if (!CLIENT_IDS.has(qid) || !isAffirmed(answers[qid])) continue;
        const ref = typeof value === "string" ? value.trim().slice(0, MAX_REF) : "";
        const next = { ...answers[qid] };
        if (ref) next.evidenceRef = ref;
        else delete next.evidenceRef;
        answers[qid] = next;
        changed = true;
      }
    }

    if (changed) await updateAssessment(id, body.token, { answers });

    if (body.workspace !== undefined) {
      await setWorkspace(id, body.token, cleanWorkspace(body.workspace));
    }

    // The stored score is what the admin lists and the report read, so it has to
    // follow any change to the answers or to what is in scope.
    if (found.status === "submitted" && (changed || body.workspace !== undefined)) {
      const fresh = await getAssessment(id, body.token);
      if (fresh) {
        const scored = scoreAssessment(
          fresh.answers,
          "client",
          context(entityOf(fresh.workspace), await scoringFor(fresh.companyId)),
        );
        await updateAssessment(id, body.token, {
          score: {
            overall: scored.overall,
            coverage: scored.coverage,
            depth: scored.depth,
            tier: scored.tier.name,
            sections: scored.sections.map((s) => ({ id: s.id, score: s.score })),
          },
        });
      }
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
