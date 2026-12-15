import "server-only";

import type { PoolClient } from "pg";
import { PG_FOREIGN_KEY_VIOLATION, PG_UNIQUE_VIOLATION, pgCode, query, transaction } from "./pg";
import {
  UUID,
  assessmentRow,
  reportRow,
  shareRow,
  toAssessment,
  toCompany,
  toResponse,
  toShare,
  toTemplate,
  type AssessmentRow,
  type CompanyRow,
  type ResponseRow,
  type ShareRow,
  type TemplateRow,
} from "./store-rows";
import { newSecret, shortCode } from "./store-types";
import type { Answers } from "./scoring";
import type {
  Assessment,
  Company,
  InviteDelivery,
  Payment,
  Profile,
  Report,
  ReportTemplate,
  ScoreSummary,
  Share,
  StakeholderResponse,
  StoredSettings,
} from "./store-types";
import type { StorageStatus } from "./store-supabase";
import type { Workspace } from "./workspace";

/**
 * Neon (plain Postgres) backed storage. Same function names and signatures as
 * store-file.ts and store-supabase.ts, so nothing outside store.ts knows which
 * one is live. The tables are the ones in neon/0001_rate_my_impact.sql.
 *
 * Access control is the application's, as it already is for the Supabase
 * service role: every route checks who is asking before it gets here.
 */

export class StorageError extends Error {}

const STALE_HINT =
  " The database is missing part of neon/0001_rate_my_impact.sql; run it against the Neon database.";

function fail(op: string, err: unknown): never {
  const code = pgCode(err);
  const message = err instanceof Error ? err.message : String(err);
  const stale = code === "42703" || code === "42P01" || /does not exist|invalid input value for enum/i.test(message);
  throw new StorageError(`Neon ${op} failed: ${message}.${stale ? STALE_HINT : ""}`);
}

/** Run one statement, turning a driver error into a StorageError. */
async function run<T extends Record<string, unknown> = Record<string, unknown>>(
  op: string,
  text: string,
  params: unknown[] = [],
  client?: PoolClient,
): Promise<{ rows: T[]; rowCount: number }> {
  try {
    if (client) {
      const r = await client.query(text, params as never[]);
      return { rows: r.rows as T[], rowCount: r.rowCount ?? r.rows.length };
    }
    return await query<T>(text, params);
  } catch (err) {
    fail(op, err);
  }
}

/* -------------------------------------------------------------------------- */
/* small SQL builders                                                         */
/* -------------------------------------------------------------------------- */

const JSON_COLUMNS = new Set(["answers", "score", "workspace", "data"]);

const value = (col: string, v: unknown) =>
  JSON_COLUMNS.has(col) && v !== null && v !== undefined ? JSON.stringify(v) : (v ?? null);

function insertSql(table: string, row: Record<string, unknown>, tail = "") {
  const cols = Object.keys(row);
  return {
    text: `insert into ${table} (${cols.join(", ")}) values (${cols
      .map((_, i) => `$${i + 1}`)
      .join(", ")}) ${tail}`,
    values: cols.map((c) => value(c, row[c])),
  };
}

function upsertSql(table: string, row: Record<string, unknown>, conflict: string, tail = "returning *") {
  const cols = Object.keys(row);
  const updates = cols.filter((c) => c !== conflict).map((c) => `${c} = excluded.${c}`);
  return insertSql(
    table,
    row,
    `on conflict (${conflict}) do update set ${updates.join(", ")} ${tail}`,
  );
}

