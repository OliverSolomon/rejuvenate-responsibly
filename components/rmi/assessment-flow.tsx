"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QuestionRow } from "./question-row";
import { SectionRail } from "./section-rail";
import { useBareShellBar, useShellExit } from "./dashboard/shell";
import { RespondentLoginForm } from "./respondent-login-form";
import { StakeholdersSection } from "./stakeholders-section";
import { ResultPanel } from "./result-panel";
import { useAssessment, type Profile } from "./use-assessment";
import { ReferenceCard } from "./reference-card";
import { LogoField } from "./logo-field";
import { Button } from "@/components/ui/button";
import { isAnswered } from "@/lib/rmi/answers";
import { SECTIONS, SECTION_ORDER, type SectionId } from "@/lib/rmi/questions";
import type { Entity } from "@/lib/rmi/readiness";
import { scoreAssessment } from "@/lib/rmi/scoring";
import { ROADMAP, roadmapFor } from "@/lib/rmi/roadmap";
import {
  CONSOLIDATION_OPTIONS,
  FOOTPRINT_OPTIONS,
  MATERIALITY_OPTIONS,
  SASB_OPTIONS,
} from "@/lib/rmi/workspace";

const SECTORS = [
  "Financial services",
  "Manufacturing",
  "Agriculture and agri-processing",
  "Energy and utilities",
  "Retail and consumer goods",
  "Technology and telecoms",
  "Health",
  "Education",
  "Foundation, NGO or trust",
  "Public sector",
  "Other",
];

