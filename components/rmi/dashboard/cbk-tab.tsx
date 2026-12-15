"use client";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  CBK_INSTRUMENTS,
  CBK_REQUIREMENTS,
  CBK_STATUSES,
  cbkScore,
  greenShare,
  itemFor,
  kgftPhase,
  type CbkInstrumentId,
  type CbkItem,
  type CbkLink,
  type CbkRequirement,
  type CbkState,
} from "@/lib/rmi/cbk";
import type { Workspace } from "@/lib/rmi/workspace";
import { Kpi, Panel, PanelHeading, RagChip } from "./bits";
import { NumField } from "./climate-tab";

const INSTRUMENT_ORDER: CbkInstrumentId[] = ["guidance", "kgft", "crdf"];

const FIELD =
  "h-10 w-full rounded-lg border border-forest-900/15 bg-bone-100 px-3 text-[0.875rem] text-forest-900 placeholder:text-forest-900/35 focus:border-forest-900/40";

const monthYear = (d: Date) =>
  d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const pct = (n: number) => `${n.toFixed(1)}%`;

export function CbkTab({
  workspace,
  sector,
  onChange,
  onCommit,
  onOpenTab,
}: {
  workspace: Workspace;
  sector: string;
  onChange: (next: Workspace) => void;
  /** Called when a text box loses focus, so what was typed is sent without waiting. */
  onCommit: () => void;
  onOpenTab: (tab: CbkLink) => void;
}) {
  const cbk: CbkState = workspace.cbk ?? {};

  const setCbk = (patch: Partial<CbkState>) => onChange({ ...workspace, cbk: { ...cbk, ...patch } });

  const setItem = (id: string, patch: Partial<CbkItem>) =>
    setCbk({ items: { ...(cbk.items ?? {}), [id]: { ...itemFor(cbk, id), ...patch } } });

  /* ---- before they have said whether CBK supervises them ---- */

  if (cbk.applies === undefined || cbk.applies === false) {
    const asked = cbk.applies === undefined;
    const looksLikeBank = /financ/i.test(sector);
    return (
      <Panel>
        <PanelHeading
          eyebrow="Central Bank of Kenya"
          title={asked ? "Does CBK supervise you?" : "CBK adherence is switched off"}
          blurb={
            asked
              ? "CBK sets its own climate expectations for the banks it licenses, on top of IFRS S1 and S2. If that is you, this tab tracks them. If it is not, leave it off and nothing here counts against you."
              : "Your dashboard leaves the CBK requirements out of its totals. Turn them on if CBK supervises you."
          }
        />
        {asked && looksLikeBank && (
          <p className="mt-4 max-w-[62ch] text-[0.875rem] leading-relaxed text-forest-900/60">
            You listed your sector as {sector}. That alone does not make you a CBK-licensed bank, so
            the choice is yours.
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button size="sm" onClick={() => setCbk({ applies: true })}>
            {asked ? "Yes, CBK supervises us" : "Turn it on"}
          </Button>
          {asked && (
            <Button variant="ghost" size="sm" onClick={() => setCbk({ applies: false })}>
              No, it does not
            </Button>
          )}
        </div>
      </Panel>
    );
  }

  /* ---- the tab itself ---- */

  const score = cbkScore(cbk);
  const share = greenShare(cbk);
  const phase = kgftPhase();
  const loan = cbk.loanBook ?? 0;
  const green = cbk.greenBook ?? 0;
  const greenOver = loan > 0 && green > loan;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="CBK adherence"
          value={score.score === null ? "None" : Math.round(score.score * 100)}
          unit={score.score === null ? undefined : "%"}
          sub={
            score.counted
              ? `${score.complete} of ${score.counted} requirements complete`
              : "Every requirement is marked not applicable"
          }
        />
        <div className="rounded-2xl border border-forest-900/10 bg-bone-50 p-4 sm:p-5">
          <p className="text-[0.75rem] text-forest-900/50">Rating</p>
          <p className="mt-3 flex min-h-8 items-center">
            {score.rag ? <RagChip rag={score.rag} /> : <span className="text-forest-900/40">—</span>}
          </p>
          <p className="mt-2 text-[0.8125rem] leading-snug text-forest-900/55">
            Green from 80%, amber from 40%
          </p>
        </div>
        <Kpi
          label="Green share of loan book"
          value={share === null ? "None yet" : pct(share)}
          sub={share === null ? "Enter your loan book below" : "Classified under the taxonomy"}
        />
        <Kpi
          label="Green taxonomy"
          value={phase.mandatory ? "Mandatory" : "Voluntary"}
          sub={
            phase.mandatory
              ? `Expected from ${monthYear(phase.from)}`
              : `Becomes mandatory ${monthYear(phase.from)}`
          }
        />
      </div>

      <Panel>
        <PanelHeading
          eyebrow="Kenya Green Finance Taxonomy"
          title="Your green book"
          blurb="The part of your lending that meets the taxonomy's screening criteria, against your whole loan book. Amounts in millions of Kenya shillings."
        />
        <dl className="mt-6 grid gap-6 sm:grid-cols-3">
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">Total loan book (KES millions)</dt>
            <dd className="mt-2">
              <NumField
                label="Total loan book in KES millions"
                value={loan}
                onChange={(n) => setCbk({ loanBook: n })}
                max={1e12}
                className="w-full max-w-56"
              />
            </dd>
          </div>
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">Taxonomy-aligned (KES millions)</dt>
            <dd className="mt-2">
              <NumField
                label="Taxonomy-aligned green book in KES millions"
                value={green}
                onChange={(n) => setCbk({ greenBook: n })}
                max={1e12}
                className="w-full max-w-56"
              />
            </dd>
          </div>
          <div>
            <dt className="text-[0.75rem] text-forest-900/45">Green share</dt>
            <dd className="mt-2 font-[family-name:var(--font-serif)] text-3xl tabular-nums">
              {share === null ? "—" : pct(share)}
            </dd>
          </div>
        </dl>
        {greenOver && (
          <p role="alert" className="mt-4 text-[0.875rem] text-clay-500">
            The green book is larger than the whole loan book. Check the two figures.
          </p>
        )}
        <p className="mt-6 max-w-[70ch] text-[0.8125rem] leading-relaxed text-forest-900/45">
          The taxonomy opened as voluntary for its first 18 months from April 2025, which ends in{" "}
          {monthYear(phase.from)}. Confirm the exact date CBK applies with CBK, since the circulars
          are what binds you.
        </p>
      </Panel>

      {INSTRUMENT_ORDER.map((id) => {
        const info = CBK_INSTRUMENTS[id];
        const reqs = CBK_REQUIREMENTS.filter((r) => r.instrument === id);
        return (
          <Panel key={id}>
            <PanelHeading eyebrow={info.year} title={info.label} blurb={info.blurb} />
            <ul className="mt-6 flex flex-col gap-4">
              {reqs.map((req) => (
                <RequirementRow
                  key={req.id}
                  req={req}
                  item={itemFor(cbk, req.id)}
                  onChange={(patch) => setItem(req.id, patch)}
                  onCommit={onCommit}
                  onOpenTab={onOpenTab}
                />
              ))}
            </ul>
          </Panel>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[70ch] text-[0.8125rem] leading-relaxed text-forest-900/45">
          Requirement wording here is a working summary taken from the RMI workbook, not the text of
          the instruments. Check it against the CBK guidance, the taxonomy and the disclosure
          framework before you file anything.
        </p>
        <Button variant="ghost" size="sm" onClick={() => setCbk({ applies: false })}>
          CBK does not supervise us
        </Button>
      </div>
    </div>
  );
}

function RequirementRow({
  req,
  item,
  onChange,
  onCommit,
  onOpenTab,
}: {
  req: CbkRequirement;
  item: CbkItem;
  onChange: (patch: Partial<CbkItem>) => void;
  onCommit: () => void;
  onOpenTab: (tab: CbkLink) => void;
}) {
  return (
    <li className="rounded-2xl border border-forest-900/10 bg-bone-100/60 p-4 sm:p-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="text-[0.75rem] text-forest-900/45">
            <span className="font-medium tabular-nums text-forest-900/70">{req.id}</span> · {req.pillar}
          </p>
          <p className="mt-2 text-[0.9375rem] leading-relaxed">{req.requirement}</p>
          <dl className="mt-3 grid gap-x-6 gap-y-1 text-[0.8125rem] text-forest-900/55 sm:grid-cols-2">
            <div>
              <dt className="inline text-forest-900/40">IFRS alignment: </dt>
              <dd className="inline">{req.alignment}</dd>
            </div>
            <div>
              <dt className="inline text-forest-900/40">How often: </dt>
              <dd className="inline">{req.cadence}</dd>
            </div>
          </dl>
          {req.link && (
            <button
              type="button"
              onClick={() => onOpenTab(req.link!.tab)}
              className="mt-3 text-[0.8125rem] font-medium text-forest-700 underline-offset-4 hover:underline"
            >
              {req.link.label}
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Select
              aria-label={`Status of ${req.id}`}
              value={item.status}
              onChange={(v) => onChange({ status: v as CbkItem["status"] })}
              options={CBK_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
            />
          </div>
          <input
            aria-label={`Owner of ${req.id}`}
            value={item.owner}
            maxLength={80}
            placeholder={req.owner}
            onChange={(e) => onChange({ owner: e.target.value })}
            onBlur={onCommit}
            className={FIELD}
          />
          <input
            aria-label={`Evidence or filing reference for ${req.id}`}
            value={item.evidence}
            maxLength={200}
            placeholder="Evidence or filing ref"
            onChange={(e) => onChange({ evidence: e.target.value })}
            onBlur={onCommit}
            className={FIELD}
          />
          <textarea
            aria-label={`Notes for ${req.id}`}
            value={item.notes}
            maxLength={600}
            rows={2}
            placeholder="Notes for your supervisor or auditor"
            onChange={(e) => onChange({ notes: e.target.value })}
            onBlur={onCommit}
            className={`${FIELD} h-auto resize-y py-2 sm:col-span-2`}
          />
        </div>
      </div>
    </li>
  );
}
