"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Response } from "@/lib/rmi/answers";
import type { Workspace } from "@/lib/rmi/workspace";

export type SaveState = "idle" | "saving" | "saved" | "error";

type AnswerEdit = { base?: Response; follow?: Response };
type Pending = {
  evidence: Record<string, string>;
  answers: Record<string, AnswerEdit>;
  workspace?: Workspace;
};

const isEmpty = (p: Pending) =>
  Object.keys(p.evidence).length === 0 && Object.keys(p.answers).length === 0 && p.workspace === undefined;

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

  const pending = useRef<Pending>({ evidence: {}, answers: {} });
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef<Promise<void>>(Promise.resolve());

  const send = useCallback(
    async (keepalive = false) => {
      const batch = pending.current;
      if (isEmpty(batch)) return;
      pending.current = { evidence: {}, answers: {} };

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
        setState(isEmpty(pending.current) ? "saved" : "saving");
        setMessage(null);
      } catch (err) {
        // Put the batch back underneath whatever was typed since.
        const newer = pending.current.answers;
        const answers = { ...batch.answers };
        for (const [qid, edit] of Object.entries(newer)) answers[qid] = { ...answers[qid], ...edit };
        pending.current = {
          evidence: { ...batch.evidence, ...pending.current.evidence },
          answers,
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

  const saveAnswer = useCallback(
    (questionId: string, edit: AnswerEdit) => {
      pending.current.answers[questionId] = { ...pending.current.answers[questionId], ...edit };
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

  return { state, message, saveEvidence, saveAnswer, saveWorkspace, flush };
}
