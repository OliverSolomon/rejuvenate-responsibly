"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { companyQuery } from "@/lib/rmi/link-company";
import {
  isAnswered,
  withBase,
  withFollow,
  type Answers,
  type EvidenceFile,
  type Response,
} from "@/lib/rmi/answers";
import { questionsFor, type Question } from "@/lib/rmi/questions";
import { context, entityOf, scopeNote, type Context, type Entity } from "@/lib/rmi/readiness";
import { DEFAULT_SCORING, resolveScoring, type ScoringSettings } from "@/lib/rmi/scoring-settings";
import type { Consolidation, Footprint, Materiality, SasbIndustry } from "@/lib/rmi/workspace";

export type Profile = {
  organisation: string;
  contactName: string;
  email: string;
  role: string;
  sector: string;
  phone?: string;
  /** Entity details that shape the results. Client assessments only. */
  country?: string;
  footprint?: Footprint;
  additionalCountries?: string[];
  materiality?: Materiality;
  sasb?: SasbIndustry;
  consolidation?: Consolidation;
};

export type Session = {
  id: string;
  token: string;
  resumeUrl: string;
  /** False when no mail provider is configured and nothing was actually sent. */
  emailed: boolean;
};

const EMPTY_PROFILE: Profile = {
  organisation: "",
  contactName: "",
  email: "",
  role: "",
  sector: "",
};

type Persisted = {
  version: 2;
  profile: Profile;
  answers: Answers;
  session: Session | null;
  savedAt: string;
};

