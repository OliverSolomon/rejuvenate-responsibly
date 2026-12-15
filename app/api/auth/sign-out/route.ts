import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authMode } from "@/lib/auth/mode";
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { endSession, sameOrigin } from "@/lib/auth/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (authMode() !== "neon") return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }
  try {
    await endSession();
  } catch (error) {
    console.error("[auth] sign-out could not remove the session", error);
  }
  (await cookies()).delete(SESSION_COOKIE);
  return NextResponse.json({ ok: true });
}
