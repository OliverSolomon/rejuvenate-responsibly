import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { listAssessments } from "./store";
import type { Assessment } from "./store-types";

/**
 * Sign-in for the person who ran an assessment, so they can come back to their
 * dashboard without hunting for an emailed link.
 *
 * They give the email address or mobile number they used, receive a six digit
 * code, and enter it. There is no password and no account row: the identity is
 * the contact itself, and what it unlocks is whatever assessments carry that
 * email or number.
 *
 * Codes are derived, not stored: HMAC(secret, contact, ten minute window). That
 * keeps this working on every storage backend without a table, at the price of
 * a code being reusable inside its window. The session is a signed cookie that
 * carries the contact and an expiry.
 *
 * TEST MODE: until a delivery channel (email or SMS) is wired in, the code is
 * returned to the browser and shown on screen. That means anyone who knows an
 * address can sign in as its owner. Set RMI_LOGIN_SHOW_CODE=false to stop
 * showing it. See `showCode`.
 */

export const RESPONDENT_COOKIE = "rmi_respondent";
/**
 * A second cookie that carries no secret and no identity, only "someone is
 * signed in here". The public header reads it to say Dashboard instead of Log
 * in. It can be forged, which gets a visitor a different link in the header and
 * nothing else: the session cookie above is what every protected page checks.
 */
export const SIGNED_IN_FLAG = "rmi_signed_in";
export const SESSION_DAYS = 14;
const WINDOW_MS = 10 * 60_000;
const MAX_ATTEMPTS = 8;

/* -------------------------------------------------------------------------- */
/* contacts                                                                   */
/* -------------------------------------------------------------------------- */

export type Contact =
  | { kind: "email"; key: string; display: string }
  | { kind: "phone"; key: string; display: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Phone numbers are compared as digits only, with a leading 0 read as Kenya's
 * 254, so "0712 345 678", "+254712345678" and "254712345678" are one number.
 */
export function phoneDigits(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 10) d = `254${d.slice(1)}`;
  return d;
}

