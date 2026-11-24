import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { inr, label, portalApi, useMyApplications, useMyProfile } from '../api';
import { Heading, NeedProfile, Panel, Pill, errMsg, statusTone } from '../ui';

export function ApplicationListPage() {
  const q = useMyApplications();
  return (
    <>
      <Heading title="My applications" action={<Button asChild><Link to="/beneficiary/applications/new">New application</Link></Button>} />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage="You have not applied to any scheme yet.">
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="p-3">Reference</th><th>Scheme</th><th>Requested</th><th>Status</th><th /></tr></thead>
            <tbody className="divide-y">{q.data?.map((a) => (
              <tr key={a.id}><td className="p-3 font-medium">{a.referenceNo}</td><td>{a.schemeName}</td><td>{inr(a.requestedAmount)}</td><td><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill></td>
                <td className="pr-3 text-right"><Button asChild size="sm" variant="outline"><Link to={`/beneficiary/applications/${a.id}`}>Track</Link></Button></td></tr>))}</tbody></table>
        </Panel>
      </QueryState>
    </>
  );
}

export function NewApplicationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [schemeId, setSchemeId] = useState(params.get('schemeId') ?? '');
  const [amount, setAmount] = useState('');
  const profile = useMyProfile();
  const schemes = useQuery({ queryKey: ['bp', 'schemes', 'OPEN'], queryFn: () => portalApi.schemes('OPEN') });
  const scheme = schemes.data?.find((s) => s.id === schemeId);
  const n = Number(amount);
  const outOfRange = !!scheme && amount !== '' && (n < scheme.minGrantAmount || n > scheme.maxGrantAmount);
  const apply = useMutation({
    mutationFn: () => portalApi.apply(schemeId, n),
    onSuccess: async (a) => { await client.invalidateQueries({ queryKey: ['bp'] }); navigate(`/beneficiary/applications/${a.id}`); },
  });
  return (
    <>
      <Heading title="New application" hint="Choose an open scheme and the grant amount you are requesting." />
      <QueryState isLoading={profile.isLoading || schemes.isLoading} isError={profile.isError || schemes.isError} error={profile.error ?? schemes.error} isEmpty={false} onRetry={() => { void profile.refetch(); void schemes.refetch(); }}>
        {profile.data === null ? <NeedProfile /> : (
          <Panel>
            <form className="max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); apply.mutate(); }}>
              <label className="block space-y-1 text-sm font-medium">Scheme
                <select required className="h-9 w-full rounded-md border bg-white px-3 text-sm" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
                  <option value="">Choose a scheme</option>{schemes.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select></label>
              <label className="block space-y-1 text-sm font-medium">Requested amount (₹)
                <Input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                {scheme && <span className="block text-xs font-normal text-slate-500">Allowed: {inr(scheme.minGrantAmount)} – {inr(scheme.maxGrantAmount)}</span>}
                {outOfRange && <span role="alert" className="block text-xs text-red-700">Amount is outside the scheme's grant range.</span>}</label>
              {apply.isError && <p role="alert" className="text-sm text-red-700">{errMsg(apply.error, 'Application failed.')}</p>}
              <Button type="submit" disabled={apply.isPending || !schemeId || !amount || outOfRange}>{apply.isPending ? 'Submitting…' : 'Submit application'}</Button>
            </form>
          </Panel>
        )}
      </QueryState>
    </>
  );
}

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const app = useQuery({ queryKey: ['bp', 'application', id], queryFn: () => portalApi.application(id) });
  const history = useQuery({ queryKey: ['bp', 'application', id, 'history'], queryFn: () => portalApi.history(id) });
  const a = app.data;
  return (
    <>
      <Link className="text-sm text-blue-700 hover:underline" to="/beneficiary/applications">&larr; Applications</Link>
      <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={!a} onRetry={() => void app.refetch()} emptyMessage="Application not found.">
        {a && (
          <div className="mt-4 space-y-4">
            <Heading title={a.referenceNo} hint={a.schemeName} action={<Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>} />
            <Panel><dl className="grid gap-4 sm:grid-cols-4 text-sm">
              <div><dt className="text-xs text-slate-500">Requested</dt><dd className="font-medium">{inr(a.requestedAmount)}</dd></div>
              <div><dt className="text-xs text-slate-500">Approved</dt><dd className="font-medium">{inr(a.approvedAmount)}</dd></div>
              <div><dt className="text-xs text-slate-500">Eligibility score</dt><dd className="font-medium">{a.eligibilityScore ?? '—'}</dd></div>
              <div><dt className="text-xs text-slate-500">Current stage</dt><dd className="font-medium">{label(a.currentLevel)}</dd></div>
            </dl>{a.lastPublicRemark && <p className="mt-4 rounded bg-blue-50 p-3 text-sm text-blue-900">{a.lastPublicRemark}</p>}</Panel>
            <Panel><h2 className="font-semibold">Status history</h2>
              {history.data?.length ? <ol className="mt-4 space-y-4 border-l pl-5">{history.data.map((h) => (
                <li key={h.id}><p className="font-medium">{label(h.toStatus)}</p><p className="text-sm text-slate-600">{label(h.action)} · {new Date(h.occurredAt).toLocaleString()}</p>{h.publicRemark && <p className="text-sm">{h.publicRemark}</p>}</li>))}</ol>
                : <p className="mt-2 text-sm text-slate-500">{history.isLoading ? 'Loading…' : history.isError ? 'History unavailable.' : 'No history yet.'}</p>}</Panel>
            <Button asChild variant="outline"><Link to="/beneficiary/disbursements">View disbursements</Link></Button>
          </div>
        )}
      </QueryState>
    </>
  );
}