/** `update table set ... where <where>`, with the where clause's own params appended. */
function updateSql(
  table: string,
  row: Record<string, unknown>,
  where: string,
  whereValues: unknown[],
  tail = "",
) {
  const cols = Object.keys(row);
  const offset = cols.length;
  const shifted = where.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + offset}`);
  return {
    text: `update ${table} set ${cols.map((c, i) => `${c} = $${i + 1}`).join(", ")} where ${shifted} ${tail}`,
    values: [...cols.map((c) => value(c, row[c])), ...whereValues],
  };
}

/* -------------------------------------------------------------------------- */
/* assessments                                                                */
/* -------------------------------------------------------------------------- */

/** An assessment with its invitations and report nested, the shape toAssessment reads. */
const ASSESSMENT_SELECT = `
  select a.*,
    coalesce((select json_agg(s) from rmi_shares s where s.assessment_id = a.id), '[]'::json) as rmi_shares,
    (select row_to_json(r) from rmi_reports r where r.assessment_id = a.id) as rmi_reports
  from rmi_assessments a`;

async function one(op: string, where: string, params: unknown[]): Promise<Assessment | undefined> {
  const { rows } = await run<AssessmentRow & Record<string, unknown>>(
    op,
    `${ASSESSMENT_SELECT} where ${where} limit 1`,
    params,
  );
  return rows[0] ? toAssessment(rows[0] as AssessmentRow) : undefined;
}

export async function createAssessment(
  profile: Profile,
  companyId = "default",
): Promise<Assessment> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const id = shortCode();
    try {
      await query(
        `insert into rmi_assessments (id, company_id, token, organisation, contact_name, email, role, sector, phone)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          id,
          companyId,
          newSecret(),
          profile.organisation,
          profile.contactName,
          profile.email,
          profile.role,
          profile.sector,
          profile.phone ?? "",
        ],
      );
      const created = await getAssessment(id);
      if (created) return created;
    } catch (err) {
      if (pgCode(err) !== PG_UNIQUE_VIOLATION) fail("create assessment", err);
      // Reference already taken: draw another.
    }
  }
  throw new StorageError("Could not find a free assessment reference.");
}

export async function getAssessment(id: string, token?: string): Promise<Assessment | undefined> {
  return token === undefined
    ? one("read assessment", "a.id = $1", [id])
    : one("read assessment", "a.id = $1 and a.token = $2", [id, token]);
}

export async function updateAssessment(
  id: string,
  token: string,
  patch: Partial<Pick<Assessment, "profile" | "answers" | "score" | "status" | "submittedAt">>,
): Promise<Assessment | undefined> {
  const row: Record<string, unknown> = {};
  if (patch.profile) {
    row.organisation = patch.profile.organisation;
    row.contact_name = patch.profile.contactName;
    row.email = patch.profile.email;
    row.role = patch.profile.role;
    row.sector = patch.profile.sector;
    row.phone = patch.profile.phone ?? "";
  }
  if (patch.answers) row.answers = patch.answers;
  if (patch.score !== undefined) row.score = patch.score;
  if (patch.status) row.status = patch.status;
  if (patch.submittedAt !== undefined) row.submitted_at = patch.submittedAt;

  if (Object.keys(row).length === 0) return getAssessment(id, token);

  const q = updateSql("rmi_assessments", row, "id = $1 and token = $2", [id, token], "returning id");
  const { rowCount } = await run("update assessment", q.text, q.values);
  return rowCount === 0 ? undefined : getAssessment(id, token);
}

export async function clearAnswers(id: string, token: string): Promise<boolean> {
  const { rowCount } = await run(
    "clear answers",
    `update rmi_assessments
        set answers = '{}'::jsonb, score = null, status = 'draft', submitted_at = null
      where id = $1 and token = $2`,
    [id, token],
  );
  if (rowCount === 0) return false;
  await run("clear report", "delete from rmi_reports where assessment_id = $1", [id]);
  return true;
}

/**
 * Replaces the respondent's dashboard workspace. Needs the `workspace` column,
 * which neon/0001 creates.
 */
