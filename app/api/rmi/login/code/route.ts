import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/auth/neon";
import {
  issueCode,
  logHandle,
  parseContact,
  showCode,
  tooManyAttempts,
  noteAttempt,
} from "@/lib/rmi/respondent-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ask for a sign in code for an email address or a mobile number.
 *
 * Body: { identifier }. Any valid contact gets a code, whether or not it has an
 * assessment yet: someone new signs in to an empty dashboard that offers them
 * the assessment. It also means this answers the same for every contact, so it
 * cannot be used to find out which ones are already in use.
 *
 * In test mode the code comes back in the response and is shown on screen. No
 * message is sent yet; `delivered` stays false until a channel is wired in.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "That request did not come from this site." }, { status: 403 });
  }

  let body: { identifier?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  const contact = parseContact(body.identifier);
  if (!contact) {
    return NextResponse.json(
      { error: "Enter a valid email address or mobile number." },
      { status: 422 },
    );
  }

  // Asking for codes is rationed too, or the box could be used to probe for
  // which contacts exist.
  const ask = `ask:${contact.key}`;
  if (tooManyAttempts(ask)) {
    return NextResponse.json(
      { error: "Too many requests for that contact. Try again in a few minutes." },
      { status: 429 },
    );
  }
  noteAttempt(ask);

  const { code, expiresAt } = issueCode(contact.key);
  console.info("[rmi:login] code issued", { contact: logHandle(contact.key), shown: showCode() });

  return NextResponse.json({
    ok: true,
    channel: contact.kind,
    sentTo: contact.display,
    delivered: false,
    expiresAt: new Date(expiresAt).toISOString(),
    ...(showCode() ? { code } : {}),
  });
}
