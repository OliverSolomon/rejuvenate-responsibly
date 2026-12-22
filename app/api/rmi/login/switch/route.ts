import { NextResponse } from "next/server";
import { currentAccount, isSecureRequest, sameOrigin } from "@/lib/auth/neon";
import { clientKeyFor } from "@/lib/rmi/admin-link";
import { assessmentsFor, flagCookie, logHandle, sessionCookie, signSession } from "@/lib/rmi/respondent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * From the admin side to the same person's client dashboard.
 *
 * Needs a live admin session, which took a password, so the email on it is
 * theirs and a client session for that email is safe to hand over. Nothing else
 * can start one this way.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }

  const account = await currentAccount();
  if (!account) {
    return NextResponse.json({ error: "Sign in to the admin side first." }, { status: 401 });
  }

  const key = clientKeyFor(account.email);
  const owned = await assessmentsFor(key).catch(() => []);

  const session = signSession(key);
  const secure = isSecureRequest(request);
  const cookie = sessionCookie(session.value, session.expires, secure);
  const flag = flagCookie(session.expires, secure);
  console.info("[rmi:login] admin switched to client side", { contact: logHandle(key) });

  const res = NextResponse.json({ ok: true, next: "/rmi/account", assessments: owned.length });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  res.cookies.set(flag.name, flag.value, flag.options);
  return res;
}
