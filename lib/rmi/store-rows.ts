import type { Answers } from "./scoring";
import type {
  Assessment,
  Company,
  PaymentStatus,
  Report,
  ReportTemplate,
  ScoreSummary,
  Share,
  StakeholderResponse,
} from "./store-types";
import type { Workspace } from "./workspace";

/**
 * Row shapes and the pure mapping between database rows and the app's own types.
 * Shared by the Supabase and Neon stores, which keep the same table layout, so a
 * row reads the same whichever one produced it. No I/O lives here.
 */

export type ShareRow = {
  id: string;
  assessment_id: string;
  name: string;
  email: string;
  relationship: string;
  token: string;
  invited_at: string;
  responded_at: string | null;
  delivery_status: "sent" | "failed" | "not_sent" | null;
  delivery_error: string | null;
  delivery_at: string | null;
  notified_at: string | null;
  notified_by: string | null;
};

export type ReportRow = {
  assessment_id: string;
  status: string;
  markdown: string;
  generated_markdown: string | null;
  model: string | null;
  generated_at: string;
  edited_at: string | null;
  edited_by_email: string | null;
  humanized: boolean | null;
  humanizer_model: string | null;
  sent_at: string | null;
  sent_by: string | null;
  sent_outstanding: number | null;
  pdf_path: string | null;
  pdf_size: number | null;
  pdf_at: string | null;
  template_version: number | null;
};

export type AssessmentRow = {
  id: string;
  token: string;
  status: "draft" | "submitted";
  organisation: string;
  contact_name: string;
  email: string;
  role: string;
  sector: string;
  phone?: string | null;
  answers: Answers;
  score: ScoreSummary | null;
  payment_status: PaymentStatus;
  payment_tier: string | null;
  payment_amount: number | string | null;
  payment_currency: string;
  merchant_reference: string | null;
  order_tracking_id: string | null;
  payment_method: string | null;
  payment_updated_at: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  sample: boolean;
  company_id: string;
  client_logo: string | null;
  /** Absent on a project that has not run the latest migration, which reads as empty. */
  workspace?: Workspace | null;
  rmi_shares?: ShareRow[] | null;
  rmi_reports?: ReportRow | ReportRow[] | null;
};


export function toShare(r: ShareRow): Share {
  const share: Share = {
    id: r.id,
    name: r.name,
    email: r.email,
    relationship: r.relationship,
    token: r.token,
    invitedAt: r.invited_at,
    respondedAt: r.responded_at,
  };
  if (r.delivery_status) {
    share.delivery = {
      status: r.delivery_status,
      ...(r.delivery_error ? { error: r.delivery_error } : {}),
      at: r.delivery_at ?? r.invited_at,
    };
  }
  if (r.notified_at) share.notifiedAt = r.notified_at;
  if (r.notified_by) share.notifiedBy = r.notified_by;
  return share;
}

export function toReport(r: ReportRow): Report {
  const edited = Boolean(r.edited_at);
  const report: Report = {
    markdown: r.markdown,
    model: r.model ?? "",
    generatedAt: r.generated_at,
  };
  // The original is only surfaced once an edit exists, as in the file store.
  if (edited && r.generated_markdown) report.generatedMarkdown = r.generated_markdown;
  if (r.edited_at) report.editedAt = r.edited_at;
  if (r.edited_by_email) report.editedBy = r.edited_by_email;
  if (r.humanized) report.humanized = true;
  if (r.humanizer_model) report.humanizerModel = r.humanizer_model;
  if (r.sent_at) {
    report.sentAt = r.sent_at;
    if (r.sent_by) report.sentBy = r.sent_by;
    if (r.sent_outstanding != null) report.sentOutstanding = r.sent_outstanding;
  }
  if (r.pdf_path) {
    report.pdfPath = r.pdf_path;
    if (r.pdf_size != null) report.pdfSize = r.pdf_size;
    if (r.pdf_at) report.pdfAt = r.pdf_at;
  }
  if (r.template_version != null) report.templateVersion = r.template_version;
  return report;
}

export function toAssessment(r: AssessmentRow): Assessment {
  const reportRow = Array.isArray(r.rmi_reports) ? r.rmi_reports[0] : r.rmi_reports;
  const a: Assessment = {
    id: r.id,
    companyId: r.company_id || "default",
    token: r.token,
    status: r.status,
    profile: {
      organisation: r.organisation,
      contactName: r.contact_name,
      email: r.email,
      role: r.role,
      sector: r.sector,
      phone: r.phone ?? "",
    },
    answers: r.answers ?? {},
    score: r.score ?? null,
    payment: {
      status: r.payment_status,
      tier: r.payment_tier,
      amount: r.payment_amount == null ? null : Number(r.payment_amount),
      currency: r.payment_currency,
      merchantReference: r.merchant_reference,
      orderTrackingId: r.order_tracking_id,
      method: r.payment_method,
      updatedAt: r.payment_updated_at,
    },
    shares: (r.rmi_shares ?? [])
      .map(toShare)
      .sort((x, y) => x.invitedAt.localeCompare(y.invitedAt) || x.email.localeCompare(y.email)),
    report: reportRow ? toReport(reportRow) : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    submittedAt: r.submitted_at,
  };
  if (r.sample) a.sample = true;
  if (r.client_logo) a.clientLogo = r.client_logo;
  if (r.workspace && Object.keys(r.workspace).length > 0) a.workspace = r.workspace;
  return a;
}

