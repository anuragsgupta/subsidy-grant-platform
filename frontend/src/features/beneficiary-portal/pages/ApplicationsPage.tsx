import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, CircleDot, Clock, FileCheck2, Search, XCircle } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { appliedBySchemeId, daysUntil, inr, inrCompact, label, portalApi, useMyApplications, useMyEligibility, useMyProfile } from '../api';
import { fmtDate } from '../../field-portal/api';
import { Bar, Heading, NeedProfile, Pill, Section, Segmented, Stat, Stepper, TD, TH, errMsg, stageIndex, stageName, statusTone } from '../ui';

const FILTERS = ['All', 'In review', 'Approved', 'Rejected'] as const;
type Filter = (typeof FILTERS)[number];
const bucket = (status: string): Filter => {
  const i = stageIndex(status);
  return i === 4 ? 'Approved' : i !== undefined ? 'In review' : status === 'DRAFT' ? 'All' : 'Rejected';
};

export function ApplicationListPage() {
  const q = useMyApplications();
  const [filter, setFilter] = useState<Filter>('All');
  const [term, setTerm] = useState('');
  const all = [...(q.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const counts = { All: all.length, 'In review': 0, Approved: 0, Rejected: 0 } as Record<Filter, number>;
  all.forEach((a) => { const b = bucket(a.status); if (b !== 'All') counts[b] += 1; });
  const needle = term.trim().toLowerCase();
  const rows = all.filter((a) => (filter === 'All' || bucket(a.status) === filter) && (!needle || `${a.referenceNo} ${a.schemeName}`.toLowerCase().includes(needle)));
  const requested = all.reduce((s, a) => s + a.requestedAmount, 0);
  const approved = all.reduce((s, a) => s + (a.approvedAmount ?? 0), 0);
  return (
    <>
      <Heading title="My applications" hint="Track every grant application from submission to approval." action={<Button asChild><Link to="/beneficiary/applications/new">New application</Link></Button>} />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage="You have not applied to any scheme yet.">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={FileCheck2} label="Total applications" value={all.length} hint={`${counts['In review']} in review`} />
            <Stat icon={CheckCircle2} label="Approved" value={counts.Approved} hint={all.length ? `${Math.round((counts.Approved / all.length) * 100)}% approval rate` : undefined} />
            <Stat icon={Clock} label="Requested" value={inrCompact(requested)} hint={inr(requested)} />
            <Stat icon={CircleDot} label="Approved value" value={inrCompact(approved)} hint={requested ? <><Bar pct={(approved / requested) * 100} /><p className="mt-1.5">{Math.round((approved / requested) * 100)}% of requested</p></> : undefined} />
          </div>
          <Section title="Applications" description={`${rows.length} of ${all.length} shown`} bodyClassName="overflow-x-auto p-0"
            action={<div className="flex flex-wrap items-center gap-2">
              <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
                <Input aria-label="Search applications" placeholder="Search reference or scheme" className="h-8 w-56 pl-8 text-xs" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
              <Segmented label="Filter by status" value={filter} onChange={setFilter} options={FILTERS} counts={counts} />
            </div>}>
            {rows.length ? (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>Reference</th><th className={TH}>Scheme</th><th className={`${TH} text-right`}>Requested</th><th className={`${TH} text-right`}>Approved</th><th className={TH}>Submitted</th><th className={TH}>Stage</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Actions</span></th></tr></thead>
                <tbody className="divide-y divide-gov-border">{rows.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className={`${TD} font-medium`}>{a.referenceNo}</td>
                    <td className={TD}><span className="block">{a.schemeName}</span><span className="text-xs text-text-secondary">{a.schemeCode}</span></td>
                    <td className={`${TD} text-right tabular-nums`}>{inr(a.requestedAmount)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{a.approvedAmount != null ? inr(a.approvedAmount) : <span className="text-text-secondary">Pending</span>}</td>
                    <td className={`${TD} text-text-secondary`}>{fmtDate(a.submittedAt)}</td>
                    <td className={TD}>{stageName(a.status) ? <div className="flex items-center gap-2"><Stepper status={a.status} compact /><span className="text-xs text-text-secondary">{stageName(a.status)}</span></div> : '—'}</td>
                    <td className={TD}><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill></td>
                    <td className={`${TD} text-right`}><Button asChild size="sm" variant="outline"><Link to={`/beneficiary/applications/${a.id}`}>Track</Link></Button></td>
                  </tr>))}</tbody>
              </table>
            ) : <p className="p-8 text-center text-sm text-text-secondary">No applications match this filter.</p>}
          </Section>
        </div>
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
  const elig = useMyEligibility();
  const applied = appliedBySchemeId(useMyApplications().data);
  const schemes = useQuery({ queryKey: ['bp', 'schemes', 'OPEN'], queryFn: () => portalApi.schemes('OPEN') });
  const scheme = schemes.data?.find((s) => s.id === schemeId);
  const mine = elig.data?.find((e) => e.schemeId === schemeId);
  const n = Number(amount);
  const outOfRange = !!scheme && amount !== '' && (n < scheme.minGrantAmount || n > scheme.maxGrantAmount);
  const apply = useMutation({
    mutationFn: () => portalApi.apply(schemeId, n),
    onSuccess: async (a) => { await client.invalidateQueries({ queryKey: ['bp'] }); navigate(`/beneficiary/applications/${a.id}`); },
  });
  const left = daysUntil(scheme?.endDate);
  return (
    <>
      <Link className="mb-3 inline-flex items-center gap-1 text-sm text-gov-blue hover:underline" to="/beneficiary/applications"><ArrowLeft size={14} />Applications</Link>
      <Heading title="New application" hint="Choose an open scheme and the grant amount you are requesting." />
      <QueryState isLoading={profile.isLoading || schemes.isLoading} isError={profile.isError || schemes.isError} error={profile.error ?? schemes.error} isEmpty={false} onRetry={() => { void profile.refetch(); void schemes.refetch(); }}>
        {profile.data === null ? <NeedProfile /> : (
          <div className="grid gap-6 lg:grid-cols-3">
            <Section className="lg:col-span-2" title="Application details" description="Your profile details are attached automatically.">
              <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); apply.mutate(); }}>
                <label className="block space-y-1.5 text-sm font-medium">Scheme
                  <select required className="h-9 w-full rounded-md border border-gov-border bg-white px-3 text-sm" value={schemeId} onChange={(e) => setSchemeId(e.target.value)}>
                    <option value="">Choose a scheme</option>{schemes.data?.map((s) => <option key={s.id} value={s.id} disabled={applied.has(s.id)}>{s.name}{applied.has(s.id) ? ' (already applied)' : ''}</option>)}
                  </select></label>
                <label className="block space-y-1.5 text-sm font-medium">Requested amount (₹)
                  <Input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  {scheme && <span className="block text-xs font-normal text-text-secondary">Allowed: {inr(scheme.minGrantAmount)} – {inr(scheme.maxGrantAmount)}</span>}
                  {outOfRange && <span role="alert" className="block text-xs text-red-700">Amount is outside the scheme&apos;s grant range.</span>}</label>
                {apply.isError && <p role="alert" className="text-sm text-red-700">{errMsg(apply.error, 'Application failed.')}</p>}
                <Button type="submit" disabled={apply.isPending || !schemeId || !amount || outOfRange}>{apply.isPending ? 'Submitting…' : 'Submit application'}</Button>
              </form>
            </Section>
            <Section title="Scheme summary" description={scheme ? scheme.code : 'Select a scheme to see details'}>
              {scheme ? (
                <dl className="space-y-4 text-sm">
                  <div><dt className="text-xs text-text-secondary">Scheme</dt><dd className="font-medium">{scheme.name}</dd></div>
                  <div><dt className="text-xs text-text-secondary">Grant range</dt><dd className="font-medium tabular-nums">{inr(scheme.minGrantAmount)} – {inr(scheme.maxGrantAmount)}</dd></div>
                  <div><dt className="text-xs text-text-secondary">Closes</dt><dd className="font-medium">{fmtDate(scheme.endDate)}{left !== null && left >= 0 && <span className="ml-2 text-xs font-normal text-text-secondary">({left} days left)</span>}</dd></div>
                  {mine && <div><dt className="text-xs text-text-secondary">Your eligibility score</dt>
                    <dd className="mt-1 space-y-1.5"><div className="flex items-center justify-between"><span className="text-lg font-semibold tabular-nums">{mine.score}/100</span><Pill tone={mine.eligible ? 'green' : 'red'}>{mine.eligible ? 'Eligible' : 'Not eligible'}</Pill></div>
                      <Bar pct={mine.score} tone={mine.eligible ? 'bg-status-green' : 'bg-status-red'} track={mine.eligible ? 'bg-emerald-100' : 'bg-red-100'} />
                      {!mine.eligible && <p className="text-xs text-red-700">This application is likely to be rejected.</p>}</dd></div>}
                </dl>
              ) : <p className="text-sm text-text-secondary">No scheme selected.</p>}
            </Section>
          </div>
        )}
      </QueryState>
    </>
  );
}

