import { NextResponse } from "next/server";
import {
  clearAnswers,
  companyBySlug,
  createAssessment,
  getAssessment,
  normaliseCode,
  setWorkspace,
  updateAssessment,
  type Profile,
} from "@/lib/rmi/store";
import { assessmentAccessEmail, send } from "@/lib/rmi/mailer";
import { dashboardUrl, siteUrl } from "@/lib/rmi/urls";
import { cleanAnswer } from "@/lib/rmi/answers";
import { ownFiles } from "@/lib/rmi/evidence";
import { CLIENT_QUESTIONS } from "@/lib/rmi/questions";
import { context, entityOf } from "@/lib/rmi/readiness";
import { scoreAssessment, type Answers } from "@/lib/rmi/scoring";
import { scoringFor } from "@/lib/rmi/settings";
import { cleanWorkspace, type Workspace } from "@/lib/rmi/workspace";

export const runtime = "nodejs";

const CLIENT_IDS = new Set(CLIENT_QUESTIONS.map((q) => q.id));

/** Only known questions, only the fields an answer can hold, and only this assessment's own files. */
function cleanAnswers(input: unknown, assessmentId: string): Answers {
  const out: Answers = {};
  if (!input || typeof input !== "object") return out;
  for (const [qid, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!CLIENT_IDS.has(qid)) continue;
    const a = cleanAnswer(raw);
    if (!a) continue;
    if (a.evidence) {
      const own = ownFiles(a.evidence, assessmentId);
      if (own.length) a.evidence = own;
      else delete a.evidence;
    }
    out[qid] = a;
  }
  return out;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** What was typed, trimmed and kept to digits, spaces and the usual separators. */
const cleanPhone = (v: unknown): string =>
  typeof v === "string" ? v.replace(/[^\d+\s()-]/g, "").trim().slice(0, 24) : "";

const ENTITY_KEYS = [
  "country",
  "footprint",
  "additionalCountries",
  "materiality",
  "sasb",
  "consolidation",
] as const;

/**
 * The entity details (country, footprint, materiality, industry, GHG approach)
 * travel with the profile from the form but live in the assessment's workspace,
 * next to the country the respondent's dashboard already reads.
 */
function entityFrom(source: unknown): Workspace {
  if (!source || typeof source !== "object") return {};
  const raw = source as Record<string, unknown>;
  return cleanWorkspace(Object.fromEntries(ENTITY_KEYS.map((k) => [k, raw[k]])));
}

/** Writes entity details without disturbing the climate or CBK figures already there. */
async function saveEntity(id: string, token: string, source: unknown) {
  const entity = entityFrom(source);
  if (Object.keys(entity).length === 0) return;
  const current = await getAssessment(id, token);
  if (!current) return;
  const merged: Workspace = { ...(current.workspace ?? {}), ...entity };
  // Other countries only make sense for a group, and never repeat the main one.
  merged.additionalCountries =
    merged.footprint === "single"
      ? []
      : (merged.additionalCountries ?? []).filter((c) => c !== merged.country);
  await setWorkspace(id, token, merged);
}

function publicView(a: NonNullable<Awaited<ReturnType<typeof getAssessment>>>) {
  return {
    id: a.id,
    token: a.token,
    status: a.status,
    profile: { ...a.profile, ...entityFrom(a.workspace) },
    answers: a.answers,
    score: a.score,
    payment: { status: a.payment.status, tier: a.payment.tier },
    shares: a.shares.map((s) => ({
      name: s.name,
      email: s.email,
      relationship: s.relationship,
      respondedAt: s.respondedAt,
    })),
    hasReport: Boolean(a.report),
    /** An admin has authorised it, so the client may read and download it. */
    reportReleased: Boolean(a.report?.sentAt),
    resumeUrl: `${siteUrl()}/rmi/assessment?id=${a.id}&t=${a.token}`,
  };
}

/** Resume: GET /api/rmi/assessment?id=RMI-XXXX&t=token */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const token = url.searchParams.get("t");
  if (!id) return NextResponse.json({ error: "Give us an assessment ID." }, { status: 400 });

  const found = await getAssessment(normaliseCode(id), token ?? undefined);
  if (!found) {
    return NextResponse.json(
      { error: "We could not find an assessment with that ID and link." },
      { status: 404 },
    );
  }
  return NextResponse.json(publicView(found));
}

/**
 * Which company this assessment belongs to.
 *
 * Each firm hands out its own link, `?c=<slug>`, and the slug on the link is
 * what attributes the work. An unknown or closed company falls back to the
 * installation's own, because a mistyped link should still take the submission
 * rather than lose it.
 */
