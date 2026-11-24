import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { districtApi, fmtDate, inr, label, levelOf } from '../api';
import { DecisionPanel } from '../DecisionPanel';
import { Heading, Panel, Pill, Photo, RiskPill, errMsg, openFile, statusTone } from '../ui';

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-text-secondary">{k}</dt><dd className="text-right font-medium">{v ?? '—'}</dd></div>;

function Documents({ beneficiaryId }: { beneficiaryId: string }) {
  const q = useQuery({ queryKey: ['fp', 'docs', beneficiaryId], queryFn: () => districtApi.documents(beneficiaryId) });
  const [fileErr, setFileErr] = useState('');
  const run = (fileId: string, name: string, download: boolean) => { setFileErr(''); openFile(fileId, name, download).catch((e) => setFileErr(errMsg(e))); };
  return (
    <Panel>
      <h2 className="font-semibold">Beneficiary documents</h2>
      {fileErr && <p role="alert" className="mt-1 text-sm text-red-700">{fileErr}</p>}
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} emptyMessage="No documents uploaded." onRetry={() => void q.refetch()}>
        <ul className="mt-2 divide-y text-sm">{q.data?.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 py-2">
            <span>{label(d.documentType)} · {d.originalFilename}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => run(d.fileId, d.originalFilename, false)}>View</Button>
              <Button size="sm" variant="outline" onClick={() => run(d.fileId, d.originalFilename, true)}>Download</Button>
            </span>
          </li>))}</ul>
      </QueryState>
    </Panel>
  );
}

function Escalate({ id }: { id: string }) {
  const client = useQueryClient();
  const [comment, setComment] = useState('');
  const m = useMutation({ mutationFn: () => districtApi.escalate(id, comment.trim()), onSuccess: () => client.invalidateQueries({ queryKey: ['fp'] }) });
  return (
    <Panel>
      <h2 className="font-semibold">Escalate</h2>
      <form className="mt-2 flex flex-wrap items-start gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) m.mutate(); }}>
        <input aria-label="Escalation comment" className="h-9 min-w-64 flex-1 rounded-md border px-3" placeholder="Reason (required)" value={comment} onChange={(e) => setComment(e.target.value)} />
        <Button type="submit" variant="outline" size="sm" disabled={!comment.trim() || m.isPending}>Escalate</Button>
      </form>
      {m.isError && <p role="alert" className="mt-1 text-sm text-red-700">{errMsg(m.error)}</p>}
    </Panel>
  );
}

