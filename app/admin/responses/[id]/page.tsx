import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { organisationDetail } from "@/lib/rmi/dashboard";
import { deliveryNoticeEmail } from "@/lib/rmi/mailer";
import { siteUrl } from "@/lib/rmi/urls";
import { DeliveryNotice } from "@/components/dashboard/delivery-notice";
import { SendReport } from "@/components/dashboard/send-report";
import { Badge } from "@/components/ui/badge";
import { renderMarkdown } from "@/lib/rmi/markdown";
import { daysUntilExpiry, reportExpired, reportExpiry } from "@/lib/rmi/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Stat } from "@/components/dashboard/stat";
import { roadmapFor } from "@/lib/rmi/roadmap";
import { RESPONSE_LABEL } from "@/lib/rmi/answers";
import { sizeLabel } from "@/lib/rmi/evidence";
import { CLIENT_QUESTIONS } from "@/lib/rmi/questions";
import {
  CONSOLIDATION_OPTIONS,
  FOOTPRINT_OPTIONS,
  MATERIALITY_OPTIONS,
  SASB_OPTIONS,
  hasClimateData,
} from "@/lib/rmi/workspace";
import { PerceptionChart } from "@/components/dashboard/charts";
import {
  PaymentBadge,
  ReportBadge,
  SampleBadge,
  StatusBadge,
  TierBadge,
  formatDate,
} from "@/components/dashboard/status";

export const metadata: Metadata = pageMeta({
  title: "Organisation",
  description:
    "Invited parties, answers, pillar scores and report for one organisation.",
  path: "/admin/responses",
  private: true,
});

export const dynamic = "force-dynamic";

