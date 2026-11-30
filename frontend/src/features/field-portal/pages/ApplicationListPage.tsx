import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardCheck, ClipboardList, Hourglass, Search } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { FILTERS, FILTER_KEYS, daysSince, fieldApi, filterCounts, filterOf, fmtDate, inr, label, workload } from '../api';
import { Heading, Pill, Section, Segmented, Stat, Stepper, TD, TH, stageName, statusTone, useAssigned, usePendingQueue } from '../ui';

export default function ApplicationListPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const search = params.get('search') ?? '';
  const page = Number(params.get('page') ?? 0);
  const [text, setText] = useState(search);
  const set = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setParams(n); };
  const q = useQuery({ queryKey: ['fp', 'apps', status, search, page], queryFn: () => fieldApi.list({ status, search, page }) });
  const assigned = useAssigned();
  const queue = usePendingQueue();
  const all = assigned.data?.content ?? [];
  const w = workload(all, queue.data?.content ?? []);
  const counts = filterCounts(all);

  return (
    <>
      <Heading eyebrow="Field verification" title="Assigned applications" hint="Every application routed to you for a site visit, newest first. Pending rows need a field report." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={ClipboardList} label="Assigned" value={assigned.data?.totalElements ?? '—'} hint={`${counts['In review']} in review · ${counts.Decided} decided`} />
        <Stat icon={Hourglass} label="Pending visits" value={queue.data?.totalElements ?? '—'} hint={`Average wait ${w.avgDays} days`} />
        <Stat icon={ClipboardCheck} label="Reports filed" value={w.filed} hint={`${all.length ? Math.round((w.filed / all.length) * 100) : 0}% of assigned`} />
        <Stat icon={AlertTriangle} label="Escalated" value={w.escalated} hint={`Oldest waiting ${w.oldestDays} days`} />
      </div>
      <Section title="Applications" description={`${q.data?.totalElements ?? 0} matching`} bodyClassName="p-0"
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Segmented label="Status filter" options={FILTER_KEYS} value={filterOf(status)} counts={assigned.isSuccess ? counts : undefined} onChange={(k) => set('status', FILTERS[k])} />
            <form role="search" className="relative" onSubmit={(e) => { e.preventDefault(); set('search', text.trim()); }}>
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <Input aria-label="Search" className="h-8 w-56 bg-white pl-8" placeholder="Reference or beneficiary" value={text} onChange={(e) => setText(e.target.value)} />
            </form>
          </div>
        }>
        <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.content.length} onRetry={() => void q.refetch()} emptyMessage="No applications match.">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Scheme</th><th className={TH}>Region</th>
                <th className={`${TH} text-right`}>Requested</th><th className={TH}>Submitted</th><th className={`${TH} text-right`}>Days assigned</th>
                <th className={TH}>Stage</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody className="divide-y divide-gov-border">{q.data?.content.map((a) => {
                const pending = a.status === 'FIELD_PENDING';
                const days = daysSince(a.submittedAt ?? a.createdAt);
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className={TD}><Link to={`/field/applications/${a.id}`} className="font-medium text-gov-blue hover:underline">{a.referenceNo}</Link></td>
                    <td className={TD}>{a.beneficiaryFullName}</td>
                    <td className={TD}>{a.schemeName}</td>
                    <td className={`${TD} text-text-secondary`}>{a.regionCode ?? '—'}</td>
                    <td className={`${TD} text-right tabular-nums`}>{inr(a.requestedAmount)}</td>
                    <td className={`${TD} text-text-secondary`}>{fmtDate(a.submittedAt)}</td>
                    <td className={`${TD} text-right tabular-nums ${pending && days > 14 ? 'font-semibold text-text-primary' : 'text-text-secondary'}`}>{days}</td>
                    <td className={TD}>{stageName(a.status) ? <div className="flex items-center gap-2"><Stepper status={a.status} compact /><span className="text-xs text-text-secondary">{stageName(a.status)}</span></div> : '—'}</td>
                    <td className={TD}><span className="flex gap-1"><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>{a.escalatedAt && <Pill tone="red">Escalated</Pill>}</span></td>
                    <td className={`${TD} text-right`}>
                      <Button asChild size="sm" variant={pending ? 'default' : 'outline'}>
                        <Link to={pending ? `/field/applications/${a.id}/verify` : `/field/applications/${a.id}`}>{pending ? 'Verify' : 'Open'}</Link>
                      </Button>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-gov-border px-5 py-3 text-sm text-text-secondary">
            <span className="tabular-nums">Page {(q.data?.currentPage ?? 0) + 1} of {Math.max(1, q.data?.totalPages ?? 1)} ({q.data?.totalElements ?? 0} total)</span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => set('page', String(page - 1))}>Previous</Button>
              <Button size="sm" variant="outline" disabled={!q.data || q.data.last} onClick={() => set('page', String(page + 1))}>Next</Button>
            </span>
          </div>
        </QueryState>
      </Section>
    </>
  );
}
