import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authMode } from "@/lib/auth/mode";
import { checkSignIn, isSecureRequest, sameOrigin, sessionCookie, startSession } from "@/lib/auth/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Sign in to the dashboard when the data lives on Neon. See lib/auth/neon.ts. */
export async function POST(request: Request) {
  if (authMode() !== "neon") return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The request body was not JSON." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password || password.length > 200) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    const result = await checkSignIn(email, password);
    if (!result.ok) {
      return result.reason === "locked"
        ? NextResponse.json(
            { error: "Too many wrong attempts. Wait a few minutes and try again." },
            { status: 429 },
          )
        : NextResponse.json({ error: "Those details were not accepted." }, { status: 401 });
    }

    const session = await startSession(result.adminId, request.headers.get("user-agent"));
    const cookie = sessionCookie(session.value, session.expires, isSecureRequest(request));
    (await cookies()).set(cookie.name, cookie.value, cookie.options);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[auth] sign-in failed", error);
    return NextResponse.json(
      { error: "Sign in is not available right now. Try again in a minute." },
      { status: 503 },
    );
  }
}
