"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Session } from "./use-assessment";

export type Plan = {
  id: string;
  name: string;
  price: string;
  amount: number | null;
  currency: string;
  cadence: string;
  summary: string;
  featured: boolean;
};

/**
 * The plans, and the buttons that take someone to the payment gateway for the
 * assessment they already have. It only draws the choices: when to show them
 * (after they have seen their score and asked for the report) is decided by the
 * report flow around it.
 */
export function PlanChoices({
  plans,
  session,
}: {
  plans: Plan[];
  session: Pick<Session, "id" | "token">;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pay(tier: string) {
    setBusy(tier);
    setError(null);
    try {
      // The gateway sends them back to /rmi/payment, which finds the assessment
      // again through this.
      try {
        window.localStorage.setItem(
          "rmi:last",
          JSON.stringify({ id: session.id, token: session.token }),
        );
      } catch {
        // Private mode: the payment page then asks them to use their emailed link.
      }
      const res = await fetch("/api/rmi/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: session.id, token: session.token, tier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "The payment gateway is not reachable.");
      window.location.assign(data.redirectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(null);
    }
  }

  return (
    <div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {plans.map((p) => (
          <li
            key={p.id}
            className={`flex flex-col rounded-xl border p-4 ${
              p.featured ? "border-forest-900/40 bg-lime-50" : "border-forest-900/10 bg-bone-50"
            }`}
          >
            <p className="font-medium">{p.name}</p>
            <p className="mt-1 font-[family-name:var(--font-serif)] text-2xl tabular-nums">
              {p.currency && <span className="mr-1.5 font-sans text-sm opacity-50">{p.currency}</span>}
              {p.price}
            </p>
            <p className="mt-2 flex-1 text-[0.8125rem] leading-snug text-forest-900/60">
              {p.summary}
            </p>
            <div className="mt-4">
              {p.amount === null ? (
                <ButtonLink href="/contact" variant="ghost" size="sm" arrow={false}>
                  Talk to us
                </ButtonLink>
              ) : (
                <Button
                  size="sm"
                  variant={p.featured ? "primary" : "ghost"}
                  disabled={busy !== null}
                  onClick={() => void pay(p.id)}
                >
                  {busy === p.id ? "Opening…" : `Pay ${p.currency} ${p.price}`}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-4 text-[0.875rem] text-clay-500">
          {error}
        </p>
      )}
    </div>
  );
}
