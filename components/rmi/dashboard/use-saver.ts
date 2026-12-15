"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Workspace } from "@/lib/rmi/workspace";

export type SaveState = "idle" | "saving" | "saved" | "error";

type Pending = { evidence: Record<string, string>; workspace?: Workspace };

/**
 * Saves what a respondent types on the dashboard without making them press a
 * button. Edits are gathered for a moment so typing does not fire a request per
 * keystroke, then sent in one go.
 *
 * A save that fails is not lost: its contents go back into the queue underneath
 * anything newer, and the next attempt carries them. Leaving the page flushes
 * what is waiting.
 */
export function useDashboardSaver(id: string, token: string) {
  const [state, setState] = useState<SaveState>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const pending = useRef<Pending>({ evidence: {} });
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef<Promise<void>>(Promise.resolve());

  const send = useCallback(
    async (keepalive = false) => {
      const batch = pending.current;
      const empty = Object.keys(batch.evidence).length === 0 && batch.workspace === undefined;
      if (empty) return;
      pending.current = { evidence: {} };

      setState("saving");
      try {
        const res = await fetch("/api/rmi/dashboard", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, token, ...batch }),
          keepalive,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error ?? "That could not be saved just now.");
        }
        // Newer edits made while this was in flight are already queued; only
        // claim "saved" when there is nothing left waiting.
        const waiting =
          Object.keys(pending.current.evidence).length > 0 ||
          pending.current.workspace !== undefined;
        setState(waiting ? "saving" : "saved");
        setMessage(null);
      } catch (err) {
        // Put the batch back underneath whatever was typed since.
        pending.current = {
          evidence: { ...batch.evidence, ...pending.current.evidence },
          workspace: pending.current.workspace ?? batch.workspace,
        };
        setState("error");
        setMessage(err instanceof Error ? err.message : "That could not be saved just now.");
      }
    },
    [id, token],
  );

  const flush = useCallback(
    (keepalive = false) => {
      window.clearTimeout(timer.current);
      // One request at a time, in order, so an older save never lands last.
      inflight.current = inflight.current.then(() => send(keepalive));
      return inflight.current;
    },
    [send],
  );

  const schedule = useCallback(() => {
    setState("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 900);
  }, [flush]);

  const saveEvidence = useCallback(
    (questionId: string, text: string) => {
      pending.current.evidence[questionId] = text;
      schedule();
    },
    [schedule],
  );

  const saveWorkspace = useCallback(
    (workspace: Workspace) => {
      pending.current.workspace = workspace;
      schedule();
    },
    [schedule],
  );

  useEffect(() => {
    const leave = () => void flush(true);
    const hidden = () => {
      if (document.visibilityState === "hidden") leave();
    };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hidden);
      // Leaving the dashboard through an in-app link fires no pagehide, so
      // anything still waiting out its delay is sent now rather than dropped.
      void flush(true);
    };
  }, [flush]);

  return { state, message, saveEvidence, saveWorkspace, flush };
}
