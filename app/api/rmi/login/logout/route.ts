import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/auth/neon";
import { RESPONDENT_COOKIE, SIGNED_IN_FLAG } from "@/lib/rmi/respondent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(RESPONDENT_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(SIGNED_IN_FLAG, "", { path: "/", maxAge: 0 });
  return res;
}