export async function setWorkspace(
  id: string,
  token: string,
  workspace: Workspace,
): Promise<Assessment | undefined> {
  const { rowCount } = await run(
    "save workspace",
    `update rmi_assessments set workspace = $3::jsonb where id = $1 and token = $2`,
    [id, token, JSON.stringify({ ...workspace, updatedAt: new Date().toISOString() })],
  );
  return rowCount === 0 ? undefined : getAssessment(id, token);
}

export async function setPayment(
  id: string,
  patch: Partial<Payment>,
): Promise<Assessment | undefined> {
  const now = new Date().toISOString();
  const row: Record<string, unknown> = { payment_updated_at: now };
  if (patch.status !== undefined) row.payment_status = patch.status;
  if (patch.tier !== undefined) row.payment_tier = patch.tier;
  if (patch.amount !== undefined) row.payment_amount = patch.amount;
  if (patch.currency !== undefined) row.payment_currency = patch.currency;
  if (patch.merchantReference !== undefined) row.merchant_reference = patch.merchantReference;
  if (patch.orderTrackingId !== undefined) row.order_tracking_id = patch.orderTrackingId;
  if (patch.method !== undefined) row.payment_method = patch.method;

  const q = updateSql("rmi_assessments", row, "id = $1", [id], "returning id");
  let text = q.text;
  const values = q.values;
  if (patch.status === "paid") {
    // The gateway can confirm the same payment more than once; keep the first.
    values.push(now);
    text = text.replace(" where ", `, paid_at = coalesce(paid_at, $${values.length}) where `);
  }
  const { rowCount } = await run("update payment", text, values);
  return rowCount === 0 ? undefined : getAssessment(id);
}

export async function findByMerchantReference(
  reference: string,
): Promise<Assessment | undefined> {
  return one("find payment", "a.merchant_reference = $1", [reference]);
}

/* -------------------------------------------------------------------------- */
/* reports                                                                    */
/* -------------------------------------------------------------------------- */

export async function setReport(id: string, report: Report): Promise<Assessment | undefined> {
  const q = upsertSql("rmi_reports", reportRow(id, report), "assessment_id", "returning assessment_id");
  try {
    await query(q.text, q.values);
  } catch (err) {
    if (pgCode(err) === PG_FOREIGN_KEY_VIOLATION) return undefined;
    fail("save report", err);
  }
  return getAssessment(id);
}

export async function editReport(
  id: string,
  markdown: string,
  editedBy: string,
  editedById?: string,
): Promise<Assessment | undefined> {
  const now = new Date().toISOString();
  const by = editedById && UUID.test(editedById) ? editedById : null;

  // generated_markdown is deliberately not touched: it is the original.
  const { rowCount } = await run(
    "edit report",
    `update rmi_reports
        set markdown = $1, status = 'issued', edited_at = $2, edited_by = $3,
            edited_by_email = $4, issued_at = $2, issued_by = $3
      where assessment_id = $5`,
    [markdown, now, by, editedBy, id],
  );
  return rowCount === 0 ? undefined : getAssessment(id);
}

export async function markReportSent(
  id: string,
  by: string,
  outstanding: number,
): Promise<Assessment | undefined> {
  const { rowCount } = await run(
    "mark report sent",
    `update rmi_reports set sent_at = $1, sent_by = $2, sent_outstanding = $3 where assessment_id = $4`,
    [new Date().toISOString(), by, outstanding, id],
  );
  return rowCount === 0 ? undefined : getAssessment(id);
}

export async function setReportPdf(
  id: string,
  pdf: { path: string; size: number; templateVersion?: number },
): Promise<Assessment | undefined> {
  const { rowCount } = await run(
    "save report pdf",
    `update rmi_reports
        set pdf_path = $1, pdf_size = $2, pdf_at = $3, template_version = $4
      where assessment_id = $5`,
    [pdf.path, pdf.size, new Date().toISOString(), pdf.templateVersion ?? null, id],
  );
  return rowCount === 0 ? undefined : getAssessment(id);
}