function readSaved(key: string): Persisted | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Persisted & { version: number };
    // v1 had a question cursor and no session. Its answers still load.
    if (parsed.version !== 2 && parsed.version !== 1) return null;
    return {
      version: 2,
      profile: { ...EMPTY_PROFILE, ...(parsed.profile ?? {}) },
      answers: parsed.answers ?? {},
      session: parsed.session ?? null,
      savedAt: parsed.savedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export type SyncState = "idle" | "saving" | "saved" | "offline";

export function useAssessment(
  audience: "client" | "stakeholder",
  storageKey: string,
  /** Resume target from the emailed link, if the page was opened with one. */
  resumeWith?: { id: string; token: string },
  /** What is already known about the person, such as the contact they signed in with. */
  prefill?: Partial<Profile>,
  /** The contact that signed them in. It is always taken from `prefill`, whatever a saved draft says. */
  lockContact?: "email" | "phone",
  /** For a stakeholder survey: the entity being asked about, which decides what applies. */
  entityOverride?: Entity,
) {
  const questions = useMemo(() => questionsFor(audience), [audience]);
  const hydrated = useHydrated();
  // The company's scoring rules, so the score shown here is the one that is kept.
  const [scoring, setScoring] = useState<ScoringSettings>(DEFAULT_SCORING);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/rmi/config${companyQuery()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.scoring) setScoring(resolveScoring(d.scoring));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const serverBacked = audience === "client";

  const [saved] = useState(() => readSaved(storageKey));
  const [profile, setProfileState] = useState<Profile>(() => {
    const kept = readSaved(storageKey)?.profile ?? {};
    // A saved draft wins, but a field it left blank takes what is already known.
    const known = Object.fromEntries(
      Object.entries(prefill ?? {}).filter(
        ([k]) => !String((kept as Record<string, unknown>)[k] ?? "").trim(),
      ),
    );
    const locked = lockContact && prefill?.[lockContact] ? { [lockContact]: prefill[lockContact] } : {};
    return { ...EMPTY_PROFILE, ...kept, ...known, ...locked };
  });
  // A pre-filled form is not the start of an assessment until the person does something with it.
  const [touched, setTouched] = useState(false);
  const setProfile = useCallback((next: Profile) => {
    setTouched(true);
    setProfileState(next);
  }, []);
  const [answers, setAnswers] = useState<Answers>(() => readSaved(storageKey)?.answers ?? {});
  const [session, setSession] = useState<Session | null>(
    () => readSaved(storageKey)?.session ?? null,
  );
  const [dismissed, setDismissed] = useState(false);
  const [sync, setSync] = useState<SyncState>("idle");
  const [resuming, setResuming] = useState(Boolean(resumeWith));
  const [resumeError, setResumeError] = useState<string | null>(null);

  const firstSave = useRef(true);
  const creating = useRef<Promise<Session | null> | null>(null);
  // Callbacks and timers read the newest values from here rather than closing
  // over whatever was current when they were created.
  const latest = useRef({ profile, answers, session });
  useEffect(() => {
    latest.current = { profile, answers, session };
  }, [profile, answers, session]);

  /**
   * What applies to this entity. The entity details are filled in at the top of
   * the form, so which questions are asked follows what the person has said
   * about their industry, footprint and materiality.
   */
  const ctx: Context = useMemo(
    () =>
      context(
        audience !== "client"
          ? (entityOverride ?? {})
          : entityOf({
              sasb: profile.sasb,
              footprint: profile.footprint,
              additionalCountries: profile.additionalCountries,
              materiality: profile.materiality,
              country: profile.country,
            }),
        scoring,
      ),
    [audience, entityOverride, profile.sasb, profile.footprint, profile.additionalCountries, profile.materiality, profile.country, scoring],
  );
  const noteFor = useCallback((q: Question) => scopeNote(q, ctx.entity), [ctx]);
  const scoped = useMemo(() => questions.filter((q) => scopeNote(q, ctx.entity) === null), [questions, ctx]);

  /* ----------------------------- local autosave ---------------------------- */
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    try {
      const payload: Persisted = {
        version: 2,
        profile,
        answers,
        session,
        savedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Quota or private mode. The server copy still carries the work.
    }
  }, [profile, answers, session, storageKey]);

  /* ------------------------------- resume ---------------------------------- */
  useEffect(() => {
    if (!resumeWith) return;
    let cancelled = false;

    (async () => {
      setResuming(true);
      try {
        const res = await fetch(
          `/api/rmi/assessment?id=${encodeURIComponent(resumeWith.id)}&t=${encodeURIComponent(resumeWith.token)}`,
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "We could not open that assessment.");
        if (cancelled) return;
        setProfileState({ ...EMPTY_PROFILE, ...data.profile });
        setAnswers(data.answers ?? {});
        // They arrived on an emailed link, so delivery plainly works.
        setSession({ id: data.id, token: data.token, resumeUrl: data.resumeUrl, emailed: true });
      } catch (err) {
        if (!cancelled) {
          setResumeError(err instanceof Error ? err.message : "We could not open that assessment.");
        }
      } finally {
        if (!cancelled) setResuming(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resumeWith]);

  /* ---------------------------- server session ----------------------------- */
  const profileReady =
    profile.organisation.trim().length > 1 &&
    profile.contactName.trim().length > 1 &&
    /.+@.+\..+/.test(profile.email);

  const ensureSession = useCallback(async (): Promise<Session | null> => {
    if (!serverBacked) return null;
    if (latest.current.session) return latest.current.session;
    if (creating.current) return creating.current;

    const p = latest.current.profile;
    if (
      p.organisation.trim().length < 2 ||
      p.contactName.trim().length < 2 ||
      !/.+@.+\..+/.test(p.email)
    ) {
      return null;
    }

    creating.current = (async () => {
      try {
        const res = await fetch(`/api/rmi/assessment${companyQuery()}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ profile: p }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error ?? "Could not start the assessment.");
        const next: Session = {
          id: data.id,
          token: data.token,
          resumeUrl: data.resumeUrl,
          emailed: Boolean(data.emailed),
        };
        setSession(next);
        return next;
      } catch {
        setSync("offline");
        return null;
      } finally {
        creating.current = null;
      }
    })();

    return creating.current;
  }, [serverBacked]);

  // Open the server record as soon as we know who is filling it in.
  useEffect(() => {
    if (!hydrated || !serverBacked || session || resuming) return;
    if (!profileReady) return;
    // Pre-filled details alone do not open a record, or every visit would leave an empty draft behind.
    if (!touched && Object.keys(answers).length === 0) return;
    void ensureSession();
  }, [hydrated, serverBacked, session, resuming, profileReady, touched, answers, ensureSession]);

  // Push changes up, coalesced so typing does not fire a request per keystroke.
  useEffect(() => {
    if (!hydrated || !serverBacked || !session || resuming) return;
    const timer = window.setTimeout(async () => {
      setSync("saving");
      try {
        const res = await fetch("/api/rmi/assessment", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: session.id,
            token: session.token,
            profile: latest.current.profile,
            answers: latest.current.answers,
          }),
        });
        setSync(res.ok ? "saved" : "offline");
      } catch {
        setSync("offline");
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [profile, answers, session, hydrated, serverBacked, resuming]);

  /* ------------------------------- answers --------------------------------- */
  const answeredCount = useMemo(
    () => scoped.filter((q) => isAnswered(answers[q.id])).length,
    [scoped, answers],
  );

  // Each setter spreads what was there, so a document reference or file logged
  // on the dashboard survives the form saving its answers again.
  const setBase = useCallback((q: Question, value: Response) => {
    setAnswers((prev) => ({ ...prev, [q.id]: withBase(prev[q.id], value) }));
  }, []);

  const setFollowUp = useCallback((q: Question, value: Response) => {
    setAnswers((prev) => ({ ...prev, [q.id]: withFollow(prev[q.id], value) }));
  }, []);

  const setEvidenceRef = useCallback((q: Question, text: string) => {
    setAnswers((prev) => {
      const cur = prev[q.id];
      if (!cur) return prev;
      const next = { ...cur };
      if (text.trim()) next.evidenceRef = text;
      else delete next.evidenceRef;
      return { ...prev, [q.id]: next };
    });
  }, []);

  const setEvidenceFiles = useCallback((q: Question, files: EvidenceFile[]) => {
    setAnswers((prev) => {
      const cur = prev[q.id];
      if (!cur) return prev;
      const next = { ...cur };
      if (files.length) next.evidence = files;
      else delete next.evidence;
      return { ...prev, [q.id]: next };
    });
  }, []);

  /** Wipes answers here and on the server, keeping the reference alive. */
  const clearAll = useCallback(async () => {
    setAnswers({});
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // nothing to clean up
    }
    const s = latest.current.session;
    if (s) {
      await fetch(
        `/api/rmi/assessment?id=${encodeURIComponent(s.id)}&t=${encodeURIComponent(s.token)}`,
        { method: "DELETE" },
      ).catch(() => undefined);
    }
  }, [storageKey]);

  const restoredCount = saved
    ? Object.values(saved.answers ?? {}).filter((a) => a.base !== null).length
    : 0;
  const restored =
    !dismissed && !resumeWith && saved && restoredCount > 0
      ? { at: saved.savedAt, answered: restoredCount }
      : null;

  return {
    questions,
    scoped,
    ctx,
    noteFor,
    profile,
    setProfile,
    answers,
    setBase,
    setFollowUp,
    setEvidenceRef,
    setEvidenceFiles,
    answeredCount,
    session,
    ensureSession,
    sync,
    resuming,
    resumeError,
    restored,
    dismissRestored: () => setDismissed(true),
    hydrated,
    clearAll,
  };
}
