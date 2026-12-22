import { NextResponse } from "next/server";
import { memberBlocked } from "@/lib/rmi/scope";
import { cleanScoringInput } from "@/lib/rmi/scoring-settings";
import { saveScoring } from "@/lib/rmi/settings";
import { getDashboardUser } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Saves how the company's assessments are scored: the partial credit factor,
 * the weight of the main question against the follow-up, the readiness band
 * floors and the country multipliers.
 *
 * Scores are worked out when they are read, from the answers and these
 * settings, so a change takes effect everywhere at once. The stored score on
 * each submission is refreshed the next time its owner changes an answer.
 */
export async function PUT(request: Request) {
  const readOnly = await memberBlocked();
  if (readOnly) return readOnly;
  const user = await getDashboardUser();
  if (!user) return NextResponse.json({ error: "You are not signed in as an admin." }, { status: 403 });

  let body: { settings?: unknown; reset?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  try {
    const saved = await saveScoring(body.reset ? null : cleanScoringInput(body.settings), user.email ?? "admin");
    return NextResponse.json({ settings: saved });
  } catch (error) {
    console.error("[rmi:scoring] save failed", error);
    return NextResponse.json({ error: "That could not be saved just now." }, { status: 503 });
  }
}