export async function setClientLogo(
  id: string,
  token: string,
  logoPath: string | null,
): Promise<Assessment | undefined> {
  const { rowCount } = await run(
    "save client logo",
    `update rmi_assessments set client_logo = $3, updated_at = $4 where id = $1 and token = $2`,
    [id, token, logoPath, new Date().toISOString()],
  );
  return rowCount === 0 ? undefined : getAssessment(id);
}

/* -------------------------------------------------------------------------- */
/* companies                                                                  */
/* -------------------------------------------------------------------------- */

export async function listCompanies(): Promise<Company[]> {
  const { rows } = await run<CompanyRow & Record<string, unknown>>(
    "read companies",
    "select * from rmi_companies order by is_default desc, name asc",
  );
  return rows.map((r) => toCompany(r as CompanyRow));
}

export async function createCompany(input: {
  id: string;
  slug: string;
  name: string;
  createdBy: string;
}): Promise<Company | undefined> {
  try {
    const { rows } = await query<CompanyRow & Record<string, unknown>>(
      `insert into rmi_companies (id, slug, name, created_by) values ($1, $2, $3, $4) returning *`,
      [input.id, input.slug, input.name, input.createdBy],
    );
    return toCompany(rows[0] as CompanyRow);
  } catch (err) {
    // A taken id or slug is the caller's problem to report, not a failure here.
    if (pgCode(err) === PG_UNIQUE_VIOLATION) return undefined;
    fail("create company", err);
  }
}

export async function updateCompany(
  id: string,
  patch: { name?: string; slug?: string; active?: boolean },
): Promise<Company | undefined> {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.slug !== undefined) row.slug = patch.slug;
  if (patch.active !== undefined) row.active = patch.active;
  if (Object.keys(row).length === 0) return companyById(id);

  const q = updateSql("rmi_companies", row, "id = $1", [id], "returning *");
  try {
    const { rows } = await query<CompanyRow & Record<string, unknown>>(q.text, q.values);
    return rows[0] ? toCompany(rows[0] as CompanyRow) : undefined;
  } catch (err) {
    if (pgCode(err) === PG_UNIQUE_VIOLATION) return undefined;
    fail("update company", err);
  }
}

export async function companyById(id: string): Promise<Company | undefined> {
  const { rows } = await run<CompanyRow & Record<string, unknown>>(
    "read company",
    "select * from rmi_companies where id = $1",
    [id],
  );
  return rows[0] ? toCompany(rows[0] as CompanyRow) : undefined;
}

export async function companyBySlug(slug: string): Promise<Company | undefined> {
  const { rows } = await run<CompanyRow & Record<string, unknown>>(
    "read company",
    "select * from rmi_companies where slug = $1",
    [slug],
  );
  return rows[0] ? toCompany(rows[0] as CompanyRow) : undefined;
}

/* -------------------------------------------------------------------------- */
/* the report template                                                        */
/* -------------------------------------------------------------------------- */

export async function readTemplate(companyId = "default"): Promise<ReportTemplate> {
  const { rows } = await run<TemplateRow & Record<string, unknown>>(
    "read report template",
    "select * from rmi_report_templates where id = $1",
    [companyId],
  );
  return toTemplate((rows[0] as TemplateRow | undefined) ?? null);
}

export async function saveTemplateDraft(
  html: string,
  doc: string | null,
  by: string,
  companyId = "default",
): Promise<ReportTemplate> {
  const q = upsertSql(
    "rmi_report_templates",
    {
      id: companyId,
      draft_html: html,
      draft_doc: doc,
      draft_updated_at: new Date().toISOString(),
      draft_updated_by: by,
    },
    "id",
    "",
  );
  await run("save report template draft", q.text, q.values);
  return readTemplate(companyId);
}

