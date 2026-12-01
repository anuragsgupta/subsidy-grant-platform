import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, Files, Percent, Search } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { FORWARDED, REJECTED, approvalRate, daysSince, districtApi, inr, label } from '../api';
import type { DRow } from '../api';
import { Bar, Heading, Pill, RiskPill, Section, Segmented, Stat, Stepper, TABLE, TD, TH, stageName, statusTone } from '../ui';

/** Column header cell with optional right-alignment. */
const Col = ({ children, right, srOnly }: { children: ReactNode; right?: boolean; srOnly?: boolean }) => (
  <th className={`${TH}${right ? ' text-right' : ''}`} scope="col">
    {srOnly ? <span className="sr-only">{children}</span> : children}
  </th>
);

// Segment -> list status param (comma list = status set); null = the /queue endpoint.
const SEGMENTS = { 'Review queue': null, All: '', 'District review': 'DISTRICT_REVIEW', 'Second review': 'SECOND_REVIEW', Forwarded: FORWARDED, Rejected: REJECTED } as const;
type Seg = keyof typeof SEGMENTS;
const KEYS = Object.keys(SEGMENTS) as Seg[];

/** Score and field-report presence are not on the list DTO, so each row reads them (shared cache with the detail page). */
function RowMeta({ id }: { id: string }) {
  // shortcut: 2 requests per visible row (page size 20); upgrade when the summary DTO carries eligibilityScore + hasFieldReport.
  const app = useQuery({ queryKey: ['fp', 'dapp', id], queryFn: () => districtApi.application(id) });
  const reports = useQuery({ queryKey: ['fp', 'reports', id], queryFn: () => districtApi.reports(id) });
  const score = app.data?.eligibilityScore;
  const n = reports.data?.length ?? 0;
  return (
    <>
      <td className={`${TD} text-right tabular-nums`}>{score == null ? <span className="text-text-secondary">—</span> : score}</td>
      <td className={TD}>{reports.isLoading ? <span className="text-text-secondary">…</span> : reports.isError ? <span className="text-text-secondary">—</span>
        : n ? <Pill tone="green">{n > 1 ? `${n} reports` : 'Filed'}</Pill> : <Pill>None</Pill>}</td>
    </>
  );
}

