import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Camera, ClipboardCheck } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { daysSince, fieldApi, fmtDate, inr, label } from '../api';
import { Heading, Pill, Photo, Section, Stepper, TD, TH, errMsg, stageName, openFile, statusTone } from '../ui';

const Row = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-text-secondary">{k}</dt><dd className="text-right font-medium tabular-nums">{v ?? '—'}</dd></div>
);
const Field = ({ k, v }: { k: string; v: ReactNode }) => (
  <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{k}</dt><dd className="mt-0.5 text-sm font-medium text-text-primary">{v ?? '—'}</dd></div>
);
const findingTone = (f: string) => (f === 'CONSISTENT' ? 'green' : f === 'MINOR_MISMATCH' ? 'amber' : 'red');

function Documents({ beneficiaryId }: { beneficiaryId: string }) {
  const q = useQuery({ queryKey: ['fp', 'docs', beneficiaryId], queryFn: () => fieldApi.documents(beneficiaryId) });
  return (
    <Section title="Beneficiary documents" description={q.data ? `${q.data.length} on file` : undefined} bodyClassName="p-0">
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} emptyMessage="No documents uploaded." onRetry={() => void q.refetch()}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr><th className={TH}>Type</th><th className={TH}>File</th><th className={`${TH} text-right`}>Size</th><th className={TH}>Uploaded</th><th className={TH}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-gov-border">{q.data?.map((d) => (
              <tr key={d.id} className="hover:bg-slate-50">
                <td className={`${TD} font-medium`}>{label(d.documentType)}</td>
                <td className={`${TD} text-text-secondary`}>{d.originalFilename}</td>
                <td className={`${TD} text-right tabular-nums text-text-secondary`}>{Math.max(1, Math.round(d.sizeBytes / 1024))} KB</td>
                <td className={`${TD} text-text-secondary`}>{fmtDate(d.createdAt)}</td>
                <td className={`${TD} text-right`}><span className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => void openFile(d.fileId, d.originalFilename, false).catch((e) => window.alert(errMsg(e)))}>View</Button>
                  <Button size="sm" variant="outline" onClick={() => void openFile(d.fileId, d.originalFilename, true).catch((e) => window.alert(errMsg(e)))}>Download</Button>
                </span></td>
              </tr>))}</tbody>
          </table>
        </div>
      </QueryState>
    </Section>
  );
}