/** Move the draft into place as the live template and bump the version. */
export async function publishTemplate(
  by: string,
  companyId = "default",
): Promise<ReportTemplate | undefined> {
  const current = await readTemplate(companyId);
  if (!current.draft) return undefined;

  await run(
    "publish report template",
    `update rmi_report_templates
        set published_html = $1, published_doc = $2, published_at = $3, published_by = $4, version = $5
      where id = $6`,
    [
      current.draft.html,
      current.draft.doc ?? null,
      new Date().toISOString(),
      by,
      current.version + 1,
      companyId,
    ],
  );
  return readTemplate(companyId);
}

/** Throw the draft away. What is published keeps serving reports. */
export async function discardTemplateDraft(companyId = "default"): Promise<ReportTemplate> {
  await run(
    "discard report template draft",
    `update rmi_report_templates
        set draft_html = null, draft_doc = null, draft_updated_at = null, draft_updated_by = null
      where id = $1`,
    [companyId],
  );
  return readTemplate(companyId);
}

/* -------------------------------------------------------------------------- */
/* sharing                                                                    */
/* -------------------------------------------------------------------------- */

export async function addShares(
  id: string,
  token: string,
  people: { name: string; email: string; relationship: string }[],
): Promise<Share[] | undefined> {
  const found = await getAssessment(id, token);
  if (!found) return undefined;

  const existing = new Set(found.shares.map((s) => s.email.toLowerCase()));
  const base = Date.now();
  const rows: ReturnType<typeof shareRow>[] = [];

  for (const person of people) {
    const email = person.email.trim().toLowerCase();
    if (existing.has(email)) continue;
    existing.add(email);
    rows.push(
      shareRow(id, {
        id: crypto.randomUUID(),
        name: person.name.trim(),
        email,
        relationship: person.relationship.trim(),
        token: newSecret(),
        // A millisecond apart, so the order they were entered in is the order
        // they come back in (the table has no sequence column).
        invitedAt: new Date(base + rows.length).toISOString(),
        respondedAt: null,
      }),
    );
  }
  if (rows.length === 0) return [];

  const added: Share[] = [];
  await transaction(async (client) => {
    for (const row of rows) {
      const q = insertSql("rmi_shares", row, "on conflict (assessment_id, email) do nothing returning *");
      const { rows: out } = await run("add shares", q.text, q.values, client);
      if (out[0]) added.push(toShare(out[0] as ShareRow));
    }
  });
  return added;
}

export async function recordDeliveries(
  id: string,
  results: { token: string; delivery: InviteDelivery }[],
): Promise<void> {
  await Promise.all(
    results.map((r) =>
      run(
        "record delivery",
        `update rmi_shares
            set delivery_status = $3, delivery_error = $4, delivery_at = $5
          where assessment_id = $1 and token = $2`,
        [id, r.token, r.delivery.status, r.delivery.error ?? null, r.delivery.at],
      ),
    ),
  );
}

export async function markSharesNotified(
  id: string,
  tokens: string[],
  by: string,
): Promise<void> {
  if (tokens.length === 0) return;
  await run(
    "mark notified",
    `update rmi_shares set notified_at = $3, notified_by = $4
      where assessment_id = $1 and token = any($2::text[])`,
    [id, tokens, new Date().toISOString(), by],
  );
}

export async function findShare(
  token: string,
): Promise<{ assessment: Assessment; share: Share } | undefined> {
  const { rows } = await run<{ assessment_id: string }>(
    "find share",
    "select assessment_id from rmi_shares where token = $1",
    [token],
  );
  if (!rows[0]) return undefined;

  const assessment = await getAssessment(rows[0].assessment_id);
  const share = assessment?.shares.find((s) => s.token === token);
  return assessment && share ? { assessment, share } : undefined;
}

const RESPONSE_SELECT = `
  select r.*, json_build_object('token', s.token) as rmi_shares
  from rmi_stakeholder_responses r
  left join rmi_shares s on s.id = r.share_id`;