/** Reads what was typed into the one box: an email address or a phone number. */
export function parseContact(input: unknown): Contact | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text || text.length > 120) return null;

  if (text.includes("@")) {
    if (!EMAIL.test(text)) return null;
    const email = text.toLowerCase();
    return { kind: "email", key: `e:${email}`, display: maskEmail(email) };
  }

  const digits = phoneDigits(text);
  if (digits.length < 9 || digits.length > 15) return null;
  return { kind: "phone", key: `p:${digits}`, display: maskPhone(digits) };
}

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}${"*".repeat(Math.max(1, Math.min(name.length - 1, 5)))}@${domain}`;
}

function maskPhone(digits: string): string {
  return `+${digits.slice(0, 3)} ${"*".repeat(Math.max(3, digits.length - 6))} ${digits.slice(-3)}`;
}

/* -------------------------------------------------------------------------- */
/* secret                                                                     */
/* -------------------------------------------------------------------------- */

function secret(): string {
  const configured =
    process.env.RMI_LOGIN_SECRET?.trim() ||
    process.env.RMI_SETTINGS_KEY?.trim() ||
    process.env.NEON_DATABASE_URL?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Respondent sign in needs RMI_LOGIN_SECRET (or RMI_SETTINGS_KEY) to be set.");
  }
  return "rmi-dev-only-login-secret";
}

const hmac = (label: string, value: string) =>
  createHmac("sha256", secret()).update(`${label}|${value}`).digest();

const safeEqual = (a: Buffer | string, b: Buffer | string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/* -------------------------------------------------------------------------- */
/* codes                                                                      */
/* -------------------------------------------------------------------------- */

/** Whether the code is handed back to the browser. On until delivery exists. */
export function showCode(): boolean {
  return process.env.RMI_LOGIN_SHOW_CODE?.trim().toLowerCase() !== "false";
}

function codeFor(key: string, window: number): string {
  const n = hmac("code", `${key}|${window}`).readUInt32BE(0) % 1_000_000;
  return String(n).padStart(6, "0");
}

export function issueCode(key: string, now = Date.now()): { code: string; expiresAt: number } {
  const window = Math.floor(now / WINDOW_MS);
  return { code: codeFor(key, window), expiresAt: (window + 1) * WINDOW_MS };
}

export function checkCode(key: string, code: string, now = Date.now()): boolean {
  const given = code.replace(/\D/g, "");
  if (given.length !== 6) return false;
  const window = Math.floor(now / WINDOW_MS);
  // The current window and the one before, so a code typed just after the
  // boundary still works.
  return [window, window - 1].some((w) => safeEqual(codeFor(key, w), given));
}

/* -------------------------------------------------------------------------- */
/* throttling                                                                 */
/* -------------------------------------------------------------------------- */

const attempts = new Map<string, { count: number; resetAt: number }>();

/**
 * Best effort: counted per process, so it slows guessing on one instance and
 * does not stop a determined attacker across many. Real delivery of codes
 * should bring a stored counter with it.
 */
export function tooManyAttempts(key: string, now = Date.now()): boolean {
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= MAX_ATTEMPTS;
}

export function noteAttempt(key: string, now = Date.now()): void {
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k);
  }
}

export function clearAttempts(key: string): void {
  attempts.delete(key);
}

/* -------------------------------------------------------------------------- */
/* session                                                                    */
/* -------------------------------------------------------------------------- */

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url").toString();

export function signSession(key: string, now = Date.now()): { value: string; expires: Date } {
  const expires = new Date(now + SESSION_DAYS * 86_400_000);
  const body = b64(JSON.stringify({ k: key, x: expires.getTime() }));
  const sig = hmac("session", body).toString("base64url");
  return { value: `${body}.${sig}`, expires };
}

function readSession(value: string | undefined, now = Date.now()): string | null {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  if (!safeEqual(hmac("session", body).toString("base64url"), sig)) return null;
  try {
    const parsed = JSON.parse(unb64(body)) as { k?: unknown; x?: unknown };
    if (typeof parsed.k !== "string" || typeof parsed.x !== "number") return null;
    return parsed.x > now ? parsed.k : null;
  } catch {
    return null;
  }
}

export function sessionCookie(value: string, expires: Date, secure: boolean) {
  return {
    name: RESPONDENT_COOKIE,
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

export function flagCookie(expires: Date, secure: boolean) {
  return {
    name: SIGNED_IN_FLAG,
    value: "1",
    options: { httpOnly: false, sameSite: "lax" as const, secure, path: "/", expires },
  };
}

/** A masked, display only form of a contact key, e.g. "w*****@example.com". */
export function maskContactKey(key: string): string {
  if (key.startsWith("e:")) return maskEmail(key.slice(2));
  return maskPhone(key.slice(2));
}

/** The profile fields a signed in contact already answers: their email or their number. */
export function prefillFor(key: string): { email?: string; phone?: string } {
  return key.startsWith("e:") ? { email: key.slice(2) } : { phone: `+${key.slice(2)}` };
}

/**
 * What the About you section starts with for someone who is signed in: the
 * details from their most recent assessment, so their profile carries from one
 * assessment to the next, with the contact they signed in with always set. That
 * contact is what ties assessments to the account, so the form locks it.
 */
export async function profileFor(key: string): Promise<{
  prefill: Record<string, unknown>;
  lock: "email" | "phone";
}> {
  const [latest] = await assessmentsFor(key);
  const known = latest
    ? {
        organisation: latest.profile.organisation,
        contactName: latest.profile.contactName,
        role: latest.profile.role,
        sector: latest.profile.sector,
        email: latest.profile.email,
        phone: latest.profile.phone ?? "",
        country: latest.workspace?.country,
        footprint: latest.workspace?.footprint,
        additionalCountries: latest.workspace?.additionalCountries,
        materiality: latest.workspace?.materiality,
        sasb: latest.workspace?.sasb,
        consolidation: latest.workspace?.consolidation,
      }
    : {};
  return {
    prefill: { ...known, ...prefillFor(key) },
    lock: key.startsWith("e:") ? "email" : "phone",
  };
}

/** The contact key of whoever is signed in on this request, or null. */
export async function currentRespondent(): Promise<string | null> {
  try {
    return readSession((await cookies()).get(RESPONDENT_COOKIE)?.value);
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* what a contact owns                                                        */
/* -------------------------------------------------------------------------- */

/** Assessments that carry this email or number. Sample data never counts. */
export async function assessmentsFor(key: string): Promise<Assessment[]> {
  const all = await listAssessments();
  return all
    .filter((a) => !a.sample)
    .filter((a) =>
      key.startsWith("e:")
        ? a.profile.email.trim().toLowerCase() === key.slice(2)
        : Boolean(a.profile.phone) && `p:${phoneDigits(a.profile.phone ?? "")}` === key,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** A short, non reversible handle for logs, so a contact is never written out. */
export const logHandle = (key: string) => createHash("sha256").update(key).digest("hex").slice(0, 8);
