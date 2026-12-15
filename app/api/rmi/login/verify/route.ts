import { NextResponse } from "next/server";
import { isSecureRequest, sameOrigin } from "@/lib/auth/neon";
import {
  checkCode,
  clearAttempts,
  logHandle,
  flagCookie,
  noteAttempt,
  parseContact,
  sessionCookie,
  signSession,
  tooManyAttempts,
} from "@/lib/rmi/respondent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Body: { identifier, code }. On success sets the respondent session cookie. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }

  let body: { identifier?: unknown; code?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  const contact = parseContact(body.identifier);
  const code = typeof body.code === "string" ? body.code : "";
  if (!contact || code.replace(/\D/g, "").length !== 6) {
    return NextResponse.json({ error: "Enter the six digit code." }, { status: 422 });
  }

  const guard = `verify:${contact.key}`;
  if (tooManyAttempts(guard)) {
    return NextResponse.json(
      { error: "Too many wrong codes. Wait a few minutes and ask for a new one." },
      { status: 429 },
    );
  }

  if (!checkCode(contact.key, code)) {
    noteAttempt(guard);
    return NextResponse.json({ error: "That code is not right, or it has expired." }, { status: 401 });
  }

  clearAttempts(guard);
  const session = signSession(contact.key);
  const cookie = sessionCookie(session.value, session.expires, isSecureRequest(request));
  console.info("[rmi:login] signed in", { contact: logHandle(contact.key) });

  const res = NextResponse.json({ ok: true, next: "/rmi/account" });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  const flag = flagCookie(session.expires, isSecureRequest(request));
  res.cookies.set(flag.name, flag.value, flag.options);
  return res;
}