export async function saveStakeholderResponse(input: {
  assessmentId: string;
  shareToken: string;
  name: string;
  email: string;
  relationship: string;
  answers: Answers;
  score: ScoreSummary;
}): Promise<StakeholderResponse> {
  return transaction(async (client) => {
    const share = await run<{ id: string }>(
      "find share",
      "select id from rmi_shares where token = $1",
      [input.shareToken],
      client,
    );
    const shareId = share.rows[0]?.id ?? null;

    const inserted = await run<ResponseRow & Record<string, unknown>>(
      "save response",
      `insert into rmi_stakeholder_responses
         (assessment_id, share_id, name, email, relationship, answers, score)
       values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
       returning *`,
      [
        input.assessmentId,
        shareId,
        input.name,
        input.email,
        input.relationship,
        JSON.stringify(input.answers),
        JSON.stringify(input.score),
      ],
      client,
    );
    const row = inserted.rows[0] as ResponseRow;

    if (shareId) {
      await run(
        "mark responded",
        "update rmi_shares set responded_at = $2 where id = $1",
        [shareId, row.created_at],
        client,
      );
    }
    return { ...toResponse(row), shareToken: input.shareToken };
  });
}

/* -------------------------------------------------------------------------- */
/* lists                                                                      */
/* -------------------------------------------------------------------------- */

export async function listAssessments(): Promise<Assessment[]> {
  const { rows } = await run<AssessmentRow & Record<string, unknown>>(
    "list assessments",
    `${ASSESSMENT_SELECT} order by a.created_at desc`,
  );
  return rows.map((r) => toAssessment(r as AssessmentRow));
}

export async function listAllStakeholderResponses(): Promise<StakeholderResponse[]> {
  const { rows } = await run<ResponseRow & Record<string, unknown>>(
    "list responses",
    `${RESPONSE_SELECT} order by r.created_at asc`,
  );
  return rows.map((r) => toResponse(r as ResponseRow));
}

export async function listStakeholderResponses(
  assessmentId: string,
): Promise<StakeholderResponse[]> {
  const { rows } = await run<ResponseRow & Record<string, unknown>>(
    "list responses",
    `${RESPONSE_SELECT} where r.assessment_id = $1 order by r.created_at asc`,
    [assessmentId],
  );
  return rows.map((r) => toResponse(r as ResponseRow));
}

/* -------------------------------------------------------------------------- */
/* settings                                                                   */
/* -------------------------------------------------------------------------- */

export async function readSettings(companyId = "default"): Promise<StoredSettings> {
  const { rows } = await run<{ data: StoredSettings }>(
    "read settings",
    "select data from rmi_settings where id = $1",
    [companyId],
  );
  return rows[0]?.data ?? {};
}

export async function changeSettings(
  fn: (current: StoredSettings) => StoredSettings,
  companyId = "default",
): Promise<StoredSettings> {
  const next = fn(await readSettings(companyId));
  const q = upsertSql(
    "rmi_settings",
    {
      id: companyId,
      data: next,
      updated_at: new Date().toISOString(),
      updated_by: next.updatedBy ?? null,
    },
    "id",
    "",
  );
  await run("save settings", q.text, q.values);
  return next;
}

/* -------------------------------------------------------------------------- */
/* sample data                                                                */
/* -------------------------------------------------------------------------- */