export function assessmentRow(a: Assessment) {
  return {
    id: a.id,
    token: a.token,
    status: a.status,
    organisation: a.profile.organisation,
    contact_name: a.profile.contactName,
    email: a.profile.email,
    role: a.profile.role,
    sector: a.profile.sector,
    phone: a.profile.phone ?? "",
    answers: a.answers,
    score: a.score,
    payment_status: a.payment.status,
    payment_tier: a.payment.tier,
    payment_amount: a.payment.amount,
    payment_currency: a.payment.currency,
    merchant_reference: a.payment.merchantReference,
    order_tracking_id: a.payment.orderTrackingId,
    payment_method: a.payment.method,
    payment_updated_at: a.payment.updatedAt,
    paid_at: a.payment.status === "paid" ? (a.payment.updatedAt ?? a.updatedAt) : null,
    created_at: a.createdAt,
    updated_at: a.updatedAt,
    submitted_at: a.submittedAt,
    sample: Boolean(a.sample),
    company_id: a.companyId || "default",
    client_logo: a.clientLogo ?? null,
    // Left out when there is nothing to write, so importing into a project that
    // has not run the latest migration does not fail on a column it lacks.
    ...(a.workspace ? { workspace: a.workspace } : {}),
  };
}

export function shareRow(assessmentId: string, s: Share) {
  return {
    id: s.id,
    assessment_id: assessmentId,
    name: s.name,
    email: s.email,
    relationship: s.relationship,
    token: s.token,
    invited_at: s.invitedAt,
    responded_at: s.respondedAt,
    delivery_status: s.delivery?.status ?? null,
    delivery_error: s.delivery?.error ?? null,
    delivery_at: s.delivery?.at ?? null,
    notified_at: s.notifiedAt ?? null,
    notified_by: s.notifiedBy ?? null,
  };
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function reportRow(assessmentId: string, r: Report) {
  return {
    assessment_id: assessmentId,
    status: r.editedAt ? "issued" : "draft",
    markdown: r.markdown,
    // Always keep the original, so an edit can never destroy it.
    generated_markdown: r.generatedMarkdown ?? r.markdown,
    model: r.model,
    generated_at: r.generatedAt,
    edited_at: r.editedAt ?? null,
    edited_by_email: r.editedBy ?? null,
    issued_at: r.editedAt ?? null,
    humanized: Boolean(r.humanized),
    humanizer_model: r.humanizerModel ?? null,
    sent_at: r.sentAt ?? null,
    sent_by: r.sentBy ?? null,
    sent_outstanding: r.sentOutstanding ?? null,
    pdf_path: r.pdfPath ?? null,
    pdf_size: r.pdfSize ?? null,
    pdf_at: r.pdfAt ?? null,
    template_version: r.templateVersion ?? null,
  };
}

export type CompanyRow = {
  id: string;
  slug: string;
  name: string;
  is_default: boolean;
  active: boolean;
  created_at: string;
  created_by: string | null;
};

export function toCompany(r: CompanyRow): Company {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    isDefault: r.is_default,
    active: r.active,
    createdAt: r.created_at,
    ...(r.created_by ? { createdBy: r.created_by } : {}),
  };
}

export type TemplateRow = {
  draft_html: string | null;
  draft_doc: string | null;
  draft_updated_at: string | null;
  draft_updated_by: string | null;
  published_html: string | null;
  published_doc: string | null;
  published_at: string | null;
  published_by: string | null;
  version: number;
};

export function toTemplate(r: TemplateRow | null): ReportTemplate {
  const template: ReportTemplate = { version: r?.version ?? 0 };
  if (r?.draft_html != null && r.draft_updated_at) {
    template.draft = {
      html: r.draft_html,
      at: r.draft_updated_at,
      ...(r.draft_doc ? { doc: r.draft_doc } : {}),
      ...(r.draft_updated_by ? { by: r.draft_updated_by } : {}),
    };
  }
  if (r?.published_html != null && r.published_at) {
    template.published = {
      html: r.published_html,
      at: r.published_at,
      ...(r.published_doc ? { doc: r.published_doc } : {}),
      ...(r.published_by ? { by: r.published_by } : {}),
    };
  }
  return template;
}

export type ResponseRow = {
  id: string;
  assessment_id: string;
  name: string;
  email: string;
  relationship: string;
  answers: Answers;
  score: ScoreSummary | null;
  created_at: string;
  sample: boolean;
  rmi_shares?: { token: string } | { token: string }[] | null;
};

export function toResponse(r: ResponseRow): StakeholderResponse {
  const share = Array.isArray(r.rmi_shares) ? r.rmi_shares[0] : r.rmi_shares;
  const out: StakeholderResponse = {
    id: r.id,
    assessmentId: r.assessment_id,
    shareToken: share?.token ?? "",
    name: r.name,
    email: r.email,
    relationship: r.relationship,
    answers: r.answers ?? {},
    score: r.score ?? { overall: 0, coverage: 0, depth: 0, tier: "Bronze", sections: [] },
    createdAt: r.created_at,
  };
  if (r.sample) out.sample = true;
  return out;
}
