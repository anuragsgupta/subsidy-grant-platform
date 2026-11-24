import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { fieldApi, fmtDate, inr, label } from '../api';
import { Heading, Panel, Pill, Photo, errMsg, openFile, statusTone } from '../ui';

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-text-secondary">{k}</dt><dd className="text-right font-medium">{v ?? '—'}</dd></div>;

function Documents({ beneficiaryId }: { beneficiaryId: string }) {
  const q = useQuery({ queryKey: ['fp', 'docs', beneficiaryId], queryFn: () => fieldApi.documents(beneficiaryId) });
  return (
    <Panel>
      <h2 className="font-semibold">Beneficiary documents</h2>
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} emptyMessage="No documents uploaded." onRetry={() => void q.refetch()}>
        <ul className="mt-2 divide-y text-sm">{q.data?.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 py-2">
            <span>{label(d.documentType)} · {d.originalFilename}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void openFile(d.fileId, d.originalFilename, false).catch((e) => window.alert(errMsg(e)))}>View</Button>
              <Button size="sm" variant="outline" onClick={() => void openFile(d.fileId, d.originalFilename, true).catch((e) => window.alert(errMsg(e)))}>Download</Button>
            </span>
          </li>))}</ul>
      </QueryState>
    </Panel>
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
  return (
    <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={false} onRetry={() => void app.refetch()}>
      {a && (
        <>
          <Heading title={a.referenceNo} hint={`${a.schemeName} · ${a.beneficiaryFullName}`}
            action={a.availableActions.includes('FIELD_REPORT') && <Button asChild><Link to={`/field/applications/${a.id}/verify`}>File field report</Link></Button>} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <h2 className="mb-2 font-semibold">Application</h2>
              <dl>
                <Row k="Status" v={<><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>{a.escalatedAt && <span className="ml-1"><Pill tone="red">Escalated</Pill></span>}</>} />
                <Row k="Requested" v={inr(a.requestedAmount)} /><Row k="Approved" v={inr(a.approvedAmount)} />
                <Row k="Region" v={a.regionCode} /><Row k="Submitted" v={fmtDate(a.submittedAt)} />
                <Row k="Eligibility score" v={a.eligibilityScore ?? 'Visible after you file a report'} />
                <Row k="Escalations" v={a.escalationCount} /><Row k="Assigned officer" v={a.assignedFieldOfficerName} />
                {a.lastPublicRemark && <Row k="Last remark" v={a.lastPublicRemark} />}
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
            {bid && <Documents beneficiaryId={bid} />}
            <Panel>
              <h2 className="font-semibold">Field reports</h2>
              <QueryState isLoading={reports.isLoading} isError={reports.isError} error={reports.error} isEmpty={!reports.data?.length} emptyMessage="No field report filed yet." onRetry={() => void reports.refetch()}>
                {reports.data?.map((r) => (
                  <article key={r.id} className="mt-3 rounded border p-3 text-sm">
                    <p className="font-medium">{r.reportNo} · {label(r.finding)} · visited {fmtDate(r.visitDate)} by {r.fieldOfficerName}</p>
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
                  <li key={s.id} className="py-2">{label(s.level)} · <span className="font-medium">{label(s.decision)}</span> · {s.officerName ?? '—'} · {fmtDate(s.createdAt)}{s.publicRemark ? ` · ${s.publicRemark}` : ''}</li>))}</ul>
              </Panel>
            )}
          </div>
          <Link className="mt-4 inline-block text-sm text-blue-700 hover:underline" to="/field/applications">Back to applications</Link>
        </>
      )}
    </QueryState>
  );
}