async function companyFor(url: URL): Promise<string> {
  const slug = url.searchParams.get("c")?.trim().toLowerCase();
  if (!slug) return "default";
  const company = await companyBySlug(slug);
  if (!company || !company.active) {
    console.warn(`[rmi:assessment] no open company for the link slug ${slug}`);
    return "default";
  }
  return company.id;
}

/** Start a new assessment, and email the person their ID. */
export async function POST(request: Request) {
  let body: { profile?: Profile };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  const profile = body.profile;
  if (!profile?.email || !EMAIL.test(profile.email) || !profile.organisation?.trim()) {
    return NextResponse.json(
      { error: "An organisation and a valid email address are required." },
      { status: 422 },
    );
  }

  const created = await createAssessment(
    {
      organisation: profile.organisation.trim(),
      contactName: profile.contactName?.trim() ?? "",
      email: profile.email.trim().toLowerCase(),
      role: profile.role?.trim() ?? "",
      sector: profile.sector?.trim() ?? "",
      phone: cleanPhone(profile.phone),
    },
    await companyFor(new URL(request.url)),
  );

  await saveEntity(created.id, created.token, profile).catch((err) =>
    console.error("[rmi:assessment] could not save the entity profile", err),
  );

  const resumeUrl = `${siteUrl()}/rmi/assessment?id=${created.id}&t=${created.token}`;
  const delivery = await send({
    kind: "assessment",
    to: created.profile.email,
    ...assessmentAccessEmail({
      organisation: created.profile.organisation,
      code: created.id,
      link: resumeUrl,
      dashboardLink: dashboardUrl(created.id, created.token),
    }),
  }).catch(() => ({ ok: false, queued: false }));

  return NextResponse.json({ ...publicView(created), emailed: delivery.queued }, { status: 201 });
}

/** Autosave, and finalise on submit. */
export async function PATCH(request: Request) {
  let body: {
    id?: string;
    token?: string;
    profile?: Profile;
    answers?: Answers;
    submit?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  if (!body.id || !body.token) {
    return NextResponse.json({ error: "Missing assessment ID or link." }, { status: 400 });
  }

  const code = normaliseCode(body.id);
  const existing = await getAssessment(code, body.token);
  if (!existing) {
    return NextResponse.json({ error: "That assessment link is not valid." }, { status: 404 });
  }

  // The profile is only taken once it is a usable one, with the email in the
  // form the account lookup compares against. A half typed address is left for
  // the next autosave.
  const profile =
    body.profile?.email && EMAIL.test(body.profile.email.trim())
      ? {
          organisation: body.profile.organisation?.trim() ?? existing.profile.organisation,
          contactName: body.profile.contactName?.trim() ?? "",
          email: body.profile.email.trim().toLowerCase(),
          role: body.profile.role?.trim() ?? "",
          sector: body.profile.sector?.trim() ?? "",
          phone: cleanPhone(body.profile.phone),
        }
      : null;

  if (profile && body.profile) {
    await saveEntity(code, body.token, body.profile).catch((err) =>
      console.error("[rmi:assessment] could not save the entity profile", err),
    );
  }

  // The score is worked out here from the stored answers. Whatever score the
  // browser worked out for its own results page is not what gets recorded, so
  // what the admin and the report see cannot be edited from the client.
  const answers = body.answers ? cleanAnswers(body.answers, code) : existing.answers;
  const rescore = body.submit === true || (Boolean(body.answers) && existing.status === "submitted");
  // What is in scope, and the multiplier, come from the entity profile and the company's scoring settings.
  const entity = { ...(existing.workspace ?? {}), ...(body.profile ? entityFrom(body.profile) : {}) };
  const scored = rescore
    ? scoreAssessment(answers, "client", context(entityOf(entity), await scoringFor(existing.companyId)))
    : null;

  const updated = await updateAssessment(code, body.token, {
    ...(profile ? { profile } : {}),
    ...(body.answers ? { answers } : {}),
    ...(scored
      ? {
          score: {
            overall: scored.overall,
            coverage: scored.coverage,
            depth: scored.depth,
            tier: scored.tier.name,
            sections: scored.sections.map((s) => ({ id: s.id, score: s.score })),
          },
        }
      : {}),
    ...(body.submit
      ? { status: "submitted" as const, submittedAt: new Date().toISOString() }
      : {}),
  });

  if (!updated) {
    return NextResponse.json({ error: "That assessment link is not valid." }, { status: 404 });
  }
  return NextResponse.json(publicView(updated));
}

/** Clear every answer on an assessment, keeping the ID alive. */
export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const token = url.searchParams.get("t");
  if (!id || !token) {
    return NextResponse.json({ error: "Missing assessment ID or link." }, { status: 400 });
  }

  const done = await clearAnswers(normaliseCode(id), token);
  if (!done) {
    return NextResponse.json({ error: "That assessment link is not valid." }, { status: 404 });
  }
  return NextResponse.json({ cleared: true });
}