export default async function OrganisationPage({ params }: PageProps<"/admin/responses/[id]">) {
  const { id } = await params;
  const detail = await organisationDetail(id);
  if (!detail) notFound();

  const { row, assessment, parties, selfScore, readiness, perception } = detail;
  const files = Object.entries(assessment.answers).flatMap(([qid, a]) =>
    (a.evidence ?? []).map((f) => ({ qid, ...f })),
  );
  const report = assessment.report;
  const expiresAt = reportExpiry(report);
  const expired = reportExpired(report);
  const daysLeft = daysUntilExpiry(report);
  const workspace = assessment.workspace ?? {};
  const country = roadmapFor(workspace.country);
  const footprint = FOOTPRINT_OPTIONS.find((o) => o.value === workspace.footprint);
  const sasb = SASB_OPTIONS.find((o) => o.value === workspace.sasb);
  const materiality = MATERIALITY_OPTIONS.find((o) => o.value === workspace.materiality);
  const consolidation = CONSOLIDATION_OPTIONS.find((o) => o.value === workspace.consolidation);
  const others = (workspace.additionalCountries ?? []).map((c) => roadmapFor(c)?.name ?? c);
  const evidenceCount = Object.values(assessment.answers).filter((a) => a.evidenceRef).length;
  const everyoneIn = row.invited > 0 && row.responded === row.invited;

  const failed = parties.filter((p) => p.undelivered);
  const notice = failed.length
    ? deliveryNoticeEmail({
        contactName: row.contactName,
        organisation: row.organisation,
        failed: failed.map((p) => ({
          email: p.email,
          link: `${siteUrl()}/rmi/survey?t=${p.token}`,
        })),
      })
    : null;

  return (
    <div>
      <Link
        href="/admin/responses"
        className="text-[0.8125rem] text-forest-900/55 underline-offset-4 hover:underline"
      >
        Back to responses
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-5">
        <div>
          <h1 className="display text-[clamp(1.625rem,3.2vw,2.25rem)]">{row.organisation}</h1>
          <p className="mt-2 text-[0.875rem] text-forest-900/60">
            {row.id} · {row.contactName || "No contact name"} · {row.email}
            {row.phone ? ` · ${row.phone}` : ""}
          </p>
          <p className="mt-1 text-[0.875rem] text-forest-900/60">
            {row.sector || "Sector not given"} · Started {formatDate(row.createdAt)}
            {row.submittedAt ? ` · Submitted ${formatDate(row.submittedAt)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {row.sample && <SampleBadge />}
          <StatusBadge status={row.status} />
          <PaymentBadge status={row.paymentStatus} />
          <ReportBadge state={row.reportState} />
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Overall"
          value={selfScore ? selfScore.overall : "--"}
          hint={selfScore ? selfScore.tier.level : "Nothing answered yet"}
        />
        <Stat label="Coverage" value={selfScore ? selfScore.coverage : "--"} hint="Practice exists" />
        <Stat label="Depth" value={selfScore ? selfScore.depth : "--"} hint="Practice goes deeper" />
        <Stat
          label="Stakeholders"
          value={`${row.responded} of ${row.invited}`}
          hint={everyoneIn ? "All answers in" : "Still waiting"}
        />
      </div>

      {notice && (
        <div className="mt-8">
          <DeliveryNotice
            assessmentId={row.id}
            submitterName={row.contactName}
            submitterEmail={row.email}
            failed={failed.map((p) => ({
              email: p.email,
              name: p.name === p.email ? "" : p.name,
              error: p.deliveryError,
              reason: p.delivery === "not_sent" ? "not_sent" : "failed",
              notifiedAt: p.notifiedAt,
            }))}
            defaultSubject={notice.subject}
            defaultText={notice.text}
          />
        </div>
      )}

      {/* The entity, as the client described it and kept it on their dashboard */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Entity profile</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-8 gap-y-4 text-[0.875rem] sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Reports in", country ? `${country.name} (${country.regulator})` : "Not given"],
              [
                "Operates",
                footprint
                  ? `${footprint.label}${others.length ? `: also ${others.join(", ")}` : ""}`
                  : "Not given",
              ],
              ["Industry (SASB)", sasb?.label ?? "Not given"],
              ["Weighed as", materiality?.label ?? "Not given"],
              ["GHG consolidation", consolidation?.label ?? "Not given"],
              ["Mobile", row.phone || "Not given"],
              [
                "Evidence references",
                `${evidenceCount} references and ${files.length} files logged`,
              ],
              ["Climate figures", hasClimateData(workspace) ? "Entered" : "None yet"],
              ["CBK adherence", workspace.cbk ? "Started" : "None yet"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[0.75rem] uppercase tracking-wide text-forest-900/45">{label}</dt>
                <dd className="mt-1 text-forest-900/80">{value}</dd>
              </div>
            ))}
          </dl>
          {country && (
            <p className="mt-5 max-w-[80ch] text-[0.8125rem] leading-relaxed text-forest-900/55">
              {country.timeline} {country.assurance}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Readiness on the shared engine: every domain, the biggest gaps, and the proof held */}
      {readiness && (
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Readiness and evidence</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="max-w-[80ch] text-[0.8125rem] leading-relaxed text-forest-900/55">
              Combined readiness {readiness.totals.combined.toFixed(1)}%, band {readiness.totals.band}.{" "}
              {readiness.inScope} of {readiness.total} questions are in scope for this entity and{" "}
              {readiness.answered} are answered. The multiplier on dual-lens questions is{" "}
              {readiness.multiplier.toFixed(2)}x.
            </p>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-[0.875rem]">
                <thead>
                  <tr className="border-b border-forest-900/10 text-left">
                    {["Domain", "In scope", "Answered", "Readiness", "Band", "Evidence"].map((h) => (
                      <th key={h} className="py-2.5 pr-4 text-[0.6875rem] font-medium tracking-wide text-forest-900/50 uppercase">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {readiness.domains.map((d) => {
                    const ev = readiness.evidence.find((e) => e.id === d.id);
                    return (
                      <tr key={d.id} className="border-b border-forest-900/6 last:border-0">
                        <td className="py-2.5 pr-4 text-forest-900">{d.title}</td>
                        <td className="py-2.5 pr-4 tabular-nums text-forest-900/70">{d.inScope}</td>
                        <td className="py-2.5 pr-4 tabular-nums text-forest-900/70">{d.answered}</td>
                        <td className="py-2.5 pr-4 tabular-nums text-forest-900/70">
                          {d.readiness === null ? "--" : `${d.readiness.toFixed(1)}%`}
                        </td>
                        <td className="py-2.5 pr-4 text-forest-900/70">{d.band ?? "--"}</td>
                        <td className="py-2.5 pr-4 tabular-nums text-forest-900/70">
                          {ev && ev.affirmed ? `${ev.withEvidence} of ${ev.affirmed}` : "--"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {readiness.gaps.length > 0 && (
              <>
                <h3 className="mt-6 text-[0.9375rem] font-medium">Top gaps</h3>
                <ol className="mt-3 flex flex-col gap-2 text-[0.875rem]">
                  {readiness.gaps.slice(0, 5).map((g) => (
                    <li key={g.id} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-forest-900/6 pb-2">
                      <span>
                        <span className="font-medium">{g.topic}</span>{" "}
                        <span className="text-forest-900/55">
                          {g.response ? RESPONSE_LABEL[g.response] : "Unanswered"}
                        </span>
                      </span>
                      <span className="tabular-nums text-forest-900/70">+{g.points.toFixed(1)} pts</span>
                    </li>
                  ))}
                </ol>
              </>
            )}

            <h3 className="mt-6 text-[0.9375rem] font-medium">Files attached as proof</h3>
            {files.length === 0 ? (
              <p className="mt-2 text-[0.875rem] text-forest-900/55">The client has not attached any files.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2 text-[0.875rem]">
                {files.map((f) => (
                  <li key={f.path} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-forest-900/6 pb-2">
                    <a
                      href={`/api/dashboard/evidence?id=${encodeURIComponent(row.id)}&path=${encodeURIComponent(f.path)}`}
                      className="font-medium text-forest-900 underline underline-offset-4"
                    >
                      {f.name}
                    </a>
                    <span className="text-forest-900/55">
                      {CLIENT_QUESTIONS.find((q) => q.id === f.qid)?.topic ?? f.qid} · {sizeLabel(f.size)} · {formatDate(f.uploadedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Parties involved */}
      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Parties involved</CardTitle>
        </CardHeader>
        <CardContent>
          {parties.length === 0 ? (
            <p className="text-[0.875rem] text-forest-900/55">
              Nobody has been invited to give a view on this organisation yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[0.875rem]">
                <thead>
                  <tr className="border-b border-forest-900/10 text-left">
                    {["Name", "Email", "Relationship", "Invited", "Delivery", "Status", "Their score"].map((h) => (
                      <th
                        key={h}
                        className="py-2.5 pr-4 text-[0.6875rem] font-medium tracking-wide text-forest-900/50 uppercase"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parties.map((p) => (
                    <tr key={p.email} className="border-b border-forest-900/6 last:border-0">
                      <td className="py-3 pr-4 font-medium text-forest-900">{p.name}</td>
                      <td className="py-3 pr-4 text-forest-900/70">{p.email}</td>
                      <td className="py-3 pr-4 text-forest-900/70">{p.relationship || "--"}</td>
                      <td className="py-3 pr-4 whitespace-nowrap text-forest-900/70">
                        {formatDate(p.invitedAt)}
                      </td>
                      <td className="py-3 pr-4">
                        {p.delivery === "unknown" ? (
                          <span className="text-forest-900/35">--</span>
                        ) : p.delivery === "sent" ? (
                          <Badge tone="good">Delivered</Badge>
                        ) : (
                          <Badge tone="pending">Not delivered</Badge>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={p.respondedAt ? "submitted" : "draft"} />
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-forest-900/70">
                        {p.overall === null ? "--" : p.overall}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pillars and the perception gap */}
      {selfScore && (
        <div className="mt-8 grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Pillar scores</CardTitle>
            </CardHeader>
            <CardContent>
              <table className="w-full border-collapse text-[0.875rem]">
                <thead>
                  <tr className="border-b border-forest-900/10 text-left">
                    {["Pillar", "Coverage", "Depth", "Score", "Level"].map((h) => (
                      <th
                        key={h}
                        className="py-2.5 pr-4 text-[0.6875rem] font-medium tracking-wide text-forest-900/50 uppercase"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {selfScore.sections.map((s) => (
                    <tr key={s.id} className="border-b border-forest-900/6 last:border-0">
                      <td className="py-2.5 pr-4 text-forest-900">{s.title}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-forest-900/70">{s.coverage}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-forest-900/70">{s.depth}</td>
                      <td className="py-2.5 pr-4 tabular-nums text-forest-900">{s.score}</td>
                      <td className="py-2.5 pr-4">
                        <TierBadge tier={s.level} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {perception.length > 0 && row.responded > 0 ? (
            <PerceptionChart data={perception} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Your view against theirs</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-[0.875rem] leading-relaxed text-forest-900/55">
                  This comparison appears once at least one stakeholder has answered.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Gaps */}
      {selfScore && selfScore.gaps.length > 0 && (
        <Card className="mt-8">
          <CardHeader>
            <CardTitle>Where the weight sits</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 sm:grid-cols-2">
              {selfScore.gaps.slice(0, 10).map((g) => (
                <li
                  key={`${g.section}-${g.topic}`}
                  className="flex items-start justify-between gap-3 border-b border-forest-900/6 py-2 text-[0.875rem] last:border-0"
                >
                  <span className="text-forest-900/80">{g.topic}</span>
                  <span className="shrink-0 tabular-nums text-forest-900/45">
                    weight {g.weight}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* The report */}
      <Card className="mt-8">
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-4">
          <CardTitle>Report</CardTitle>
          <div className="flex flex-wrap items-start gap-3">
            {report && (
              <Link
                href={`/admin/responses/${row.id}/edit`}
                className="rounded-full border border-forest-900/20 px-4 py-2 text-[0.8125rem] font-medium text-forest-900 transition hover:border-forest-900/50"
              >
                Edit report
              </Link>
            )}
            <SendReport
              assessmentId={row.id}
              organisation={row.organisation}
              submitterName={row.contactName}
              submitterEmail={row.email}
              hasReport={Boolean(report)}
              canGenerate={row.status === "submitted"}
              invited={row.invited}
              responded={row.responded}
              outstanding={parties
                .filter((p) => !p.respondedAt)
                .map((p) => ({
                  name: p.name === p.email ? "" : p.name,
                  email: p.email,
                  relationship: p.relationship,
                  undelivered: p.undelivered,
                }))}
              sentAt={report?.sentAt ?? null}
              sentBy={report?.sentBy ?? null}
              sentOutstanding={report?.sentOutstanding ?? null}
              editedAfterSent={Boolean(
                report?.sentAt && report.editedAt && report.editedAt > report.sentAt,
              )}
            />
          </div>
        </CardHeader>
        <CardContent>
          {!report ? (
            <p className="max-w-[60ch] text-[0.875rem] leading-relaxed text-forest-900/60">
              No report yet. One is written automatically once the organisation has
              submitted and every invited stakeholder has answered
              {row.invited === 0
                ? ", and this organisation has not invited anyone."
                : everyoneIn
                  ? "."
                  : `, which is ${row.invited - row.responded} answer${
                      row.invited - row.responded === 1 ? "" : "s"
                    } away.`}
            </p>
          ) : (
            <>
              <p className="text-[0.75rem] text-forest-900/45">
                Written {formatDate(report.generatedAt)} by {report.model}
                {report.editedAt ? ` · edited ${formatDate(report.editedAt)}` : ""}
                {report.sentAt
                  ? ` · sent ${formatDate(report.sentAt)}${report.sentOutstanding ? ` with ${report.sentOutstanding} ${report.sentOutstanding === 1 ? "answer" : "answers"} outstanding` : ""}`
                  : ""}
                {report.pdfPath ? " · PDF issued" : ""}
              </p>

              {/* Validity. One year from the day it was sent. */}
              {expiresAt && (
                <p
                  className={`mt-1.5 text-[0.75rem] ${
                    expired ? "text-clay-500" : "text-forest-900/45"
                  }`}
                >
                  {expired
                    ? `Expired ${formatDate(expiresAt.toISOString())}. The client can still read and download it, and both say so.`
                    : `Valid until ${formatDate(expiresAt.toISOString())}${
                        daysLeft !== null ? `, ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left` : ""
                      }.`}
                </p>
              )}
              <div
                className="report-body mt-5 max-w-[72ch]"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(report.markdown) }}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
