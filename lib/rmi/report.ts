import { baseResponse, followResponse, hasEvidence } from "./answers";
import { consolidateStakeholders } from "./consolidate";
import { humanize } from "./humanizer";
import { chat, OpenRouterError, type ChatMessage } from "./openrouter";
import { SECTIONS, questionsFor } from "./questions";
import { perceptionGap, scoreAssessment, type Answers } from "./scoring";
import { context, entityOf, readinessFor, type Context } from "./readiness";
import { bandFor, DEFAULT_SCORING } from "./scoring-settings";
import { openRouterConfig, recordCredits, scoringFor } from "./settings";
import type { Assessment, StakeholderResponse } from "./store";

/**
 * Builds the consolidated report through OpenRouter, in two passes.
 *
 * Pass one: a low-cost drafting model gets the scored result and the
 * answer-level detail, never a free hand. The structure below matches the
 * sample reports we publish, so the output drops straight onto letterhead.
 *
 * Pass two: the humaniser (humanizer.ts) edits the draft's prose. Every report
 * goes through it; there is no path that stores a draft that skipped it.
 *
 * Which models run, and the API key, come from the dashboard settings or the
 * environment (see settings.ts).
 */

function answerDigest(answers: Answers, audience: "client" | "stakeholder"): string {
  const questions = questionsFor(audience);
  return SECTIONS.map((section) => {
    const rows = questions
      .filter((q) => q.section === section.id)
      .map((q) => {
        const a = answers[q.id];
        const base = baseResponse(a) ?? "unanswered";
        const depth =
          (base === "yes" || base === "partial") && q.followUp ? (followResponse(a) ?? "unanswered") : "n/a";
        const proof = hasEvidence(a) ? " | proof logged" : "";
        return `- ${q.topic} | practice: ${base} | depth: ${depth}${proof} | ${q.ref}`.trim();
      })
      .join("\n");
    return `### ${section.title}\n${rows}`;
  }).join("\n\n");
}

function stakeholderDigest(responses: StakeholderResponse[]): string {
  if (responses.length === 0) {
    return "No stakeholder responses were returned. Say so plainly in the report and treat the self-assessment as unverified.";
  }
  // Majority view across the stakeholders, so the gap comparison is like for like.
  const consolidated = consolidateStakeholders(responses);

  const scored = scoreAssessment(consolidated, "stakeholder");
  const lines = scored.sections
    .map((s) => `- ${s.title}: ${Math.round(s.score)}/100 (${s.level})`)
    .join("\n");

  return [
    `${responses.length} stakeholder ${responses.length === 1 ? "response" : "responses"} received.`,
    `Relationships: ${responses.map((r) => r.relationship || "unspecified").join(", ")}.`,
    `Stakeholder consensus score: ${Math.round(scored.overall)}/100.`,
    lines,
  ].join("\n");
}

export type GeneratedReport = {
  markdown: string;
  /** The drafting model. */
  model: string;
  humanizerModel: string;
  humanized: true;
};

export type Message = ChatMessage;

/**
 * Exported so the prompt can be inspected and exercised without spending a
 * call, and so the wording lives in one place.
 */