export function AssessmentFlow({
  audience = "client",
  reference,
  resumeWith,
  prefill,
  lockContact,
  entity,
}: {
  /** For a stakeholder survey: what applies to the organisation being asked about. */
  entity?: Entity;
  audience?: "client" | "stakeholder";
  reference?: string;
  resumeWith?: { id: string; token: string };
  prefill?: Partial<Profile>;
  /** The contact that signed them in. It ties the assessment to their account, so it is not editable here. */
  lockContact?: "email" | "phone";
}) {
  const router = useRouter();
  const storageKey = `rmi:${audience}:${reference ?? "default"}`;
  // An assessment opened from its own link keeps whatever contact it was started with.
  const locked = resumeWith ? undefined : lockContact;
  const a = useAssessment(audience, storageKey, resumeWith, prefill, locked, entity);
  // Questions that do not apply to this entity are left out unless the person asks to see them.
  const [showOut, setShowOut] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  // Someone who arrived signed in is already known. Anyone else logs in with a code when they ask for their score.
  const [signedIn, setSignedIn] = useState(Boolean(lockContact));
  const [loginStep, setLoginStep] = useState<"off" | "saving" | "on">("off");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReturnType<typeof scoreAssessment> | null>(null);
  // Inside the app frame, the top bar gives its height to the questions while they are being answered.
  useBareShellBar(!result);
  const exitHref = useShellExit();
  const [confirmingGaps, setConfirmingGaps] = useState(false);
  const [flagOpen, setFlagOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("about-you");
  // Sections the person has folded away once they were done with them.
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [invitedCount, setInvitedCount] = useState(0);
  const toggle = useCallback(
    (id: string) => setFolded((f) => ({ ...f, [id]: !f[id] })),
    [],
  );
  /** Opens a section, for when something sends the person to it. */
  const reveal = useCallback((id: string) => {
    setFolded((f) => (f[id] ? { ...f, [id]: false } : f));
  }, []);

  const profileComplete =
    a.profile.organisation.trim().length > 1 &&
    a.profile.contactName.trim().length > 1 &&
    /.+@.+\..+/.test(a.profile.email);

  const counts = useMemo(() => {
    const out = {} as Record<SectionId, { answered: number; total: number }>;
    for (const id of SECTION_ORDER) {
      const qs = a.scoped.filter((x) => x.section === id);
      out[id] = {
        total: qs.length,
        answered: qs.filter((x) => isAnswered(a.answers[x.id])).length,
      };
    }
    return out;
  }, [a.scoped, a.answers]);

  // A section with nothing in scope, such as the group questions for a single-country entity, is not shown.
  const shownSections = useMemo(
    () => SECTIONS.filter((s) => counts[s.id].total > 0 || showOut),
    [counts, showOut],
  );
  const outCount = a.questions.length - a.scoped.length;

  const unanswered = useMemo(
    () => a.scoped.filter((q) => !isAnswered(a.answers[q.id])),
    [a.scoped, a.answers],
  );

  const pct = a.scoped.length ? Math.round((a.answeredCount / a.scoped.length) * 100) : 0;

  // Highlight whichever section is currently under the sticky header.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
        if (visible?.target.id) setActiveSection(visible.target.id);
      },
      { rootMargin: "-160px 0px -65% 0px", threshold: 0 },
    );
    const ids = ["about-you", "stakeholders", ...SECTION_ORDER];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [a.hydrated]);

  const jumpToFirstOpen = useCallback(() => {
    const first = unanswered[0];
    if (!first) return;
    setFlagOpen(true);
    reveal(first.section);
    // After the section has opened, or there is nothing to scroll to.
    setTimeout(
      () =>
        document
          .getElementById(`q-${first.id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      0,
    );
  }, [unanswered, reveal]);

  const submit = useCallback(async () => {
    setSubmitting(true);
    setError(null);
    const scored = scoreAssessment(a.answers, audience, a.ctx);
    const score = {
      overall: scored.overall,
      coverage: scored.coverage,
      depth: scored.depth,
      tier: scored.tier.name,
      sections: scored.sections.map((s) => ({ id: s.id, score: s.score })),
    };

    try {
      if (audience === "stakeholder") {
        const res = await fetch("/api/rmi/share", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            token: reference,
            answers: a.answers,
            name: a.profile.contactName,
            relationship: a.profile.role,
          }),
        });
        if (!res.ok) throw new Error(await res.text());
      } else {
        const session = a.session ?? (await a.ensureSession());
        if (!session) throw new Error("no session");
        const res = await fetch("/api/rmi/assessment", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: session.id,
            token: session.token,
            profile: a.profile,
            answers: a.answers,
            score,
            submit: true,
          }),
        });
        if (!res.ok) throw new Error(await res.text());
      }
    } catch {
      // The score still stands locally. Say so plainly and let them retry.
      setError(
        "We scored your answers but could not reach the server. Your responses are saved on this device, so you can try submitting again.",
      );
    }
    setResult(scored);
    setSubmitting(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [a, audience, reference]);

  /**
   * Scoring is the point where an anonymous visitor becomes someone with an
   * account. Everything is saved on the server first, so logging in only
   * attaches it to them; nothing they typed can be lost on the way.
   */
  const begin = useCallback(async () => {
    if (audience !== "client" || signedIn) {
      void submit();
      return;
    }
    setLoginStep("saving");
    setError(null);
    try {
      const session = a.session ?? (await a.ensureSession());
      if (!session) throw new Error("no session");
      const res = await fetch("/api/rmi/assessment", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: session.id,
          token: session.token,
          profile: a.profile,
          answers: a.answers,
        }),
      });
      if (!res.ok) throw new Error("save failed");
    } catch {
      // Still on this device, and the next try saves it again.
      setError(
        "We could not save your answers to the server just now. They are still on this device. Check your connection and try again.",
      );
      setLoginStep("off");
      return;
    }
    setLoginStep("on");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [a, audience, signedIn, submit]);

  function attemptSubmit() {
    if (unanswered.length > 0) {
      setConfirmingGaps(true);
      setFlagOpen(true);
      return;
    }
    void begin();
  }

  if (!a.hydrated || a.resuming) {
    return (
      <div className="grid min-h-[40vh] place-items-center text-forest-900/45">
        <p className="text-sm">{a.resuming ? "Opening your assessment..." : "Loading..."}</p>
      </div>
    );
  }

  if (a.resumeError) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <h1 className="display text-3xl">We could not open that assessment</h1>
        <p className="mt-4 text-[1.0625rem] leading-relaxed text-forest-900/65">
          {a.resumeError} Check the link in your email, or enter your reference again.
        </p>
        <div className="mt-8">
          <Button variant="primary" size="lg" arrow onClick={() => router.push("/rmi/resume")}>
            Enter my reference
          </Button>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <ResultPanel
        audience={audience}
        result={result}
        profile={a.profile}
        session={a.session}
        error={error}
        onRetry={submit}
        signedIn={signedIn}
      />
    );
  }

  if (loginStep === "on") {
    return (
      <div className="mx-auto w-full max-w-xl py-10 sm:py-16">
        <p className="eyebrow text-forest-900/45">One step left</p>
        <h1 className="display mt-4 text-[clamp(1.8rem,4vw,2.6rem)]">Log in to see your score</h1>
        <p className="mt-4 text-[1.0625rem] leading-relaxed text-forest-900/65">
          Your answers are saved. Logging in does not lose any of them. It puts this assessment in
          your account, so you can return to it, follow your stakeholders and open your report
          later. We send a six digit code to the email you gave, no password needed.
        </p>
        <RespondentLoginForm
          initial={a.profile.email.trim()}
          fixed
          onSignedIn={() => {
            setSignedIn(true);
            setLoginStep("off");
            void submit();
          }}
        />
        <button
          type="button"
          onClick={() => setLoginStep("off")}
          className="mt-6 text-[0.875rem] text-forest-900/60 underline underline-offset-4 hover:text-forest-900"
        >
          Back to my answers
        </button>
      </div>
    );
  }

  return (
    <div>
      {/* Sticky progress for small screens. From lg up it lives in the section rail, so the page keeps its height for the questions. */}
      <div className="sticky top-14 z-20 -mx-5 border-b lg:hidden border-forest-900/8 bg-bone-100 px-5 pb-3 pt-4 sm:-mx-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-baseline justify-between gap-4">
          <p className="truncate text-[0.875rem] font-medium text-forest-900">
            {activeSection === "about-you"
              ? "About you"
              : activeSection === "stakeholders"
                ? "Stakeholders"
                : (SECTIONS.find((s) => s.id === activeSection)?.title ?? "Assessment")}
          </p>
          <p className="shrink-0 text-[0.8125rem] tabular-nums text-forest-900/50">
            {a.answeredCount} of {a.scoped.length} answered
          </p>
        </div>
        <div className="mx-auto mt-2.5 h-1 max-w-6xl overflow-hidden rounded-full bg-forest-900/10">
          <div
            className="h-full rounded-full bg-forest-700 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* The side rail is desktop only, so small screens get the same jumps
            as a scrollable row of chips. */}
        <nav
          aria-label="Jump to section"
          className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-0.5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:hidden"
        >
          {[
            { id: "about-you", label: "About you", answered: profileComplete ? 1 : 0, total: 1 },
            ...(audience === "client"
              ? [{ id: "stakeholders", label: "Stakeholders", answered: Math.min(1, invitedCount), total: 1 }]
              : []),
            ...shownSections.map((sec) => ({
              id: sec.id,
              label: sec.short,
              answered: counts[sec.id].answered,
              total: counts[sec.id].total,
            })),
          ].map((chip) => (
            <a
              key={chip.id}
              href={`#${chip.id}`}
              onClick={() => reveal(chip.id)}
              aria-current={activeSection === chip.id ? "true" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.75rem] transition-colors ${
                activeSection === chip.id
                  ? "border-forest-900 bg-forest-900 text-bone-50"
                  : "border-forest-900/15 text-forest-900/65"
              }`}
            >
              {chip.label}
              <span
                className={
                  activeSection === chip.id ? "text-bone-50/60" : "text-forest-900/40"
                }
              >
                {chip.answered}/{chip.total}
              </span>
            </a>
          ))}
        </nav>
      </div>

      <div className="mx-auto max-w-6xl">
        {a.restored && (
          <ResumeBanner
            at={a.restored.at}
            answered={a.restored.answered}
            onDismiss={() => {
              void a.clearAll();
              a.dismissRestored();
            }}
            onKeep={a.dismissRestored}
          />
        )}

        <header className="mt-10">
          <p className="eyebrow text-forest-900/45">
            {audience === "client"
              ? "Rate My Impact · Sustainability Self-Assessment 2026"
              : "Rate My Impact · Stakeholder survey"}
          </p>
          <h1 className="display mt-4 text-[clamp(2rem,4.6vw,3rem)]">
            {audience === "client"
              ? "Your sustainability self-assessment"
              : "A short survey about an organisation you work with"}
          </h1>
          <p className="mt-4 max-w-[58ch] text-[1.0625rem] leading-relaxed text-forest-900/65">
            {audience === "client"
              ? `${a.scoped.length} questions across the four RMI pillars and the East African IFRS S1/S2 module, all on this one page. Answer yes, partial, no or not applicable, in any order, and every answer saves as you give it. Attach proof to anything you claim. We email you a reference and a link, so you can stop whenever and pick it up from any device.`
              : `${a.scoped.length} questions, all on this one page. Answer them in any order. Your responses are reported in aggregate and never attributed to you by name.`}
          </p>
        </header>

        {audience === "client" && (
          <ReferenceCard session={a.session} sync={a.sync} onClear={a.clearAll} />
        )}

        <div className="mt-12 grid gap-12 lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-10">
          <aside className="hidden lg:block">
            <SectionRail
              counts={counts}
              active={activeSection}
              profileComplete={profileComplete}
              answered={a.answeredCount}
              total={a.scoped.length}
              exitHref={exitHref}
              stakeholders={audience === "client" ? invitedCount : undefined}
              onJump={reveal}
            />
          </aside>

          <div>
            {/* ---------------------------- about you ---------------------------- */}
            <section id="about-you" className="scroll-mt-36 lg:scroll-mt-24">
              <SectionHeading
                index="00"
                title="About you"
                blurb="So we know whose report this is and where to send it."
                done={profileComplete}
                collapsed={Boolean(folded["about-you"])}
                onToggle={() => toggle("about-you")}
                bodyId="about-you-body"
              />
              <div id="about-you-body" hidden={Boolean(folded["about-you"])}>
              <div className="mt-7 grid gap-5 rounded-card border border-forest-900/10 bg-bone-50 p-5 sm:grid-cols-2 sm:p-7">
                <Field
                  label={audience === "client" ? "Organisation" : "Organisation you are rating"}
                  value={a.profile.organisation}
                  onChange={(v) => a.setProfile({ ...a.profile, organisation: v })}
                  autoComplete="organization"
                  required
                />
                <Field
                  label="Your name"
                  value={a.profile.contactName}
                  onChange={(v) => a.setProfile({ ...a.profile, contactName: v })}
                  autoComplete="name"
                  required
                />
                <Field
                  label="Work email"
                  type="email"
                  value={a.profile.email}
                  onChange={(v) => a.setProfile({ ...a.profile, email: v })}
                  autoComplete="email"
                  required
                  readOnly={locked === "email"}
                  note={locked === "email" ? "You signed in with this, so it stays." : undefined}
                />
                <Field
                  label={audience === "client" ? "Your role" : "Your relationship to them"}
                  value={a.profile.role}
                  onChange={(v) => a.setProfile({ ...a.profile, role: v })}
                  placeholder={
                    audience === "client"
                      ? "Head of Sustainability"
                      : "Supplier, investor, community partner"
                  }
                />
                {audience === "client" && (
                  <Field
                    label="Mobile number (optional)"
                    type="tel"
                    value={a.profile.phone ?? ""}
                    onChange={(v) => a.setProfile({ ...a.profile, phone: v })}
                    autoComplete="tel"
                    placeholder="0712 345 678"
                    readOnly={locked === "phone"}
                    note={locked === "phone" ? "You signed in with this, so it stays." : undefined}
                  />
                )}
                <label className="flex flex-col gap-2 sm:col-span-2">
                  <span className="text-[0.8125rem] font-medium text-forest-900/70">Sector</span>
                  <select
                    value={a.profile.sector}
                    onChange={(e) => a.setProfile({ ...a.profile, sector: e.target.value })}
                    className="h-12 w-full min-w-0 rounded-xl border border-forest-900/15 bg-bone-100 px-4 text-[0.9375rem] text-forest-900"
                  >
                    <option value="">Select a sector</option>
                    {SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                {audience === "client" && <EntityFields profile={a.profile} onChange={a.setProfile} />}
                {/* Only the organisation being assessed has a logo on the report. */}
                {audience === "client" && (
                  <LogoField session={a.session} ensureSession={a.ensureSession} />
                )}
              </div>
              </div>
            </section>

            {/* --------------------------- stakeholders -------------------------- */}
            {audience === "client" && (
              <section id="stakeholders" className="mt-16 scroll-mt-36 lg:scroll-mt-24">
                <SectionHeading
                  index="01"
                  title="Stakeholders"
                  blurb="Invite the people who deal with you to rate you as well, so the report can set your view beside theirs."
                  meta={invitedCount > 0 ? `${invitedCount} invited` : "Optional"}
                  done={invitedCount > 0}
                  collapsed={Boolean(folded["stakeholders"])}
                  onToggle={() => toggle("stakeholders")}
                  bodyId="stakeholders-body"
                />
                <div id="stakeholders-body" hidden={Boolean(folded["stakeholders"])}>
                  <StakeholdersSection
                    session={a.session}
                    ensureSession={a.ensureSession}
                    onCount={setInvitedCount}
                    loginEmail={exitHref ? undefined : a.profile.email}
                  />
                </div>
              </section>
            )}

            {outCount > 0 && (
              <div className="mt-12 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-900/10 bg-bone-50 px-5 py-4">
                <p className="max-w-[56ch] text-[0.875rem] leading-relaxed text-forest-900/65">
                  {outCount} {outCount === 1 ? "question does" : "questions do"} not apply to you, given
                  your industry, footprint and materiality choice above, so{" "}
                  {outCount === 1 ? "it is" : "they are"} left out of your score.
                </p>
                <button
                  type="button"
                  onClick={() => setShowOut((v) => !v)}
                  aria-pressed={showOut}
                  className="inline-flex min-h-11 items-center rounded-full border border-forest-900/15 px-4 text-[0.8125rem] font-medium text-forest-900 transition-colors hover:bg-forest-900/5"
                >
                  {showOut ? "Hide them" : "Show them"}
                </button>
              </div>
            )}

            {/* ----------------------------- pillars ----------------------------- */}
            {shownSections.map((section, sectionIndex) => {
              const qs = a.questions.filter(
                (q) => q.section === section.id && (showOut || a.noteFor(q) === null),
              );
              const c = counts[section.id];
              return (
                <section
                  key={section.id}
                  id={section.id}
                  className="mt-16 scroll-mt-36 lg:scroll-mt-24"
                >
                  <SectionHeading
                    index={String(sectionIndex + 1 + (audience === "client" ? 1 : 0)).padStart(2, "0")}
                    title={section.title}
                    blurb={section.blurb}
                    meta={`${c.answered} of ${c.total} answered`}
                    done={c.answered === c.total}
                    collapsed={Boolean(folded[section.id])}
                    onToggle={() => toggle(section.id)}
                    bodyId={`${section.id}-body`}
                  />
                  <div id={`${section.id}-body`} hidden={Boolean(folded[section.id])}>
                  <ol className="mt-7 overflow-hidden rounded-card border border-forest-900/10 bg-bone-50">
                    {qs.map((question, i) => (
                      <QuestionRow
                        key={question.id}
                        question={question}
                        number={i + 1}
                        answer={a.answers[question.id]}
                        scopeNote={a.noteFor(question)}
                        onBase={(v) => a.setBase(question, v)}
                        onFollowUp={(v) => a.setFollowUp(question, v)}
                        onRef={(text) => a.setEvidenceRef(question, text)}
                        onFiles={(files) => a.setEvidenceFiles(question, files)}
                        getSession={async () => {
                          const s = a.session ?? (await a.ensureSession());
                          return s ? { id: s.id, token: s.token } : null;
                        }}
                        withEvidence={audience === "client"}
                        flagged={flagOpen && !isAnswered(a.answers[question.id])}
                      />
                    ))}
                  </ol>
                  </div>
                </section>
              );
            })}

            {/* ------------------------------ submit ----------------------------- */}
            <section className="mt-16 rounded-card border border-forest-900/10 bg-bone-50 p-6 sm:p-9">
              <h2 className="display text-2xl">
                {unanswered.length === 0 ? "That is everything" : "Ready when you are"}
              </h2>
              <p className="mt-3 max-w-[54ch] text-[0.9375rem] leading-relaxed text-forest-900/65">
                {unanswered.length === 0
                  ? "Every question has an answer. Submit and we will score it straight away."
                  : `${unanswered.length} ${
                      unanswered.length === 1 ? "question is" : "questions are"
                    } still open. You can submit without them, but each one counts as a no in the score.`}
              </p>

              {!profileComplete && (
                <p className="mt-5 rounded-2xl border border-clay-400/30 bg-clay-400/8 p-4 text-[0.875rem] text-clay-500">
                  Add your organisation, your name and a valid email in the first section
                  before submitting.
                </p>
              )}

              {error && (
                <p className="mt-5 rounded-2xl border border-clay-400/30 bg-clay-400/8 p-4 text-[0.875rem] text-clay-500">
                  {error}
                </p>
              )}

              {confirmingGaps && unanswered.length > 0 ? (
                <div className="mt-6 rounded-2xl border border-forest-900/12 bg-lime-50 p-5">
                  <p className="text-[0.9375rem] text-forest-900">
                    {unanswered.length}{" "}
                    {unanswered.length === 1 ? "question is" : "questions are"} unanswered
                    and will be scored as a no. Submit anyway?
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => void begin()}
                      disabled={submitting || loginStep === "saving" || !profileComplete}
                    >
                      {submitting || loginStep === "saving" ? "Saving..." : "Submit anyway"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="md"
                      onClick={() => {
                        setConfirmingGaps(false);
                        jumpToFirstOpen();
                      }}
                    >
                      Take me to them
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    size="lg"
                    arrow
                    onClick={attemptSubmit}
                    disabled={submitting || loginStep === "saving" || !profileComplete}
                  >
                    {submitting || loginStep === "saving" ? "Saving..." : "Submit and see my score"}
                  </Button>
                  {unanswered.length > 0 && (
                    <Button variant="ghost" size="lg" onClick={jumpToFirstOpen}>
                      Jump to the first open question
                    </Button>
                  )}
                </div>
              )}

              {audience === "client" && !signedIn && (
                <p className="mt-5 max-w-[54ch] text-[0.8125rem] leading-relaxed text-forest-900/55">
                  Next you log in with a short code sent to your email, so your score and answers
                  are kept in your account. Logging in does not lose anything you have entered.
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({
  index,
  title,
  blurb,
  meta,
  done,
  collapsed,
  onToggle,
  bodyId,
}: {
  index: string;
  title: string;
  blurb: string;
  meta?: string;
  /** Everything in the section is filled in, which is when folding it away makes sense. */
  done?: boolean;
  collapsed?: boolean;
  onToggle?: () => void;
  /** The id of what the toggle opens and closes. */
  bodyId?: string;
}) {
  return (
    <div className="border-t border-forest-900/12 pt-6">
      <div className="flex items-center justify-between gap-4">
        <span className="font-[family-name:var(--font-serif)] text-xl text-forest-900/30">
          {index}
        </span>
        <span className="flex items-center gap-3">
          {meta && (
            <span className="text-[0.8125rem] tabular-nums text-forest-900/45">{meta}</span>
          )}
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={!collapsed}
              aria-controls={bodyId}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] transition-colors motion-reduce:transition-none ${
                done && !collapsed
                  ? "bg-lime-500/25 text-forest-900 hover:bg-lime-500/40"
                  : "text-forest-900/60 hover:bg-forest-900/6"
              }`}
            >
              {done && !collapsed && (
                <svg aria-hidden viewBox="0 0 14 14" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="m2.5 7.3 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {collapsed ? "Expand" : done ? "Done, collapse" : "Collapse"}
              <svg
                aria-hidden
                viewBox="0 0 12 12"
                className={`h-3 w-3 transition-transform duration-200 motion-reduce:transition-none ${
                  collapsed ? "" : "rotate-180"
                }`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m3 4.5 3 3 3-3" />
              </svg>
            </button>
          )}
        </span>
      </div>
      <h2 className="display mt-2 text-[clamp(1.5rem,3vw,2.15rem)]">{title}</h2>
      <p className="mt-2.5 max-w-[56ch] text-[0.9375rem] leading-relaxed text-forest-900/60">
        {blurb}
      </p>
    </div>
  );
}

function ResumeBanner({
  at,
  answered,
  onKeep,
  onDismiss,
}: {
  at: string;
  answered: number;
  onKeep: () => void;
  onDismiss: () => void;
}) {
  const when = new Date(at);
  return (
    <div className="mt-8 flex flex-col gap-4 rounded-card border border-forest-900/12 bg-lime-50 p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[0.9375rem] text-forest-900/75">
        Picked up {answered} {answered === 1 ? "answer" : "answers"} you saved on{" "}
        {when.toLocaleDateString(undefined, { day: "numeric", month: "long" })}.
      </p>
      <div className="flex gap-2">
        <Button variant="primary" size="sm" onClick={onKeep}>
          Keep them
        </Button>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Start fresh
        </Button>
      </div>
    </div>
  );
}

const SELECT_CLASS =
  "h-12 w-full min-w-0 rounded-xl border border-forest-900/15 bg-bone-100 px-4 text-[0.9375rem] text-forest-900";

/**
 * What the assessment needs to know about the entity before it can read the
 * answers properly: where it reports, how far it operates, how it is weighed.
 * The country picked here is the one the respondent's roadmap opens on.
 */
function EntityFields({
  profile,
  onChange,
}: {
  profile: ReturnType<typeof useAssessment>["profile"];
  onChange: ReturnType<typeof useAssessment>["setProfile"];
}) {
  const set = (patch: Partial<typeof profile>) => onChange({ ...profile, ...patch });
  const multi = profile.footprint === "multi";
  const primary = roadmapFor(profile.country);
  const others = profile.additionalCountries ?? [];

  return (
    <>
      <label className="flex flex-col gap-2">
        <span className="text-[0.8125rem] font-medium text-forest-900/70">Country you report in</span>
        <select
          value={profile.country ?? ""}
          onChange={(e) =>
            set({
              country: e.target.value || undefined,
              additionalCountries: others.filter((c) => c !== e.target.value),
            })
          }
          className={SELECT_CLASS}
        >
          <option value="">Select a country</option>
          {ROADMAP.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.regulator})
            </option>
          ))}
        </select>
        {primary && (
          <span className="text-[0.75rem] leading-snug text-forest-900/55">{primary.timeline}</span>
        )}
      </label>

      <label className="flex flex-col gap-2">
        <span className="text-[0.8125rem] font-medium text-forest-900/70">Where you operate</span>
        <select
          value={profile.footprint ?? ""}
          onChange={(e) =>
            set({
              footprint: (e.target.value || undefined) as typeof profile.footprint,
              additionalCountries: e.target.value === "multi" ? others : [],
            })
          }
          className={SELECT_CLASS}
        >
          <option value="">Select one</option>
          {FOOTPRINT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      {multi && (
        <fieldset className="sm:col-span-2">
          <legend className="text-[0.8125rem] font-medium text-forest-900/70">
            Other countries you operate in
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {ROADMAP.filter((c) => c.code !== profile.country).map((c) => {
              const on = others.includes(c.code);
              return (
                <label
                  key={c.code}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-[0.875rem] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-forest-900 ${
                    on
                      ? "border-forest-900 bg-forest-900 text-bone-50"
                      : "border-forest-900/15 bg-bone-100 text-forest-900 hover:border-forest-900/40"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() =>
                      set({
                        additionalCountries: on
                          ? others.filter((x) => x !== c.code)
                          : [...others, c.code],
                      })
                    }
                  />
                  {c.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <label className="flex flex-col gap-2">
        <span className="text-[0.8125rem] font-medium text-forest-900/70">Industry (SASB)</span>
        <select
          value={profile.sasb ?? ""}
          onChange={(e) => set({ sasb: (e.target.value || undefined) as typeof profile.sasb })}
          className={SELECT_CLASS}
        >
          <option value="">Select an industry</option>
          {SASB_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-2">
        <span className="text-[0.8125rem] font-medium text-forest-900/70">How emissions are consolidated</span>
        <select
          value={profile.consolidation ?? ""}
          onChange={(e) =>
            set({ consolidation: (e.target.value || undefined) as typeof profile.consolidation })
          }
          className={SELECT_CLASS}
        >
          <option value="">Select an approach</option>
          {CONSOLIDATION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-2 sm:col-span-2">
        <span className="text-[0.8125rem] font-medium text-forest-900/70">How the assessment is weighed</span>
        <select
          value={profile.materiality ?? ""}
          onChange={(e) =>
            set({ materiality: (e.target.value || undefined) as typeof profile.materiality })
          }
          className={SELECT_CLASS}
        >
          <option value="">Select one</option>
          {MATERIALITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  autoComplete,
  readOnly,
  note,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  readOnly?: boolean;
  /** A line under the field, such as why it cannot be changed. */
  note?: string;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[0.8125rem] font-medium text-forest-900/70">
        {label}
        {required && <span className="text-clay-500"> *</span>}
      </span>
      <input
        type={type}
        value={value}
        required={required}
        placeholder={placeholder}
        autoComplete={autoComplete}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        className={`h-12 w-full min-w-0 rounded-xl border border-forest-900/15 px-4 text-[0.9375rem] text-forest-900 transition-colors focus:border-forest-900/40 ${
          readOnly ? "bg-forest-900/[0.04] text-forest-900/65" : "bg-bone-100"
        }`}
      />
      {note && <span className="text-[0.75rem] text-forest-900/50">{note}</span>}
    </label>
  );
}