export default function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const app = useQuery({ queryKey: ['fp', 'app', id], queryFn: () => fieldApi.application(id) });
  const bid = app.data?.beneficiaryId;
  const ben = useQuery({ queryKey: ['fp', 'ben', bid], queryFn: () => fieldApi.beneficiary(bid!), enabled: !!bid });
  const hist = useQuery({ queryKey: ['fp', 'hist', id], queryFn: () => fieldApi.history(id) });
  const reports = useQuery({ queryKey: ['fp', 'reports', id], queryFn: () => fieldApi.reports(id) });
  const steps = useQuery({ queryKey: ['fp', 'steps', id], queryFn: () => fieldApi.steps(id) });
  const a = app.data;
  const b = ben.data;
  const canReport = !!a?.availableActions.includes('FIELD_REPORT');
  const photoCount = reports.data?.reduce((s, r) => s + r.photoFileIds.length, 0) ?? 0;
  return (
    <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={false} onRetry={() => void app.refetch()}>
      {a && (
        <>
          <Heading eyebrow="Application" title={a.referenceNo} hint={`${a.schemeName} · ${a.beneficiaryFullName}`}
            action={<>
              <Button asChild variant="outline"><Link to="/field/applications"><ArrowLeft size={16} className="mr-1.5" aria-hidden="true" />Back to applications</Link></Button>
              {canReport && <Button asChild><Link to={`/field/applications/${a.id}/verify`}>File field report</Link></Button>}
            </>} />
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Section title="Workflow progress" description={a.status === 'FIELD_PENDING' ? `Waiting on your site visit for ${daysSince(a.pendingSince)} days` : `Current status: ${label(a.status)}`}>
                {stageName(a.status) ? <Stepper status={a.status} /> : <Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>}
              </Section>

              <Section title="Beneficiary" description="Profile details to confirm on site">
                <QueryState isLoading={ben.isLoading} isError={ben.isError} error={ben.error} isEmpty={!b} onRetry={() => void ben.refetch()}>
                  {b && <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Field k="Name" v={b.fullName} /><Field k="Type" v={label(b.beneficiaryType)} /><Field k="Phone" v={b.phone} />
                    <div className="sm:col-span-2 lg:col-span-3"><Field k="Address" v={b.address} /></div>
                    <Field k="Region" v={b.regionCode} /><Field k="Date of birth" v={fmtDate(b.dateOfBirth)} /><Field k="Gender" v={label(b.gender)} />
                    <Field k="Category" v={label(b.socialCategory)} /><Field k="Annual income" v={inr(b.annualIncome)} /><Field k="Disabled" v={b.isDisabled == null ? null : b.isDisabled ? 'Yes' : 'No'} />
                    <Field k="Land (acres)" v={b.landHoldingAcres} /><Field k="House area (sqft)" v={b.houseAreaSqft} />
                  </dl>}
                </QueryState>
              </Section>

              {bid && <Documents beneficiaryId={bid} />}

              <Section title="Field reports" description={reports.data?.length ? `${reports.data.length} report${reports.data.length === 1 ? '' : 's'} · ${photoCount} evidence photo${photoCount === 1 ? '' : 's'}` : undefined}>
                <QueryState isLoading={reports.isLoading} isError={reports.isError} error={reports.error} isEmpty={!reports.data?.length} emptyMessage="No field report filed yet." onRetry={() => void reports.refetch()}>
                  <div className="space-y-4">
                    {reports.data?.map((r) => (
                      <article key={r.id} className="rounded-lg border border-gov-border p-4 text-sm">
                        <header className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">{r.reportNo}</p><Pill tone={findingTone(r.finding)}>{label(r.finding)}</Pill>
                        </header>
                        <dl className="mt-3 grid gap-4 sm:grid-cols-3">
                          <Field k="Visited" v={fmtDate(r.visitDate)} /><Field k="Officer" v={r.fieldOfficerName} />
                          <Field k="Recommended" v={<span className="tabular-nums">{inr(r.recommendedAmount)} <span className="font-normal text-text-secondary">({a.requestedAmount ? Math.round((r.recommendedAmount / a.requestedAmount) * 100) : 0}% of requested)</span></span>} />
                        </dl>
                        <p className="mt-3 whitespace-pre-wrap text-text-primary">{r.remarks}</p>
                        {r.photoFileIds.length > 0 && (
                          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Evidence photos">
                            {r.photoFileIds.map((f, i) => (
                              <li key={f} className="overflow-hidden rounded-lg border border-gov-border bg-slate-50">
                                <Photo fileId={f} className="block h-32 w-full" />
                                <p className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-text-secondary"><Camera size={12} aria-hidden="true" />Photo {i + 1}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>))}
                  </div>
                </QueryState>
              </Section>

              <Section title="Status history" bodyClassName="p-0">
                <QueryState isLoading={hist.isLoading} isError={hist.isError} error={hist.error} isEmpty={!hist.data?.length} onRetry={() => void hist.refetch()}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50"><tr><th className={TH}>Date</th><th className={TH}>Action</th><th className={TH}>Transition</th><th className={TH}>By</th><th className={TH}>Comment</th></tr></thead>
                      <tbody className="divide-y divide-gov-border">{hist.data?.map((h) => (
                        <tr key={h.id}>
                          <td className={`${TD} whitespace-nowrap text-text-secondary`}>{fmtDate(h.occurredAt)}</td>
                          <td className={`${TD} font-medium`}>{label(h.action)}</td>
                          <td className={`${TD} text-text-secondary`}>{label(h.fromStatus)} → {label(h.toStatus)}</td>
                          <td className={TD}>{h.actorName ?? 'System'}{h.actorRole && <span className="block text-xs text-text-secondary">{label(h.actorRole)}</span>}</td>
                          <td className={`${TD} text-text-secondary`}>{h.comment ?? '—'}</td>
                        </tr>))}</tbody>
                    </table>
                  </div>
                </QueryState>
              </Section>

              {!!steps.data?.length && (
                <Section title="Verification steps" bodyClassName="p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50"><tr><th className={TH}>Level</th><th className={TH}>Decision</th><th className={TH}>Officer</th><th className={TH}>Date</th><th className={TH}>Remark</th></tr></thead>
                    <tbody className="divide-y divide-gov-border">{steps.data.map((s) => (
                      <tr key={s.id}>
                        <td className={TD}>{label(s.level)}</td><td className={`${TD} font-medium`}>{label(s.decision)}</td><td className={TD}>{s.officerName ?? '—'}</td>
                        <td className={`${TD} text-text-secondary`}>{fmtDate(s.createdAt)}</td><td className={`${TD} text-text-secondary`}>{s.publicRemark ?? '—'}</td>
                      </tr>))}</tbody>
                  </table>
                </Section>
              )}
            </div>

            <aside className="space-y-6">
              <Section title="Application details">
                <dl className="-my-2 divide-y divide-gov-border">
                  <Row k="Status" v={<span className="flex flex-wrap justify-end gap-1"><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>{a.escalatedAt && <Pill tone="red">Escalated</Pill>}</span>} />
                  <Row k="Requested" v={inr(a.requestedAmount)} /><Row k="Approved" v={inr(a.approvedAmount)} />
                  <Row k="Scheme" v={a.schemeCode} /><Row k="Region" v={a.regionCode} />
                  <Row k="Submitted" v={fmtDate(a.submittedAt)} /><Row k="Days since submitted" v={a.submittedAt ? daysSince(a.submittedAt) : null} />
                  {a.status === 'FIELD_PENDING' && <Row k="Waiting on visit" v={`${daysSince(a.pendingSince)} days`} />}
                  <Row k="Eligibility score" v={a.eligibilityScore ?? 'Visible after you file a report'} />
                  <Row k="Escalations" v={a.escalationCount} /><Row k="Assigned officer" v={a.assignedFieldOfficerName} />
                  {a.decidedAt && <Row k="Decided" v={fmtDate(a.decidedAt)} />}
                </dl>
              </Section>
              {a.lastPublicRemark && <Section title="Last remark"><p className="text-sm text-text-primary">{a.lastPublicRemark}</p></Section>}
              {canReport && (
                <Section title="Next step" description="This application is waiting on your site visit">
                  <Button asChild className="w-full"><Link to={`/field/applications/${a.id}/verify`}><ClipboardCheck size={16} className="mr-1.5" aria-hidden="true" />Start verification</Link></Button>
                </Section>
              )}
            </aside>
          </div>
        </>
      )}
    </QueryState>
  );
}
