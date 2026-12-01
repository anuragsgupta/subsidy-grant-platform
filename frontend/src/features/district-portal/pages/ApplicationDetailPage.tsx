import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, CircleDot, XCircle } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { daysSince, districtApi, fmtDate, inr, label, levelOf } from '../api';
import type { DecisionLevel } from '../api';
import { DecisionPanel } from '../DecisionPanel';
import { Bar, Heading, Panel, Photo, Pill, RiskPill, Section, Stepper, TABLE, TD, TH, errMsg, findingTone, openFile, stageName, statusTone } from '../ui';

const Row = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-text-secondary">{k}</dt><dd className="text-right font-medium">{v ?? '—'}</dd></div>
);
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

function Documents({ beneficiaryId }: { beneficiaryId: string }) {
  const q = useQuery({ queryKey: ['fp', 'docs', beneficiaryId], queryFn: () => districtApi.documents(beneficiaryId) });
  const [fileErr, setFileErr] = useState('');
  const run = (fileId: string, name: string, download: boolean) => { setFileErr(''); openFile(fileId, name, download).catch((e) => setFileErr(errMsg(e))); };
  return (
    <Section title="Beneficiary documents" description={q.data ? `${q.data.length} on file` : undefined} bodyClassName="p-0">
      {fileErr && <p role="alert" className="px-5 pt-3 text-sm text-red-700">{fileErr}</p>}
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} emptyMessage="No documents uploaded." onRetry={() => void q.refetch()}>
        <ul className="divide-y divide-gov-border text-sm">{q.data?.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
            <span><span className="font-medium">{label(d.documentType)}</span><span className="block text-xs text-text-secondary">{d.originalFilename} · {fmtDate(d.createdAt)}</span></span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => run(d.fileId, d.originalFilename, false)}>View</Button>
              <Button size="sm" variant="outline" onClick={() => run(d.fileId, d.originalFilename, true)}>Download</Button>
            </span>
          </li>))}</ul>
      </QueryState>
    </Section>
  );
}

function Escalate({ id }: { id: string }) {
  const client = useQueryClient();
  const [comment, setComment] = useState('');
  const m = useMutation({ mutationFn: () => districtApi.escalate(id, comment.trim()), onSuccess: () => client.invalidateQueries({ queryKey: ['fp'] }) });
  return (
    <Section title="Escalate" description="Flag this application for senior attention.">
      <form className="space-y-2 text-sm" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) m.mutate(); }}>
        <Input aria-label="Escalation comment" placeholder="Reason (required)" value={comment} onChange={(e) => setComment(e.target.value)} />
        <Button type="submit" variant="outline" size="sm" className="w-full" disabled={!comment.trim() || m.isPending}>Escalate</Button>
      </form>
      {m.isError && <p role="alert" className="mt-1 text-sm text-red-700">{errMsg(m.error)}</p>}
    </Section>
  );
}

const historyIcon = (status: string) => {
  const t = statusTone(status);
  return t === 'green' ? <CheckCircle2 size={16} className="text-status-green" aria-hidden="true" /> : t === 'red' ? <XCircle size={16} className="text-status-red" aria-hidden="true" /> : <CircleDot size={16} className="text-gov-blue" aria-hidden="true" />;
};

