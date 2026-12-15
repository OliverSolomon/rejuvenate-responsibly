"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Session } from "./use-assessment";

type Row = { name: string; email: string; relationship: string };
type Invited = { name: string; email: string; relationship: string; respondedAt: string | null };

const EMPTY: Row = { name: "", email: "", relationship: "" };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX = 5;

export const RELATIONSHIPS = [
  "Supplier or vendor",
  "Customer or client",
  "Investor or lender",
  "Community partner",
  "Regulator or industry body",
  "Employee representative",
  "NGO or civil society",
  "Other",
];

const FIELD =
  "h-11 w-full min-w-0 rounded-xl border border-forest-900/15 bg-bone-100 px-3.5 text-[0.875rem] text-forest-900 placeholder:text-forest-900/35 transition-colors focus:border-forest-900/40";

/**
 * The people who see the organisation from outside, added as part of the form.
 *
 * Invitations go out when they are sent from here, not at the end, so the
 * stakeholders can be answering while the rest of the form is still being
 * filled in. Who has been invited, and who has answered, is read back from the
 * server so the list is the same on any device.
 */
export function StakeholdersSection({
  session,
  ensureSession,
  onCount,
  loginEmail,
}: {
  session: Session | null;
  /** Opens the saved assessment if the first section is complete enough to. */
  ensureSession: () => Promise<Session | null>;
  /** How many have been invited, so the section list can tick it. */
  onCount: (n: number) => void;
  /** Set only when the person is not signed in, to offer them the way in. */
  loginEmail?: string;
}) {
  const [invited, setInvited] = useState<Invited[]>([]);
  const [rows, setRows] = useState<Row[]>([{ ...EMPTY }, { ...EMPTY }]);
  const [state, setState] = useState<"idle" | "sending">("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const id = session?.id;
  const token = session?.token;

  const load = useCallback(async () => {
    if (!id || !token) return;
    try {
      const res = await fetch(
        `/api/rmi/assessment?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const data = await res.json();
      const list: Invited[] = data.shares ?? [];
      setInvited(list);
      onCount(list.length);
    } catch {
      // Offline: the list stays as it was.
    }
  }, [id, token, onCount]);

  useEffect(() => {
    // Reading who has been invited from the server; it sets state when it answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const room = MAX - invited.length;
  const filled = rows.filter((r) => EMAIL.test(r.email.trim())).slice(0, room);

  const update = (i: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  async function send() {
    setState("sending");
    setError(null);
    setNotice(null);
    try {
      const s = session ?? (await ensureSession());
      if (!s) {
        throw new Error("Fill in your organisation, name and email in About you first, so we have an assessment to attach them to.");
      }
      const res = await fetch("/api/rmi/share", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: s.id, token: s.token, people: filled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Something went wrong.");
      setRows([{ ...EMPTY }, { ...EMPTY }]);
      setNotice(
        `${data.invited} ${data.invited === 1 ? "person has" : "people have"} been invited.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setState("idle");
    }
  }

  return (
    <div className="mt-7 rounded-card border border-forest-900/10 bg-bone-50 p-5 sm:p-7">
      <p className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
        Add up to five people who see your operations from the outside. Pick ones who will answer
        honestly rather than kindly: a supplier you squeeze on payment terms tells you more than a
        long standing partner will. Each gets a short survey by email.
      </p>

      {invited.length > 0 && (
        <ul className="mt-6 divide-y divide-forest-900/8 overflow-hidden rounded-xl border border-forest-900/10 bg-bone-100">
          {invited.map((p) => (
            <li key={p.email} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate text-[0.9375rem] font-medium">
                  {p.name || p.email}
                </span>
                <span className="block truncate text-[0.8125rem] text-forest-900/50">
                  {p.name ? `${p.email} · ` : ""}
                  {p.relationship || "Relationship not given"}
                </span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[0.75rem] ${
                  p.respondedAt
                    ? "bg-lime-500/25 text-forest-900"
                    : "bg-forest-900/6 text-forest-900/60"
                }`}
              >
                {p.respondedAt ? "Answered" : "Waiting"}
              </span>
            </li>
          ))}
        </ul>
      )}

      {room > 0 ? (
        <>
          <ul className="mt-6 flex flex-col gap-3">
            {rows.slice(0, room).map((row, i) => (
              <li key={i} className="grid gap-3 sm:grid-cols-3">
                <input
                  value={row.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  placeholder="Name"
                  aria-label={`Person ${invited.length + i + 1} name`}
                  autoComplete="off"
                  className={FIELD}
                />
                <input
                  type="email"
                  value={row.email}
                  onChange={(e) => update(i, { email: e.target.value })}
                  placeholder="Email address"
                  aria-label={`Person ${invited.length + i + 1} email`}
                  autoComplete="off"
                  className={FIELD}
                />
                <select
                  value={row.relationship}
                  onChange={(e) => update(i, { relationship: e.target.value })}
                  aria-label={`Person ${invited.length + i + 1} relationship`}
                  className={FIELD}
                >
                  <option value="">Relationship</option>
                  {RELATIONSHIPS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>

          {rows.length < room && (
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, { ...EMPTY }])}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-forest-900/20 px-4 text-[0.8125rem] text-forest-900/75 transition-colors hover:border-forest-900/50"
            >
              <span aria-hidden>+</span> Add another
              <span className="text-forest-900/45">({room - rows.length} left)</span>
            </button>
          )}

          {error && (
            <p role="alert" className="mt-5 rounded-xl border border-clay-400/30 bg-clay-400/8 p-3.5 text-[0.875rem] text-clay-500">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              size="md"
              disabled={filled.length === 0 || state === "sending"}
              onClick={() => void send()}
            >
              {state === "sending"
                ? "Sending…"
                : filled.length === 0
                  ? "Send invitations"
                  : `Send ${filled.length} ${filled.length === 1 ? "invitation" : "invitations"}`}
            </Button>
            {filled.length === 0 && (
              <p className="text-[0.8125rem] text-forest-900/50">One valid email is enough to start.</p>
            )}
            {notice && (
              <p role="status" className="text-[0.8125rem] text-forest-700">
                {notice}
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-6 text-[0.875rem] text-forest-900/60">
          You have invited the five people an assessment takes.
        </p>
      )}

      {loginEmail !== undefined && invited.length > 0 && (
        <div className="mt-7 rounded-2xl border border-lime-500/40 bg-lime-500/10 p-5">
          <p className="text-[0.9375rem] font-medium">Log in to follow your stakeholders</p>
          <p className="mt-2 max-w-[56ch] text-[0.875rem] leading-relaxed text-forest-900/65">
            See who has answered and who has not, and their ratings as they come in. You log in with
            a short code, no password.
          </p>
          <ButtonLink
            href={`/rmi/login?from=share&email=${encodeURIComponent(loginEmail)}`}
            size="md"
            className="mt-4"
          >
            Log in
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
