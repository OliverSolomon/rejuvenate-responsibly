import { NextResponse } from "next/server";
import { authMode } from "@/lib/auth/mode";
import { sameOrigin, setPassword } from "@/lib/auth/neon";
import { TeamError, checkPassword } from "@/lib/rmi/team";
import { getDashboardUser } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Change your own password. Needs a signed-in session, and only ever changes your own. */
export async function POST(request: Request) {
  if (authMode() !== "neon") return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }

  const user = await getDashboardUser();
  if (!user) return NextResponse.json({ error: "You are not signed in." }, { status: 401 });

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body was not JSON." }, { status: 400 });
  }

  try {
    await setPassword(user.id, checkPassword(body.password));
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof TeamError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[auth] password change failed", error);
    return NextResponse.json({ error: "The password could not be saved." }, { status: 500 });
  }
}
