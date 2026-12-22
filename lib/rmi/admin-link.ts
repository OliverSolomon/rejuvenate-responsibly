import "server-only";

import { currentAccount } from "@/lib/auth/neon";
import { storageBackend } from "./storage-config";
import { query } from "./pg";
import { assessmentsFor, phoneDigits } from "./respondent-auth";

/**
 * The bridge between the two sides of the product.
 *
 * A person who signs in to their client dashboard with an email address or a
 * mobile number that belongs to a dashboard account is offered the way across
 * to the admin side, and an admin can go the other way. Like switching between
 * a user and an admin view of the same login.
 *
 * Neither direction hands out access the person has not already proved:
 *
 *  - Admin to client needs a live admin session, which took a password, so the
 *    email on it is theirs and a client session for it is safe to issue.
 *  - Client to admin never starts an admin session from a respondent code. The
 *    code only proves a contact, and while codes are shown on screen (test mode)
 *    that is not proof of anything. The link goes straight in when an admin
 *    session is already live, and otherwise to the password sign-in with the
 *    email filled in.
 */

export type LinkedAdmin = {
  id: string;
  email: string;
  name: string | null;
  role: string;
};

export type AdminSwitch = {
  /** Where the link goes. */
  href: string;
  /** True when they are already signed in on the admin side, so it is one click. */
  live: boolean;
  name: string | null;
};

/** The dashboard account that this contact (an `e:` or `p:` key) belongs to, if any. */
export async function adminForContact(key: string): Promise<LinkedAdmin | null> {
  try {
    if (storageBackend() !== "neon") return null;

    if (key.startsWith("e:")) {
      const { rows } = await query<LinkedAdmin & { full_name: string | null }>(
        `select id, email, full_name, role from rmi_admins
          where lower(email) = $1 and password_hash is not null
          limit 1`,
        [key.slice(2)],
      );
      const row = rows[0];
      return row ? { id: row.id, email: row.email, name: row.full_name, role: row.role } : null;
    }

    // A handful of people at most, so the comparison is done on digits here
    // rather than trying to normalise inside the query.
    const { rows } = await query<{ id: string; email: string; full_name: string | null; role: string; phone: string }>(
      `select id, email, full_name, role, phone from rmi_admins
        where phone <> '' and password_hash is not null`,
    );
    const wanted = key.slice(2);
    const hit = rows.find((r) => phoneDigits(r.phone) === wanted);
    return hit ? { id: hit.id, email: hit.email, name: hit.full_name, role: hit.role } : null;
  } catch {
    // The phone column arrives with migration 0003; before it, nothing matches.
    return null;
  }
}

/** The link for the "Switch to admin side" row, or null when this contact has no dashboard account. */
export async function adminSwitchFor(key: string | null): Promise<AdminSwitch | null> {
  if (!key) return null;
  const admin = await adminForContact(key);
  if (!admin) return null;

  const session = await currentAccount();
  if (session && session.id === admin.id) {
    return { href: "/admin", live: true, name: admin.name };
  }
  const params = new URLSearchParams({ next: "/admin", email: admin.email });
  return { href: `/signin?${params.toString()}`, live: false, name: admin.name };
}

/**
 * The contact key a signed-in admin becomes on the client side: their email
 * address, which their password has already proved.
 */
export function clientKeyFor(email: string): string {
  return `e:${email.trim().toLowerCase()}`;
}

/** How many assessments this admin's own email carries, for the menu's hint. */
export async function ownAssessmentCount(email: string): Promise<number> {
  try {
    return (await assessmentsFor(clientKeyFor(email))).length;
  } catch {
    return 0;
  }
}