export function buildMessages(
  assessment: Assessment,
  stakeholders: StakeholderResponse[],
  ctx: Context = context(entityOf(assessment.workspace), DEFAULT_SCORING),
): Message[] {
  const scored = scoreAssessment(assessment.answers, "client", ctx);
  const ready = readinessFor(assessment.answers, "client", ctx);
  const readyBand = bandFor(ready.totals.combined / 100, ctx.settings) ?? "Baseline";
  const readinessNote = [
    `Combined readiness across all in-scope domains: ${Math.round(ready.totals.combined)}/100, band ${readyBand}.`,
    ...ready.domains
      .filter((d) => d.kind === "ifrs" && d.inScope > 0)
      .map((d) => `${d.title}: ${d.readiness === null ? "n/a" : Math.round(d.readiness)}/100 (${d.answered} of ${d.inScope} answered)`),
    ...ready.gaps.slice(0, 5).map((g) => `Top gap: ${g.topic} (${g.ref}), ${g.points} points`),
    `Evidence logged for ${ready.evidence.reduce((a, e) => a + e.withEvidence, 0)} of ${ready.evidence.reduce((a, e) => a + e.affirmed, 0)} affirmative answers.`,
  ].join("\n");

  let gapNote = "";
  if (stakeholders.length > 0) {
    const theirs = scoreAssessment(consolidateStakeholders(stakeholders), "stakeholder", ctx);
    gapNote = perceptionGap(scored, theirs)
      .map(
        (g) =>
          `- ${g.title}: self ${Math.round(
            scored.sections.find((s) => s.id === g.section)?.score ?? 0,
          )}, stakeholders ${Math.round(
            theirs.sections.find((s) => s.id === g.section)?.score ?? 0,
          )}, gap ${g.delta > 0 ? "+" : ""}${g.delta}`,
      )
      .join("\n");
  }

  const system = [
    "You write sustainability assessment reports for Rejuvenate Responsibly, an ESG and CSR advisory firm in Nairobi.",
    "You are given a scored self-assessment and, where available, the stakeholder view. Write the report from that evidence only. Never invent a figure, a project, a partner or a certification that is not in the data.",
    "Where the evidence is thin, say so. A short honest report beats a padded one.",
    "House style: plain British English. No em dashes, no en dashes, no curly quotes, no emoji, no bold-header bullet lists.",
    "Do not open sentences with Additionally or Moreover. Do not call anything pivotal, vibrant, robust, holistic or a testament. Never use the word journey. Do not write 'not just X but Y'. Avoid forcing points into groups of three.",
    "Do not tack participle clauses onto sentences to add weight: no 'indicating that', 'reflecting a', 'highlighting the', 'underscoring its'. State the finding, then stop.",
    "Use 'is' and 'has' rather than 'serves as' and 'boasts'. Sentence case for headings.",
    "Do not address the reader as an assistant would. No preamble, no sign-off offering further help. Output the report and nothing else.",
  ].join(" ");

  const user = `Write the consolidated report in Markdown, using exactly this structure:

# ${assessment.profile.organisation}: ${new Date().getFullYear()} Sustainability Impact Report

### A subtitle of six words or fewer

## 1. Executive summary
Two or three short paragraphs. State the overall score and tier in the body. Say what the organisation is clearly good at and where it is exposed.

## 2. Pillar I: Governance and ethics
A one line framing, then a markdown table with the columns: Assessment metric | Performance level | KPI or disclosure. Four rows, drawn from the strongest and weakest governance topics in the data. Performance level is one of Emerging, Adequate, Strategic, Excellent. Then a short "Management approach" paragraph.

## 3. Pillar II: Economic viability
Same shape as above.

## 4. Pillar III: Environmental stewardship
Same shape as above.

## 5. Pillar IV: Social responsibility
Same shape as above.

## 6. Gap analysis and strategic roadmap
Three numbered gaps, heaviest first, each with what it is and what to do about it. Then one opportunity specific to this organisation's sector.

## 7. Conclusion and commitment
One paragraph. Then a short "Next steps" list of two phases.

---
Report generated by: Rejuvenate Responsibly Strategy Consultants
Framework: NSE Kenya ESG Disclosure Manual and GRI Standards
Assessment reference: ${assessment.id}

Here is the evidence.

ORGANISATION
Name: ${assessment.profile.organisation}
Sector: ${assessment.profile.sector || "not given"}
Completed by: ${assessment.profile.contactName}, ${assessment.profile.role || "role not given"}

SCORES
Overall: ${Math.round(scored.overall)}/100, ${scored.tier.name} tier (${scored.tier.level})
Coverage (practice exists): ${Math.round(scored.coverage)}/100
Depth (evidence behind it): ${Math.round(scored.depth)}/100
${scored.sections.map((s) => `${s.title}: ${Math.round(s.score)}/100, ${s.level}`).join("\n")}

HEAVIEST GAPS (answered no, ranked by weight)
${scored.gaps.slice(0, 10).map((g) => `- ${g.topic}: ${g.question}`).join("\n") || "- none"}

PRACTICES WITHOUT EVIDENCE (answered yes, follow-up no)
${scored.nearMisses.slice(0, 10).map((g) => `- ${g.topic}: ${g.followUp}`).join("\n") || "- none"}

IFRS S1/S2 READINESS (East African module, answers outside the four pillars)
${readinessNote}

STAKEHOLDER VIEW
${stakeholderDigest(stakeholders)}
${gapNote ? `\nPERCEPTION GAP BY PILLAR\n${gapNote}` : ""}

FULL ANSWER DETAIL
${answerDigest(assessment.answers, "client")}`;

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export async function generateReport(
  assessment: Assessment,
  stakeholders: StakeholderResponse[],
): Promise<GeneratedReport> {
  // The key is the company's own or the installation's, depending on how the
  // super admin has set the company up, so ask for it by company.
  const config = await openRouterConfig(assessment.companyId);
  if (!config.apiKey) throw new Error("No OpenRouter API key is configured.");

  let edited: string;
  try {
    const draft = scrub(
      await chat({
        apiKey: config.apiKey,
        model: config.draftModel,
        messages: buildMessages(
          assessment,
          stakeholders,
          context(entityOf(assessment.workspace), await scoringFor(assessment.companyId)),
        ),
        temperature: 0.4,
      }),
    );

    edited = await humanize(draft, {
      apiKey: config.apiKey,
      model: config.humanizerModel,
    });
  } catch (error) {
    // Out of credit is something the dashboard should say out loud, so it is
    // written down on whichever row owns the key before the error goes on.
    if (error instanceof OpenRouterError && error.creditsOut) {
      await recordCredits(assessment.companyId, true);
    }
    throw error;
  }
  await recordCredits(assessment.companyId, false);

  return {
    markdown: scrub(edited),
    model: config.draftModel,
    humanizerModel: config.humanizerModel,
    humanized: true,
  };
}

/**
 * Last line of defence against the tells the prompt already asks it to avoid.
 * Asking nicely gets most of the way; these are the ones that still come back,
 * so they get rewritten rather than requested. Every substitution below keeps
 * the same grammatical role, so nothing it touches can end up malformed.
 */
const PHRASES: [RegExp, string][] = [
  [/\bsustainability journey\b/gi, "sustainability programme"],
  [/\b(its|their|the|this|your|our) journey\b/gi, "$1 progress"],
  [/\bjourney toward(s)?\b/gi, "progress toward$1"],
  [/\bindicating\b/g, "showing"],
  [/\bIndicating\b/g, "Showing"],
  [/\bunderscoring\b/gi, "showing"],
  [/\bhighlighting\b/gi, "showing"],
  [/\bshowcasing\b/gi, "showing"],
  [/\breflecting a\b/gi, "showing a"],
  [/\breflecting the\b/gi, "showing the"],
];

function scrub(text: string): string {
  let out = text
    .replace(/—/g, ", ")
    .replace(/–/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[…]/g, "...")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}️]/gu, "")
    .replace(/[ \t]+$/gm, "")
    .trim();

  for (const [pattern, replacement] of PHRASES) out = out.replace(pattern, replacement);
  return out;
}