export default function ApplicationListPage() {
  const [params, setParams] = useSearchParams();
  const queueMode = params.get('queue') === '1';
  const status = params.get('status') ?? '';
  const search = params.get('search') ?? '';
  const page = Number(params.get('page') ?? 0);
  const [text, setText] = useState(search);
  const seg: Seg = queueMode ? 'Review queue' : KEYS.find((k) => SEGMENTS[k] === status) ?? 'All';
  const choose = (s: Seg) => { const v = SEGMENTS[s]; setParams(v === null ? { queue: '1' } : { ...(v ? { status: v } : {}), ...(search ? { search } : {}) }); };
  const go = (k: string, v: string) => { const n = new URLSearchParams(params); n.delete('queue'); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setParams(n); };
  const q = useQuery({
    queryKey: ['fp', 'dapps', queueMode, status, search, page],
    queryFn: () => (queueMode ? districtApi.queue(page) : districtApi.list({ status, search, page })),
  });
  const totals = useQueries({
    queries: KEYS.map((k) => ({
      queryKey: ['fp', 'dapps', 'count', k],
      queryFn: () => (SEGMENTS[k] === null ? districtApi.queue(0, 1) : districtApi.list({ status: SEGMENTS[k] ?? '', size: 1 })),
    })),
  });
  const counts = Object.fromEntries(KEYS.map((k, i) => [k, totals[i].data?.totalElements])) as Partial<Record<Seg, number>>;
  const rate = approvalRate(counts.Forwarded ?? 0, counts.Rejected ?? 0);
  const rows: DRow[] = q.data?.content ?? [];

  return (
    <>
      <Heading eyebrow="District review" title="Applications" hint="Every application in your region. The review queue lists district and second reviews, oldest first." />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={ClipboardCheck} label="In review queue" value={counts['Review queue'] ?? '—'} hint={`${counts['District review'] ?? 0} district · ${counts['Second review'] ?? 0} second review`} />
          <Stat icon={Files} label="Applications in region" value={counts.All ?? '—'} hint="All statuses" />
          <Stat icon={CheckCircle2} label="Approved / forwarded" value={counts.Forwarded ?? '—'} hint="Finance review, budget hold, approved, closed" />
          <Stat icon={Percent} label="Approval rate" value={rate == null ? '—' : `${rate}%`} hint={<><Bar pct={rate ?? 0} /><p className="mt-1.5">{counts.Rejected ?? 0} rejected</p></>} />
        </div>
        <Section title={seg} description={q.data ? `${rows.length} of ${q.data.totalElements} shown${search && !queueMode ? ` · matching “${search}”` : ''}` : undefined} bodyClassName="overflow-x-auto p-0"
          action={<div className="flex flex-wrap items-center gap-2">
            <form className="relative" role="search" onSubmit={(e) => { e.preventDefault(); go('search', text.trim()); }}>
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <Input aria-label="Search" placeholder="Reference or beneficiary, Enter" className="h-8 w-56 pl-8 text-xs" value={text} onChange={(e) => setText(e.target.value)} />
            </form>
            <Segmented label="Filter applications" value={seg} onChange={choose} options={KEYS} counts={counts} />
          </div>}>
          <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length} onRetry={() => void q.refetch()}
            emptyMessage={search ? `No applications match “${search}”.` : seg === 'Review queue' ? 'The review queue is empty — nothing is waiting for a district decision.' : 'No applications in this view.'}>
            <table className={TABLE}>
              <caption className="sr-only">{seg} — applications in your region</caption>
              <thead className="bg-slate-50"><tr>
                <Col>Reference</Col><Col>Beneficiary</Col><Col>Scheme</Col><Col right>Requested</Col>
                <Col right>Score</Col><Col>Field report</Col><Col>Stage</Col><Col right>Days waiting</Col><Col>Risk</Col><Col>Status</Col>
                <Col srOnly>Actions</Col>
              </tr></thead>
              <tbody className="divide-y divide-gov-border">{rows.map((a) => {
                const days = a.pendingSince ? daysSince(a.pendingSince) : null;
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className={TD}><Link to={`/district/applications/${a.id}`} className="font-medium text-gov-blue hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-gov-blue rounded-sm">{a.referenceNo}</Link></td>
                    <td className={TD}>{a.beneficiaryFullName}</td>
                    <td className={TD}><span className="block">{a.schemeName}</span><span className="text-xs text-text-secondary">{a.schemeCode}</span></td>
                    <td className={`${TD} text-right tabular-nums`}>{inr(a.requestedAmount)}</td>
                    <RowMeta id={a.id} />
                    <td className={TD}><span className="flex flex-col gap-1.5"><Stepper status={a.status} compact /><span className="text-xs text-text-secondary">{stageName(a.status) ?? label(a.status)}</span></span></td>
                    <td className={`${TD} text-right tabular-nums ${days != null && days > 14 ? 'font-semibold text-red-700' : ''}`}>{days ?? <span className="text-text-secondary">—</span>}</td>
                    <td className={TD}><RiskPill tier={a.riskTier} /></td>
                    <td className={TD}><div className="flex flex-wrap gap-1"><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>{a.escalatedAt && <Pill tone="red">Escalated</Pill>}</div></td>
                    <td className={`${TD} text-right`}><Button asChild size="sm" variant="outline"><Link to={`/district/applications/${a.id}`}>Open</Link></Button></td>
                  </tr>
                );
              })}</tbody>
            </table>
            <div className="flex items-center justify-between border-t border-gov-border px-4 py-3 text-xs text-text-secondary">
              <span className="tabular-nums">Page {(q.data?.currentPage ?? 0) + 1} of {Math.max(1, q.data?.totalPages ?? 1)} ({q.data?.totalElements ?? 0} total)</span>
              <span className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => { const n = new URLSearchParams(params); n.set('page', String(page - 1)); setParams(n); }}>Previous</Button>
                <Button size="sm" variant="outline" disabled={!q.data || q.data.last} onClick={() => { const n = new URLSearchParams(params); n.set('page', String(page + 1)); setParams(n); }}>Next</Button>
              </span>
            </div>
          </QueryState>
        </Section>
      </div>
    </>
  );
}
