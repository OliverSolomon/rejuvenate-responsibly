"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import { PlanChoices, type Plan } from "./plan-picker";
import type { Session } from "./use-assessment";

/**
 * What stands between someone who has seen their score and their report.
 *
 *   paywall    payment is on and nothing has been paid: show the plans
 *   settling   a payment was started and has not cleared yet
 *   ready      nothing to pay (paid, waived, or payment is off): write the report
 *   generating the report is being written
 *   review     it is written and waiting for an admin to authorise its release
 *   done       it has been released: there is a report to open or download
 *
 * The score is always visible first. This only runs when they ask for the report.
 */
export type ReportPhase = "loading" | "paywall" | "settling" | "ready" | "generating" | "review" | "done";

export type ReportFlow = {
  phase: ReportPhase;
  plans: Plan[];
  error: string | null;
  open: boolean;
  hasPdf: boolean;
  reportHref: string;
  pdfHref: string;
  /** Press the Get report button. Opens the dialog, or goes straight to a finished report. */
  request: () => void;
  close: () => void;
  generate: () => Promise<void>;
  recheck: () => Promise<void>;
};

export function useReportAccess(
  session: Pick<Session, "id" | "token">,
  report: { exists: boolean; released: boolean },
  openOnLoad = false,
): ReportFlow {
  const router = useRouter();
  const [phase, setPhase] = useState<ReportPhase>(
    report.exists ? (report.released ? "done" : "review") : "loading",
  );
  const [plans, setPlans] = useState<Plan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [hasPdf, setHasPdf] = useState(false);
  const wanted = useRef(openOnLoad);

  const { id, token } = session;
  const q = `id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;

  const load = useCallback(async () => {
    try {
      const [config, assessment] = await Promise.all([
        fetch("/api/rmi/config", { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/rmi/assessment?${q}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      const status = assessment?.payment?.status as string | undefined;
      const settled = status === "paid" || status === "waived";
      setPlans(config?.tiers ?? []);

      if (assessment?.hasReport && !assessment?.reportReleased) {
        setPhase("review");
      } else if (assessment?.hasReport) {
        setPhase("done");
        const released = await fetch(`/api/rmi/report?${q}`, { cache: "no-store" })
          .then((r) => r.json())
          .catch(() => null);
        setHasPdf(Boolean(released?.hasPdf));
      } else if (config?.paymentRequired && !settled) {
        setPhase(status === "pending" ? "settling" : "paywall");
      } else {
        setPhase("ready");
      }
    } catch {
      // Leave it to the server: asking for the report enforces payment anyway.
      setPhase((p) => (p === "loading" ? "ready" : p));
    }
  }, [q]);

  useEffect(() => {
    // Subscribing to the server for the payment state; it sets state when it answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Coming back from the payment page asks for the dialog to be open already.
  useEffect(() => {
    if (wanted.current && phase !== "loading") {
      wanted.current = false;
      setOpen(true);
    }
  }, [phase]);

  const generate = useCallback(async () => {
    setError(null);
    setPhase("generating");
    try {
      const res = await fetch("/api/rmi/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, token }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setPhase("paywall");
        return;
      }
      if (!res.ok) throw new Error(data?.error ?? "The report could not be written.");
      await load();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The report could not be written.");
      setPhase("ready");
    }
  }, [id, token, load, router]);

  return {
    phase,
    plans,
    error,
    open,
    hasPdf,
    reportHref: `/rmi/report?${q}`,
    pdfHref: `/api/rmi/report/pdf?${q}`,
    request: () => setOpen(true),
    close: () => setOpen(false),
    generate,
    recheck: load,
  };
}

/** The label the Get report button carries for the state the flow is in. */
export const reportLabel = (flow: Pick<ReportFlow, "phase" | "hasPdf">) =>
  flow.phase === "done"
    ? flow.hasPdf
      ? "Download report"
      : "View report"
    : flow.phase === "review"
      ? "Report in review"
      : "Get report";

/**
 * The dialog that carries someone from "I want my report" to having it. One
 * native modal dialog: focus is held inside, Escape closes it, and the page
 * behind it does not scroll.
 */
export function ReportDialog({
  flow,
  session,
  stakeholders,
}: {
  flow: ReportFlow;
  session: Pick<Session, "id" | "token">;
  stakeholders?: { invited: number; received: number };
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { open, close, phase } = flow;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const outstanding = stakeholders ? stakeholders.invited - stakeholders.received : 0;

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby="report-dialog-title"
      className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-2xl bg-bone-50 p-0 text-forest-900 shadow-[0_40px_90px_-30px_rgba(8,23,15,0.55)] backdrop:bg-forest-950/55 backdrop:backdrop-blur-[2px]"
    >
      <div className="max-h-[88vh] overflow-y-auto overscroll-contain p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-forest-900/50">Your report</p>
            <h2 id="report-dialog-title" className="display mt-2 text-[1.6rem] leading-tight">
              {phase === "paywall" && "Choose a plan to get your report"}
              {phase === "settling" && "Confirming your payment"}
              {(phase === "ready" || phase === "loading") && "Your report is unlocked"}
              {phase === "generating" && "Writing your report"}
              {phase === "review" && "Your report is being reviewed"}
              {phase === "done" && "Your report is ready"}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-900/55 transition-colors hover:bg-forest-900/6 hover:text-forest-900"
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>

        {phase === "loading" && (
          <p className="mt-4 text-[0.9375rem] text-forest-900/60">Checking your plan…</p>
        )}

        {phase === "paywall" && (
          <>
            <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
              Your score stays free to look at. The report is the written analysis behind it: where
              you are strong, where the gaps are, and what to do first. Your answers and your
              stakeholders carry on in the meantime.
            </p>
            <div className="mt-6">
              <PlanChoices plans={flow.plans} session={session} />
            </div>
          </>
        )}

        {phase === "settling" && (
          <>
            <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
              Some payment methods take a minute to clear. We email you the moment it does, and you
              can check again here.
            </p>
            <div className="mt-6">
              <Button onClick={() => void flow.recheck()}>Check again</Button>
            </div>
          </>
        )}

        {(phase === "ready" || phase === "generating") && (
          <>
            <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
              {phase === "generating"
                ? "This takes up to a minute. You can leave the dialog open or close it and carry on. When it is written, our team reviews and stamps it, then releases it to you."
                : "Nothing more to pay. We write it from your answers and your stakeholders’ answers, our team reviews and stamps it, and then you can read it here and download the PDF."}
              {phase === "ready" && outstanding > 0 && (
                <>
                  {" "}
                  {stakeholders!.received} of {stakeholders!.invited} stakeholders have answered so
                  far. A report written now compares you with them as they stand today.
                </>
              )}
            </p>
            {flow.error && (
              <p role="alert" className="mt-4 rounded-xl border border-clay-400/30 bg-clay-400/8 p-3.5 text-[0.875rem] text-clay-500">
                {flow.error}
              </p>
            )}
            <div className="mt-6 flex items-center gap-3">
              <Button size="lg" onClick={() => void flow.generate()} disabled={phase === "generating"}>
                {phase === "generating" ? "Writing your report…" : "Write my report"}
              </Button>
            </div>
          </>
        )}

        {phase === "review" && (
          <>
            <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
              Your report has been written and is with our team. We read every report and put our
              stamp on it before it is released to you, so it can be relied on when you share it. It
              will appear here, and we will email you, as soon as it is released.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="ghost" onClick={() => void flow.recheck()}>
                Check again
              </Button>
            </div>
          </>
        )}

        {phase === "done" && (
          <>
            <p className="mt-3 max-w-[58ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
              Open it to read online, or download the PDF to keep and share. We have also emailed
              you the link.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={flow.reportHref} size="lg">
                Open my report
              </ButtonLink>
              {flow.hasPdf && (
                <ButtonLink href={flow.pdfHref} variant="ghost" size="lg" arrow={false}>
                  Download PDF
                </ButtonLink>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