const historyIcon = (status: string) => {
  const t = statusTone(status);
  return t === 'green' ? <CheckCircle2 size={16} className="text-status-green" aria-hidden="true" /> : t === 'red' ? <XCircle size={16} className="text-status-red" aria-hidden="true" /> : <CircleDot size={16} className="text-gov-blue" aria-hidden="true" />;
};

export function ApplicationDetailPage() {
  const { id = '' } = useParams();
  const app = useQuery({ queryKey: ['bp', 'application', id], queryFn: () => portalApi.application(id) });
  const history = useQuery({ queryKey: ['bp', 'application', id, 'history'], queryFn: () => portalApi.history(id) });
  const a = app.data;
  const since = a?.submittedAt ? -(daysUntil(a.submittedAt) ?? 0) : null;
  const timeline = [...(history.data ?? [])].sort((x, y) => y.occurredAt.localeCompare(x.occurredAt));
  return (
    <>
      <Link className="mb-3 inline-flex items-center gap-1 text-sm text-gov-blue hover:underline" to="/beneficiary/applications"><ArrowLeft size={14} />Applications</Link>
      <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={!a} onRetry={() => void app.refetch()} emptyMessage="Application not found.">
        {a && (
          <div className="space-y-6">
            <Heading eyebrow={a.schemeCode} title={a.referenceNo} hint={`${a.schemeName}${since !== null ? ` · submitted ${since === 0 ? 'today' : `${since} day${since === 1 ? '' : 's'} ago`}` : ''}`}
              action={<><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>
                {['APPROVED', 'CLOSED'].includes(a.status) && <Button asChild variant="outline" size="sm"><Link to="/beneficiary/disbursements">View disbursements</Link></Button>}</>} />
            {stageName(a.status) && <Section title="Progress" description={`Currently at: ${stageName(a.status)}`}><Stepper status={a.status} /></Section>}
            {a.lastPublicRemark && <p role="note" className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"><span className="font-semibold">Latest remark: </span>{a.lastPublicRemark}</p>}
            <div className="grid gap-6 lg:grid-cols-3">
              <Section className="lg:col-span-2" title="Status history" description={`${timeline.length} event${timeline.length === 1 ? '' : 's'}, newest first`}>
                {timeline.length ? (
                  <ol className="relative space-y-5 border-l border-gov-border pl-6">
                    {timeline.map((h) => (
                      <li key={h.id} className="relative">
                        <span className="absolute -left-[33px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white">{historyIcon(h.toStatus)}</span>
                        <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{label(h.toStatus)}</p><span className="text-xs text-text-secondary">{new Date(h.occurredAt).toLocaleString('en-IN')}</span></div>
                        <p className="text-xs text-text-secondary">{label(h.action)}{h.fromStatus && ` · from ${label(h.fromStatus)}`}</p>
                        {h.publicRemark && <p className="mt-1.5 rounded-md bg-slate-50 p-2 text-sm">{h.publicRemark}</p>}
                      </li>))}
                  </ol>
                ) : <p className="text-sm text-text-secondary">{history.isLoading ? 'Loading…' : history.isError ? 'History unavailable.' : 'No history yet.'}</p>}
              </Section>
              <Section title="Summary">
                <dl className="space-y-4 text-sm">
                  <div className="flex justify-between"><dt className="text-text-secondary">Requested</dt><dd className="font-medium tabular-nums">{inr(a.requestedAmount)}</dd></div>
                  <div className="flex justify-between"><dt className="text-text-secondary">Approved</dt><dd className="font-medium tabular-nums">{inr(a.approvedAmount)}</dd></div>
                  {a.approvedAmount != null && <div><Bar pct={(a.approvedAmount / a.requestedAmount) * 100} tone="bg-status-green" track="bg-emerald-100" /><p className="mt-1 text-xs text-text-secondary">{Math.round((a.approvedAmount / a.requestedAmount) * 100)}% of request approved</p></div>}
                  <div className="flex justify-between"><dt className="text-text-secondary">Eligibility score</dt><dd className="font-medium tabular-nums">{a.eligibilityScore ?? '—'}{a.eligibilityScore != null && '/100'}</dd></div>
                  <div className="flex justify-between"><dt className="text-text-secondary">Current level</dt><dd className="font-medium">{label(a.currentLevel)}</dd></div>
                  <div className="flex justify-between"><dt className="text-text-secondary">Created</dt><dd className="font-medium">{fmtDate(a.createdAt)}</dd></div>
                  <div className="flex justify-between"><dt className="text-text-secondary">Submitted</dt><dd className="font-medium">{fmtDate(a.submittedAt)}</dd></div>
                  {a.decidedAt && <div className="flex justify-between"><dt className="text-text-secondary">Decided</dt><dd className="font-medium">{fmtDate(a.decidedAt)}</dd></div>}
                  {a.decisionComment && <div><dt className="text-text-secondary">Decision comment</dt><dd className="mt-1 rounded-md bg-slate-50 p-2">{a.decisionComment}</dd></div>}
                </dl>
              </Section>
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
