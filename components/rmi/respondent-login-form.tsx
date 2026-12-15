"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Asked = {
  channel: "email" | "phone";
  sentTo: string;
  delivered: boolean;
  /** Present only in test mode, when the code is shown instead of sent. */
  code?: string;
};

const FIELD =
  "h-12 w-full rounded-xl border border-forest-900/15 bg-bone-100 px-4 text-[0.9375rem] text-forest-900 transition-colors placeholder:text-forest-900/35 focus:border-forest-900/40";

/**
 * Two steps: say which email address or mobile number you started with, then
 * enter the six digit code. While codes are not delivered (test mode) the code
 * is shown here and can be applied with one tap.
 */
export function RespondentLoginForm({
  initial = "",
  fixed = false,
  onSignedIn,
}: {
  initial?: string;
  /** The contact is shown but cannot be changed, for when it is the one an assessment belongs to. */
  fixed?: boolean;
  /** Called once signed in, instead of going to the account page, so the page the person is on is kept. */
  onSignedIn?: () => void;
}) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState(initial);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<null | "ask" | "verify">(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy("ask");
    setError(null);
    try {
      const res = await fetch("/api/rmi/login/code", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<Asked> & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "We could not send a code just now.");
      setAsked({
        channel: data.channel ?? "email",
        sentTo: data.sentTo ?? "",
        delivered: Boolean(data.delivered),
        code: data.code,
      });
      setCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We could not send a code just now.");
    } finally {
      setBusy(null);
    }
  }

  async function verify(e?: React.FormEvent, override?: string) {
    e?.preventDefault();
    setBusy("verify");
    setError(null);
    try {
      const res = await fetch("/api/rmi/login/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier, code: override ?? code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; next?: string };
      if (!res.ok) throw new Error(data.error ?? "That code was not accepted.");
      if (onSignedIn) {
        onSignedIn();
        return;
      }
      router.push(data.next ?? "/rmi/account");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code was not accepted.");
      setBusy(null);
    }
  }

  const contactReady = identifier.trim().length >= 5;

  if (!asked) {
    return (
      <form onSubmit={ask} className="mt-8 flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="text-[0.8125rem] font-medium text-forest-900/70">
            Email address or mobile number
          </span>
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            readOnly={fixed}
            autoComplete="username"
            inputMode="email"
            placeholder="you@company.com or 0712 345 678"
            className={`${FIELD} ${fixed ? "bg-forest-900/[0.04] text-forest-900/70" : ""}`}
            required
          />
          {!fixed && (
            <span className="text-[0.75rem] text-forest-900/45">
              Use the one you started your assessment with. New here? Use either and you can start
              an assessment once you are in.
            </span>
          )}
        </label>

        {error && <Problem>{error}</Problem>}

        <div>
          <Button type="submit" size="lg" arrow disabled={!contactReady || busy === "ask"}>
            {busy === "ask" ? "Sending..." : "Send me a code"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={verify} className="mt-8 flex flex-col gap-5">
      {asked.code ? (
        <div className="rounded-2xl border border-forest-900/12 bg-lime-50 p-5">
          <p className="eyebrow text-forest-900/50">Test mode</p>
          <p className="mt-2 text-[0.875rem] leading-relaxed text-forest-900/70">
            Codes are not sent by {asked.channel === "email" ? "email" : "text message"} yet, so
            yours is shown here. It works for ten minutes.
          </p>
          <p
            aria-label="Your sign in code"
            className="mt-3 font-[family-name:var(--font-serif)] text-[2.25rem] tracking-[0.3em] tabular-nums text-forest-900"
          >
            {asked.code}
          </p>
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="mt-3"
            disabled={busy === "verify"}
            onClick={() => {
              setCode(asked.code!);
              void verify(undefined, asked.code);
            }}
          >
            Use this code
          </Button>
        </div>
      ) : (
        <p className="text-[0.9375rem] leading-relaxed text-forest-900/65">
          We sent a six digit code to {asked.sentTo}. It works for ten minutes.
        </p>
      )}

      <label className="flex flex-col gap-2">
        <span className="text-[0.8125rem] font-medium text-forest-900/70">Six digit code</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          maxLength={6}
          className={`${FIELD} tracking-[0.35em] tabular-nums`}
        />
      </label>

      {error && <Problem>{error}</Problem>}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" arrow disabled={code.length !== 6 || busy === "verify"}>
          {busy === "verify" ? "Signing in..." : "Log in"}
        </Button>
        {!fixed && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={() => {
              setAsked(null);
              setError(null);
            }}
          >
            Use a different contact
          </Button>
        )}
      </div>
    </form>
  );
}

function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-2xl border border-clay-400/30 bg-clay-400/8 p-4 text-[0.875rem] text-clay-500"
    >
      {children}
    </p>
  );
}
