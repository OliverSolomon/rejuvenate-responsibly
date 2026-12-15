import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { query } from "@/lib/rmi/pg";
import { hashPassword, verifyPassword } from "./hash";
import {
  LOCK_MINUTES,
  MAX_FAILED_SIGN_INS,
  SESSION_COOKIE,
  SESSION_DAYS,
  TOKEN_HOURS,
} from "./constants";

/**
 * Dashboard sign-in for the Neon backend.
 *
 * Supabase Auth does this on Supabase. On plain Postgres the application owns
 * it, kept deliberately small: a password hashed with scrypt, a random session
 * token in an httpOnly cookie of which only the SHA-256 is stored, and
 * single-use links for invitations and resets.
 *
 * Being signed in is still not the same as being let in. An account here *is* a
 * row of rmi_admins, so there is no signed-in person who is not on the team.
 */

/* -------------------------------------------------------------------------- */
/* tokens                                                                     */
/* -------------------------------------------------------------------------- */

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/* -------------------------------------------------------------------------- */
/* sessions                                                                   */
/* -------------------------------------------------------------------------- */

export type NeonAccount = {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  companyId: string;
  /** When this sign-in began. */
  signedInAt: string | null;
  prefs: unknown;
};

type AccountRow = {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  company_id: string | null;
  last_sign_in_at: string | null;
  prefs: unknown;
};

/** Create a session and return the cookie value and when it lapses. */
export async function startSession(
  adminId: string,
  userAgent: string | null,
): Promise<{ value: string; expires: Date }> {
  const value = newToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await query(
    `insert into rmi_sessions (token_hash, admin_id, expires_at, user_agent) values ($1, $2, $3, $4)`,
    [sha256(value), adminId, expires.toISOString(), userAgent?.slice(0, 300) ?? null],
  );
  // Tidy as we go: an expired session can never be used again.
  void query("delete from rmi_sessions where expires_at < now()").catch(() => {});
  return { value, expires };
}

export function sessionCookie(value: string, expires: Date, secure: boolean) {
  return {
    name: SESSION_COOKIE,
    value,
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure,
      path: "/",
      expires,
    },
  };
}

/** The signed-in team member for this request, or null. Never throws. */
export const currentAccount = cache(async (): Promise<NeonAccount | null> => {
  try {
    const store = await cookies();
    const value = store.get(SESSION_COOKIE)?.value;
    if (!value) return null;

    const { rows } = await query<AccountRow>(
      `select a.id, a.email, a.full_name, a.role, a.company_id, a.last_sign_in_at, a.prefs
         from rmi_sessions s
         join rmi_admins a on a.id = s.admin_id
        where s.token_hash = $1 and s.expires_at > now()`,
      [sha256(value)],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      companyId: row.company_id || "default",
      signedInAt: row.last_sign_in_at,
      prefs: row.prefs,
    };
  } catch {
    return null;
  }
});

export async function endSession(): Promise<void> {
  const store = await cookies();
  const value = store.get(SESSION_COOKIE)?.value;
  if (value) await query("delete from rmi_sessions where token_hash = $1", [sha256(value)]);
}

/* -------------------------------------------------------------------------- */
/* signing in                                                                 */
/* -------------------------------------------------------------------------- */

export type SignInResult =
  | { ok: true; adminId: string }
  | { ok: false; reason: "invalid" | "locked" };

/**
 * Check an email and password. Wrong details and unknown accounts look the same
 * from outside, and repeated failures lock the account for a while so a password
 * cannot be guessed at speed.
 */
export async function checkSignIn(email: string, password: string): Promise<SignInResult> {
  const { rows } = await query<{
    id: string;
    password_hash: string | null;
    failed_sign_ins: number;
    locked_until: string | null;
  }>(
    `select id, password_hash, failed_sign_ins, locked_until
       from rmi_admins where lower(email) = lower($1)`,
    [email.trim()],
  );
  const account = rows[0];

  const ok = await verifyPassword(password, account?.password_hash ?? null);
  if (!account) return { ok: false, reason: "invalid" };

  if (account.locked_until && Date.parse(account.locked_until) > Date.now()) {
    return { ok: false, reason: "locked" };
  }

  if (!ok) {
    const failures = account.failed_sign_ins + 1;
    const lock = failures >= MAX_FAILED_SIGN_INS;
    await query(
      `update rmi_admins set failed_sign_ins = $2, locked_until = $3 where id = $1`,
      [
        account.id,
        lock ? 0 : failures,
        lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
      ],
    );
    return { ok: false, reason: lock ? "locked" : "invalid" };
  }

  await query(
    `update rmi_admins
        set failed_sign_ins = 0, locked_until = null, last_sign_in_at = now(),
            email_confirmed_at = coalesce(email_confirmed_at, now())
      where id = $1`,
    [account.id],
  );
  return { ok: true, adminId: account.id };
}

export async function setPassword(adminId: string, password: string): Promise<void> {
  await query(
    `update rmi_admins
        set password_hash = $2, email_confirmed_at = coalesce(email_confirmed_at, now()),
            failed_sign_ins = 0, locked_until = null
      where id = $1`,
    [adminId, await hashPassword(password)],
  );
}

/* -------------------------------------------------------------------------- */
/* invitation and reset links                                                 */
/* -------------------------------------------------------------------------- */

export type TokenKind = "invite" | "recovery";

/** Make a single-use link token. Only its hash is stored. */
export async function makeToken(adminId: string, kind: TokenKind): Promise<string> {
  const value = newToken();
  // Older unused links for the same person stop working once a newer one is made.
  await query("delete from rmi_auth_tokens where admin_id = $1 and used_at is null", [adminId]);
  await query(
    `insert into rmi_auth_tokens (token_hash, admin_id, kind, expires_at) values ($1, $2, $3, $4)`,
    [sha256(value), adminId, kind, new Date(Date.now() + TOKEN_HOURS * 3_600_000).toISOString()],
  );
  return value;
}

/** Spend a link token. Returns the account it belongs to, or null if it is used, expired or unknown. */
export async function consumeToken(value: string, kind: TokenKind | "any"): Promise<string | null> {
  const { rows } = await query<{ admin_id: string }>(
    `update rmi_auth_tokens
        set used_at = now()
      where token_hash = $1 and used_at is null and expires_at > now()
        and ($2 = 'any' or kind = $2)
      returning admin_id`,
    [sha256(value), kind],
  );
  const adminId = rows[0]?.admin_id ?? null;
  if (adminId) {
    await query(
      "update rmi_admins set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1",
      [adminId],
    );
  }
  return adminId;
}

/* -------------------------------------------------------------------------- */
/* request checks                                                             */
/* -------------------------------------------------------------------------- */

/**
 * A browser sending an Origin that is not this site did not come from this
 * site's own pages. Requests with no Origin (curl, server to server) are not
 * browsers being tricked, and are let through.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  return proto ? proto.split(",")[0].trim() === "https" : new URL(request.url).protocol === "https:";
}