/** Also mounted by the finance portal for finance review. */
export default function ApplicationDetailPage({ backTo = '/district/applications', backLabel = 'Applications' }: { backTo?: string; backLabel?: string } = {}) {
  const { id = '' } = useParams();
  const app = useQuery({ queryKey: ['fp', 'dapp', id], queryFn: () => districtApi.application(id) });
  const a = app.data;
  const bid = a?.beneficiaryId;
  const ben = useQuery({ queryKey: ['fp', 'ben', bid], queryFn: () => districtApi.beneficiary(bid!), enabled: !!bid });
  const hist = useQuery({ queryKey: ['fp', 'hist', id], queryFn: () => districtApi.history(id) });
  const reports = useQuery({ queryKey: ['fp', 'reports', id], queryFn: () => districtApi.reports(id) });
  const steps = useQuery({ queryKey: ['fp', 'steps', id], queryFn: () => districtApi.steps(id) });
  const elig = useQuery({ queryKey: ['fp', 'elig', id], queryFn: () => districtApi.eligibility(id) });
  const sid = a?.schemeId;
  const criteria = useQuery({ queryKey: ['fp', 'criteria', sid], queryFn: () => districtApi.criteria(sid!), enabled: !!sid });
  const scheme = useQuery({ queryKey: ['fp', 'scheme', sid], queryFn: () => districtApi.scheme(sid!), enabled: !!sid });
  const b = ben.data;
  const level: DecisionLevel | null = a ? (a.status === 'FINANCE_REVIEW' ? 'FINANCE' : levelOf(a)) : null;
  const sortedReports = [...(reports.data ?? [])].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const latest = sortedReports[0];
  const ceiling = latest?.recommendedAmount ?? a?.requestedAmount ?? 0;
  const byId = new Map(criteria.data?.map((c) => [c.id, c]));
  const passed = elig.data?.filter((r) => r.passed).length ?? 0;
  const timeline = [...(hist.data ?? [])].sort((x, y) => y.occurredAt.localeCompare(x.occurredAt));
  // Decision panel needs reports + scheme settled so its ceiling/minimum are final when it mounts.
  const ready = !reports.isLoading && !scheme.isLoading;
  return (
    <>
      <Link className="mb-3 inline-flex items-center gap-1 rounded-sm text-sm text-gov-blue hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-gov-blue" to={backTo}><ArrowLeft size={14} />{backLabel}</Link>
      <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={false} onRetry={() => void app.refetch()}>
        {a && (
          <div className="space-y-6">
            <Heading eyebrow={a.schemeCode} title={a.referenceNo} hint={`${a.schemeName} · ${a.beneficiaryFullName}${a.pendingSince ? ` · waiting ${daysSince(a.pendingSince)} days` : ''}`}
              action={<><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill><RiskPill tier={a.riskTier} />{a.escalatedAt && <Pill tone="red">Escalated</Pill>}</>} />
            {stageName(a.status) && (
              <Section title="Workflow progress" description={`Stage ${stageName(a.status)}${a.currentLevel ? ` · review level: ${label(a.currentLevel)}` : ''}`}>
                <Stepper status={a.status} />
              </Section>
            )}
            {a.lastPublicRemark && <p role="note" className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"><span className="font-semibold">Latest public remark: </span>{a.lastPublicRemark}</p>}

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Section title="Field verification" description={sortedReports.length ? `${sortedReports.length} report${sortedReports.length === 1 ? '' : 's'}, latest first` : 'Site visit findings from the field officer'} bodyClassName="space-y-5">
                  <QueryState isLoading={reports.isLoading} isError={reports.isError} error={reports.error} isEmpty={!sortedReports.length} emptyMessage="No field report filed yet." onRetry={() => void reports.refetch()}>
                    {sortedReports.map((r) => (
                      <article key={r.id} className="rounded-lg border border-gov-border">
                        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gov-border bg-slate-50 px-4 py-2.5">
                          <p className="text-sm font-semibold">Report {r.reportNo}</p>
                          <Pill tone={findingTone(r.finding)}>{label(r.finding)}</Pill>
                        </header>
                        <dl className="grid grid-cols-2 gap-px bg-gov-border sm:grid-cols-4">
                          {[['Visited', fmtDate(r.visitDate)], ['Field officer', r.fieldOfficerName], ['Recommended', inr(r.recommendedAmount)], ['Of requested', `${pct(r.recommendedAmount, a.requestedAmount)}%`]].map(([k, v]) => (
                            <div key={k} className="bg-white px-4 py-2.5"><dt className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{k}</dt><dd className="mt-0.5 text-sm font-medium tabular-nums">{v}</dd></div>
                          ))}
                        </dl>
                        <div className="space-y-3 px-4 py-3">
                          <div><h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Remarks</h3><p className="mt-1 whitespace-pre-wrap text-sm">{r.remarks}</p></div>
                          {r.photoFileIds.length > 0 && <div><h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Photos ({r.photoFileIds.length})</h3>
                            <div className="mt-1.5 flex flex-wrap gap-2">{r.photoFileIds.map((f) => <Photo key={f} fileId={f} />)}</div></div>}
                        </div>
                      </article>))}
                  </QueryState>
                </Section>

                <Section title="Eligibility criteria" description={elig.data?.length ? `${passed} of ${elig.data.length} rules passed` : undefined} bodyClassName="overflow-x-auto p-0">
                  <QueryState isLoading={elig.isLoading} isError={elig.isError} error={elig.error} isEmpty={!elig.data?.length} emptyMessage="No criterion results." onRetry={() => void elig.refetch()}>
                    <table className={TABLE}>
                      <caption className="sr-only">Eligibility criteria results for this application</caption>
                      <thead className="bg-slate-50"><tr><th className={TH}>Rule</th><th className={TH}>Value</th><th className={`${TH} text-right`}>Points</th><th className={TH}>Result</th></tr></thead>
                      <tbody className="divide-y divide-gov-border">{elig.data?.map((r) => {
                        const c = byId.get(r.criterionId);
                        return (
                          <tr key={r.id}>
                            <td className={TD}>{c ? `${label(c.attribute)} ${label(c.operator)} ${c.threshold}` : 'Criterion'}{c?.mandatory && <span className="ml-2 text-xs text-text-secondary">mandatory</span>}</td>
                            <td className={TD}>{r.beneficiaryValue ?? '—'}</td>
                            <td className={`${TD} text-right tabular-nums`}>{r.pointsAwarded}{c && <span className="text-text-secondary"> / {c.weight}</span>}</td>
                            <td className={TD}><Pill tone={r.passed ? 'green' : 'red'}>{r.passed ? 'Passed' : 'Failed'}</Pill></td>
                          </tr>);
                      })}</tbody>
                    </table>
                  </QueryState>
                </Section>

                <Documents beneficiaryId={a.beneficiaryId} />

                <Section title="Status history" description={timeline.length ? `${timeline.length} event${timeline.length === 1 ? '' : 's'}, newest first` : undefined}>
                  <QueryState isLoading={hist.isLoading} isError={hist.isError} error={hist.error} isEmpty={!timeline.length} onRetry={() => void hist.refetch()}>
                    <ol className="relative space-y-5 border-l border-gov-border pl-6">
                      {timeline.map((h) => (
                        <li key={h.id} className="relative">
                          <span className="absolute -left-[33px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white">{historyIcon(h.toStatus)}</span>
                          <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{label(h.action)}</p><span className="text-xs text-text-secondary">{new Date(h.occurredAt).toLocaleString('en-IN')}</span></div>
                          <p className="text-xs text-text-secondary">{label(h.fromStatus)} → {label(h.toStatus)} · {h.actorName ?? 'System'}{h.actorRole ? ` (${label(h.actorRole)})` : ''}</p>
                          {h.comment && <p className="mt-1.5 rounded-md bg-slate-50 p-2 text-sm">{h.comment}</p>}
                        </li>))}
                    </ol>
                  </QueryState>
                </Section>

                {!!steps.data?.length && (
                  <Section title="Verification steps" bodyClassName="overflow-x-auto p-0">
                    <table className={TABLE}>
                      <caption className="sr-only">Verification steps for this application</caption>
                      <thead className="bg-slate-50"><tr><th className={TH}>Level</th><th className={TH}>Decision</th><th className={TH}>Officer</th><th className={TH}>Date</th><th className={`${TH} text-right`}>Amount</th><th className={TH}>Comment</th></tr></thead>
                      <tbody className="divide-y divide-gov-border">{steps.data.map((s) => (
                        <tr key={s.id}><td className={TD}>{label(s.level)}</td><td className={`${TD} font-medium`}>{label(s.decision)}</td><td className={TD}>{s.officerName ?? '—'}</td>
                          <td className={`${TD} text-text-secondary`}>{fmtDate(s.createdAt)}</td><td className={`${TD} text-right tabular-nums`}>{s.approvedAmount != null ? inr(s.approvedAmount) : '—'}</td><td className={`${TD} text-text-secondary`}>{s.comment ?? '—'}</td></tr>))}</tbody>
                    </table>
                  </Section>
                )}
              </div>

              <aside className="space-y-6" aria-label="Decision and details">
                {a.availableActions.includes('DECIDE') && level && (
                  ready ? <DecisionPanel key={`${a.status}-${ceiling}`} applicationId={a.id} level={level} riskTier={a.riskTier} min={scheme.data?.minGrantAmount ?? null} ceiling={ceiling} />
                    : <Panel>Loading decision form…</Panel>
                )}
                {a.availableActions.includes('ESCALATE') && <Escalate id={a.id} />}
                <Section title="Summary">
                  <dl className="divide-y divide-gov-border">
                    <Row k="Requested" v={<span className="tabular-nums">{inr(a.requestedAmount)}</span>} />
                    {latest && <Row k="Field recommended" v={<span className="tabular-nums">{inr(latest.recommendedAmount)}</span>} />}
                    <Row k="Approved" v={<span className="tabular-nums">{inr(a.approvedAmount)}</span>} />
                    {scheme.data && <Row k="Scheme range" v={<span className="tabular-nums">{inr(scheme.data.minGrantAmount)} – {inr(scheme.data.maxGrantAmount)}</span>} />}
                    <div className="py-2">
                      <div className="flex justify-between text-sm"><dt className="text-text-secondary">Eligibility score</dt><dd className="font-medium tabular-nums">{a.eligibilityScore ?? '—'}{a.eligibilityScore != null && '/100'}</dd></div>
                      {a.eligibilityScore != null && <div className="mt-1.5"><Bar pct={a.eligibilityScore} /></div>}
                    </div>
                    <Row k="Review level" v={label(a.currentLevel)} />
                    <Row k="Field officer" v={a.assignedFieldOfficerName} />
                    <Row k="Region" v={a.regionCode} />
                    <Row k="Submitted" v={fmtDate(a.submittedAt)} />
                    <Row k="Waiting" v={a.pendingSince ? `${daysSince(a.pendingSince)} days` : null} />
                    <Row k="Escalations" v={<span className="tabular-nums">{a.escalationCount}</span>} />
                    {a.decidedAt && <Row k="Decided" v={fmtDate(a.decidedAt)} />}
                  </dl>
                  {a.decisionComment && <p className="mt-3 rounded-md bg-slate-50 p-2 text-sm"><span className="block text-xs text-text-secondary">Decision comment</span>{a.decisionComment}</p>}
                </Section>
                <Section title="Beneficiary" description={b ? label(b.beneficiaryType) : undefined}>
                  <QueryState isLoading={ben.isLoading} isError={ben.isError} error={ben.error} isEmpty={!b} onRetry={() => void ben.refetch()}>
                    {b && <dl className="divide-y divide-gov-border">
                      <Row k="Name" v={b.fullName} /><Row k="Phone" v={b.phone} /><Row k="Address" v={b.address} />
                      <Row k="Region" v={b.regionCode} /><Row k="Date of birth" v={fmtDate(b.dateOfBirth)} /><Row k="Gender" v={label(b.gender)} />
                      <Row k="Category" v={label(b.socialCategory)} /><Row k="Annual income" v={<span className="tabular-nums">{inr(b.annualIncome)}</span>} />
                      <Row k="Land (acres)" v={b.landHoldingAcres} /><Row k="House area (sqft)" v={b.houseAreaSqft} />
                    </dl>}
                  </QueryState>
                </Section>
              </aside>
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
