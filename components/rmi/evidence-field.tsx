"use client";

import { useRef, useState } from "react";
import { MAX_EVIDENCE_FILES, type Answer, type EvidenceFile } from "@/lib/rmi/answers";
import { EVIDENCE_ACCEPT, EVIDENCE_LIMIT, sizeLabel } from "@/lib/rmi/evidence";

/**
 * Where the proof for an answer lives: a reference typed in, files attached, or
 * both. It sits under any answer of yes or partial, in the assessment form and
 * on the dashboard, and works the same in both.
 *
 * Files go to /api/rmi/evidence the moment they are chosen, so a refreshed page
 * does not lose them. The parent keeps the list in its own state through
 * `onFiles`, which is how it reaches the next autosave.
 */
export function EvidenceField({
  questionId,
  answer,
  getSession,
  onRef,
  onFiles,
  onCommit,
  compact = false,
}: {
  questionId: string;
  answer: Answer | undefined;
  /** The assessment id and secret, or null while the draft has not been started on the server yet. */
  getSession: () => Promise<{ id: string; token: string } | null>;
  onRef: (text: string) => void;
  onFiles: (files: EvidenceFile[]) => void;
  /** Called when the reference field loses focus, so a save need not wait out its delay. */
  onCommit?: () => void;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const files = answer?.evidence ?? [];
  const full = files.length >= MAX_EVIDENCE_FILES;

  async function upload(file: File) {
    setProblem(null);
    if (file.size > EVIDENCE_LIMIT) {
      setProblem("That file is over 4 MB. Attach a smaller one, or type a reference to it instead.");
      return;
    }
    setBusy(true);
    try {
      const session = await getSession();
      if (!session) {
        setProblem("Add your organisation, name and email at the top first, so there is somewhere to keep the file.");
        return;
      }
      const form = new FormData();
      form.set("id", session.id);
      form.set("t", session.token);
      form.set("qid", questionId);
      form.set("file", file);
      const res = await fetch("/api/rmi/evidence", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "That file could not be attached.");
      onFiles([...files, data.file as EvidenceFile]);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "That file could not be attached.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(file: EvidenceFile) {
    setProblem(null);
    const session = await getSession();
    if (!session) return;
    const url = `/api/rmi/evidence?id=${encodeURIComponent(session.id)}&t=${encodeURIComponent(session.token)}&qid=${encodeURIComponent(questionId)}&path=${encodeURIComponent(file.path)}`;
    const res = await fetch(url, { method: "DELETE" }).catch(() => null);
    if (res?.ok) onFiles(files.filter((f) => f.path !== file.path));
    else setProblem("That file could not be removed just now.");
  }

  async function open(file: EvidenceFile) {
    const session = await getSession();
    if (!session) return;
    window.open(
      `/api/rmi/evidence?id=${encodeURIComponent(session.id)}&t=${encodeURIComponent(session.token)}&path=${encodeURIComponent(file.path)}`,
      "_blank",
      "noopener",
    );
  }

  return (
    <div className={compact ? "mt-3" : "mt-4"}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1">
          <span className="text-[0.75rem] text-forest-900/50">Evidence reference</span>
          <input
            type="text"
            value={answer?.evidenceRef ?? ""}
            maxLength={240}
            placeholder="e.g. Board ESG Charter 2026, section 3"
            onChange={(e) => onRef(e.target.value)}
            onBlur={onCommit}
            className="mt-1 block h-10 w-full rounded-xl border border-forest-900/15 bg-bone-50 px-3 text-[16px] text-forest-900 placeholder:text-forest-900/35 focus:border-forest-700 focus:outline-none sm:text-[0.875rem]"
          />
        </label>
        <div className="shrink-0">
          <input
            ref={input}
            type="file"
            accept={EVIDENCE_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label="Attach an evidence file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
          <button
            type="button"
            disabled={busy || full}
            onClick={() => input.current?.click()}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-forest-900/15 bg-bone-50 px-4 text-[0.8125rem] font-medium text-forest-900 transition-[background-color,transform] duration-150 hover:bg-forest-900/5 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13.5 7.5 8 13a2 2 0 0 1-2.8-2.8l6-6a3.2 3.2 0 0 1 4.5 4.5l-6.2 6.2" />
            </svg>
            {busy ? "Attaching..." : full ? "File limit reached" : "Attach a file"}
          </button>
        </div>
      </div>

      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {files.map((f) => (
            <li
              key={f.path}
              className="flex max-w-full items-center gap-2 rounded-full border border-forest-900/12 bg-lime-50 py-1 pl-3 pr-1.5 text-[0.75rem] text-forest-900"
            >
              <button
                type="button"
                onClick={() => void open(f)}
                className="min-w-0 truncate underline-offset-4 hover:underline"
                title={`${f.name} (${sizeLabel(f.size)})`}
              >
                {f.name}
              </button>
              <span className="shrink-0 text-forest-900/45">{sizeLabel(f.size)}</span>
              <button
                type="button"
                onClick={() => void remove(f)}
                aria-label={`Remove ${f.name}`}
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-forest-900/55 transition-colors hover:bg-forest-900/10 hover:text-forest-900"
              >
                <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-[0.6875rem] text-forest-900/40">
        PDF, image, Word, Excel, PowerPoint, CSV or text, up to 4 MB each, {MAX_EVIDENCE_FILES} per question.
        Does not change your score. It shows how ready you are to be checked.
      </p>
      {problem && (
        <p role="alert" className="mt-1.5 text-[0.8125rem] text-clay-500">
          {problem}
        </p>
      )}
    </div>
  );
}