export async function replaceSamples(
  assessments: Assessment[],
  responses: StakeholderResponse[],
  companyIds?: string[],
): Promise<void> {
  await transaction(async (client) => {
    // Only rows flagged `sample`, and only in the named companies, are ever
    // removed. Cascades take their shares, responses and reports with them.
    await run(
      "clear samples",
      `delete from rmi_assessments where sample = true
         and ($1::text[] is null or company_id = any($1::text[]))`,
      [companyIds ?? null],
      client,
    );

    for (const a of assessments) {
      const q = insertSql("rmi_assessments", { ...assessmentRow(a), sample: true });
      await run("load sample assessments", q.text, q.values, client);
    }

    const shareIdByToken = new Map<string, string>();
    for (const a of assessments) {
      for (const s of a.shares) {
        shareIdByToken.set(s.token, s.id);
        const q = insertSql("rmi_shares", shareRow(a.id, s));
        await run("load sample invitations", q.text, q.values, client);
      }
    }

    for (const r of responses) {
      const q = insertSql("rmi_stakeholder_responses", {
        id: r.id,
        assessment_id: r.assessmentId,
        share_id: shareIdByToken.get(r.shareToken) ?? null,
        name: r.name,
        email: r.email,
        relationship: r.relationship,
        answers: r.answers,
        score: r.score,
        created_at: r.createdAt,
        sample: true,
      });
      await run("load sample responses", q.text, q.values, client);
    }

    for (const a of assessments) {
      if (!a.report) continue;
      const q = insertSql("rmi_reports", reportRow(a.id, a.report));
      await run("load sample reports", q.text, q.values, client);
    }
  });
}

export async function countSamples(
  companyIds?: string[],
): Promise<{ assessments: number; responses: number }> {
  const a = await run<{ id: string }>(
    "count samples",
    `select id from rmi_assessments where sample = true
       and ($1::text[] is null or company_id = any($1::text[]))`,
    [companyIds ?? null],
  );
  const ids = a.rows.map((r) => r.id);
  let responses = 0;
  if (ids.length) {
    // A response has no company of its own, so it is counted through its assessment.
    const r = await run<{ n: string }>(
      "count samples",
      `select count(*) as n from rmi_stakeholder_responses
        where sample = true and assessment_id = any($1::text[])`,
      [ids],
    );
    responses = Number(r.rows[0]?.n ?? 0);
  }
  return { assessments: ids.length, responses };
}

export async function removeSamples(
  companyIds?: string[],
): Promise<{ assessments: number; responses: number }> {
  const before = await countSamples(companyIds);
  await run(
    "remove samples",
    `delete from rmi_assessments where sample = true
       and ($1::text[] is null or company_id = any($1::text[]))`,
    [companyIds ?? null],
  );
  return before;
}

/* -------------------------------------------------------------------------- */
/* status                                                                     */
/* -------------------------------------------------------------------------- */

const REQUIRED: [table: string, column?: string][] = [
  ["rmi_companies"],
  ["rmi_assessments", "workspace"],
  ["rmi_shares", "delivery_status"],
  ["rmi_stakeholder_responses", "sample"],
  ["rmi_reports", "humanized"],
  ["rmi_settings"],
  ["rmi_files"],
  ["rmi_sessions"],
];

/** Checks the tables and columns the app relies on, so settings can name what is missing. */
export async function storageStatus(): Promise<StorageStatus> {
  try {
    const { rows } = await query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns where table_schema = 'public'`,
    );
    const have = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));
    const tables = new Set(rows.map((r) => r.table_name));
    const missing = REQUIRED.filter(([t, c]) => (c ? !have.has(`${t}.${c}`) : !tables.has(t))).map(
      ([t, c]) => (c ? `${t}.${c}` : t),
    );
    if (missing.length > 0) {
      return {
        schemaReady: false,
        problem: `Missing from the database: ${missing.join(", ")}. Run neon/0001_rate_my_impact.sql.`,
        counts: { assessments: 0, responses: 0 },
      };
    }
    const [a, r] = await Promise.all([
      query<{ n: string }>("select count(*) as n from rmi_assessments"),
      query<{ n: string }>("select count(*) as n from rmi_stakeholder_responses"),
    ]);
    return {
      schemaReady: true,
      problem: null,
      counts: { assessments: Number(a.rows[0].n), responses: Number(r.rows[0].n) },
    };
  } catch (err) {
    return {
      schemaReady: false,
      problem: `Could not reach the Neon database: ${err instanceof Error ? err.message : String(err)}`,
      counts: { assessments: 0, responses: 0 },
    };
  }
}