export default function ApplicationDetailPage() {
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
  const level = a ? levelOf(a) : null;
  const latest = [...(reports.data ?? [])].sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  const ceiling = latest?.recommendedAmount ?? a?.requestedAmount ?? 0;
  const byId = new Map(criteria.data?.map((c) => [c.id, c]));
  // Decision panel needs reports + scheme settled so its ceiling/minimum are final when it mounts.
  const ready = !reports.isLoading && !scheme.isLoading;
  return (
    <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={false} onRetry={() => void app.refetch()}>
      {a && (
        <>
          <Heading title={a.referenceNo} hint={`${a.schemeName} · ${a.beneficiaryFullName}`} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <h2 className="mb-2 font-semibold">Application</h2>
              <dl>
                <Row k="Status" v={<><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>{a.escalatedAt && <span className="ml-1"><Pill tone="red">Escalated</Pill></span>}</>} />
                <Row k="Risk tier" v={<RiskPill tier={a.riskTier} />} /><Row k="Eligibility score" v={a.eligibilityScore} />
                <Row k="Requested" v={inr(a.requestedAmount)} /><Row k="Approved" v={inr(a.approvedAmount)} />
                <Row k="Region" v={a.regionCode} /><Row k="Submitted" v={fmtDate(a.submittedAt)} />
                <Row k="Review level" v={label(a.currentLevel)} /><Row k="Escalations" v={a.escalationCount} />
                <Row k="Field officer" v={a.assignedFieldOfficerName} />
                {a.lastPublicRemark && <Row k="Last remark" v={a.lastPublicRemark} />}
                {a.decisionComment && <Row k="Decision comment" v={a.decisionComment} />}
              </dl>
            </Panel>
            <Panel>
              <h2 className="mb-2 font-semibold">Beneficiary</h2>
              <QueryState isLoading={ben.isLoading} isError={ben.isError} error={ben.error} isEmpty={!b} onRetry={() => void ben.refetch()}>
                {b && <dl>
                  <Row k="Name" v={b.fullName} /><Row k="Type" v={label(b.beneficiaryType)} /><Row k="Phone" v={b.phone} /><Row k="Address" v={b.address} />
                  <Row k="Region" v={b.regionCode} /><Row k="Date of birth" v={fmtDate(b.dateOfBirth)} /><Row k="Gender" v={label(b.gender)} />
                  <Row k="Category" v={label(b.socialCategory)} /><Row k="Annual income" v={inr(b.annualIncome)} />
                  <Row k="Land (acres)" v={b.landHoldingAcres} /><Row k="House area (sqft)" v={b.houseAreaSqft} />
                </dl>}
              </QueryState>
            </Panel>
          </div>
          <div className="mt-4 space-y-4">
            {a.availableActions.includes('DECIDE') && level && (
              ready ? <DecisionPanel key={`${a.status}-${ceiling}`} applicationId={a.id} level={level} riskTier={a.riskTier} min={scheme.data?.minGrantAmount ?? null} ceiling={ceiling} />
                : <Panel>Loading decision form…</Panel>
            )}
            {a.availableActions.includes('ESCALATE') && <Escalate id={a.id} />}
            <Panel>
              <h2 className="font-semibold">Eligibility criteria</h2>
              <QueryState isLoading={elig.isLoading} isError={elig.isError} error={elig.error} isEmpty={!elig.data?.length} emptyMessage="No criterion results." onRetry={() => void elig.refetch()}>
                <ul className="mt-2 divide-y text-sm">{elig.data?.map((r) => {
                  const c = byId.get(r.criterionId);
                  return (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>{c ? `${label(c.attribute)} ${label(c.operator)} ${c.threshold}${c.mandatory ? ' (mandatory)' : ''}` : 'Criterion'}</span>
                      <span>Value: {r.beneficiaryValue ?? '—'} · {r.pointsAwarded} pts <Pill tone={r.passed ? 'green' : 'red'}>{r.passed ? 'Passed' : 'Failed'}</Pill></span>
                    </li>);
                })}</ul>
              </QueryState>
            </Panel>
            <Documents beneficiaryId={a.beneficiaryId} />
            <Panel>
              <h2 className="font-semibold">Field reports</h2>
              <QueryState isLoading={reports.isLoading} isError={reports.isError} error={reports.error} isEmpty={!reports.data?.length} emptyMessage="No field report filed yet." onRetry={() => void reports.refetch()}>
                {reports.data?.map((r) => (
                  <article key={r.id} className="mt-3 rounded border p-3 text-sm">
                    <p className="font-medium">Report {r.reportNo} · {label(r.finding)} · visited {fmtDate(r.visitDate)} by {r.fieldOfficerName}</p>
                    <p className="mt-1 whitespace-pre-wrap">{r.remarks}</p>
                    <p className="mt-1 text-text-secondary">Recommended amount: {inr(r.recommendedAmount)}</p>
                    {r.photoFileIds.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{r.photoFileIds.map((f) => <Photo key={f} fileId={f} />)}</div>}
                  </article>))}
              </QueryState>
            </Panel>
            <Panel>
              <h2 className="font-semibold">Status history</h2>
              <QueryState isLoading={hist.isLoading} isError={hist.isError} error={hist.error} isEmpty={!hist.data?.length} onRetry={() => void hist.refetch()}>
                <ul className="mt-2 divide-y text-sm">{hist.data?.map((h) => (
                  <li key={h.id} className="py-2"><span className="font-medium">{label(h.action)}</span> · {label(h.fromStatus)} → {label(h.toStatus)}
                    <span className="block text-text-secondary">{fmtDate(h.occurredAt)} · {h.actorName ?? 'System'}{h.actorRole ? ` (${label(h.actorRole)})` : ''}{h.comment ? ` · ${h.comment}` : ''}</span></li>))}</ul>
              </QueryState>
            </Panel>
            {!!steps.data?.length && (
              <Panel>
                <h2 className="font-semibold">Verification steps</h2>
                <ul className="mt-2 divide-y text-sm">{steps.data.map((s) => (
                  <li key={s.id} className="py-2">{label(s.level)} · <span className="font-medium">{label(s.decision)}</span> · {s.officerName ?? '—'} · {fmtDate(s.createdAt)}{s.approvedAmount != null ? ` · ${inr(s.approvedAmount)}` : ''}{s.comment ? ` · ${s.comment}` : ''}</li>))}</ul>
              </Panel>
            )}
          </div>
          <Link className="mt-4 inline-block text-sm text-blue-700 hover:underline" to="/district/applications">Back to applications</Link>
        </>
      )}
    </QueryState>
  );
}
