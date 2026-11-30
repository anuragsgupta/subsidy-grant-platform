import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Banknote, ClipboardList, FileText, ListChecks, Search, ShieldCheck } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { adminApi, appsByScheme, budgetBy, fmtDate, inr, inrCompact, label, pct, total, usePipeline, useSchemes, useUtilization } from '../api';
import { Bar, Heading, Pill, Section, Segmented, Stat, TD, TH } from '../../beneficiary-portal/ui';

const FILTERS = ['All', 'OPEN', 'DRAFT', 'PAUSED', 'CLOSED'] as const;
type Filter = (typeof FILTERS)[number];
const schemeTone = (s: string) => (s === 'OPEN' ? 'green' : s === 'PAUSED' ? 'amber' : s === 'CLOSED' ? 'red' : 'slate') as 'green' | 'amber' | 'red' | 'slate';
const Meter = ({ value }: { value: number }) => (
  <div className="flex items-center gap-2"><div className="flex-1"><Bar pct={value} tone={value >= 90 ? 'bg-status-red' : 'bg-gov-blue'} track={value >= 90 ? 'bg-red-100' : 'bg-gov-blue/15'} /></div><span className="w-10 text-right text-xs tabular-nums">{value}%</span></div>
);

export function SchemeListPage() {
  const q = useSchemes();
  const util = useUtilization();
  const pipeline = usePipeline();
  const [filter, setFilter] = useState<Filter>('All');
  const [term, setTerm] = useState('');
  const all = q.data ?? [];
  const budgets = new Map(budgetBy(util.data ?? [], 'scheme').map((b) => [b.key, b]));
  const apps = appsByScheme(pipeline.data ?? []);
  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === 'All' ? all.length : all.filter((s) => s.status === f).length])) as Record<Filter, number>;
  const needle = term.trim().toLowerCase();
  const rows = all.filter((s) => (filter === 'All' || s.status === filter) && (!needle || `${s.name} ${s.code}`.toLowerCase().includes(needle)));
  const allocated = total([...budgets.values()], (b) => b.allocated);
  const used = total([...budgets.values()], (b) => b.committed + b.disbursed);
  return (
    <>
      <Heading eyebrow="Programmes" title="Schemes" hint="Every grant scheme with its status, budget use and application volume." />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!all.length} onRetry={() => void q.refetch()} emptyMessage="No schemes configured yet.">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={FileText} label="Schemes" value={all.length} hint={`${counts.OPEN} open · ${counts.DRAFT} draft`} />
            <Stat icon={ClipboardList} label="Applications" value={total([...apps.values()], (v) => v)} hint="Submitted, across all schemes" />
            <Stat icon={Banknote} label="Allocated budget" value={inrCompact(allocated)} hint={inr(allocated)} />
            <Stat icon={ShieldCheck} label="Budget used" value={`${pct(used, allocated)}%`} hint={<><Bar pct={pct(used, allocated)} /><p className="mt-1.5">{inr(used)} committed or disbursed</p></>} />
          </div>
          <Section title="All schemes" description={`${rows.length} of ${all.length} shown`} bodyClassName="overflow-x-auto p-0"
            action={<div className="flex flex-wrap items-center gap-2">
              <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
                <Input aria-label="Search schemes" placeholder="Search name or code" className="h-8 w-52 pl-8 text-xs" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
              <Segmented label="Filter by status" value={filter} onChange={setFilter} options={FILTERS} counts={counts} />
            </div>}>
            {rows.length ? (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>Scheme</th><th className={TH}>Status</th><th className={TH}>Window</th><th className={`${TH} text-right`}>Grant range</th><th className={`${TH} text-right`}>Applications</th><th className={TH}>Budget used</th></tr></thead>
                <tbody className="divide-y divide-gov-border">{rows.map((s) => {
                  const b = budgets.get(s.id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className={TD}><Link className="block font-medium text-gov-blue hover:underline" to={`/admin/schemes/${s.id}`}>{s.name}</Link><span className="text-xs text-text-secondary">{s.code}</span></td>
                      <td className={TD}><Pill tone={schemeTone(s.status)}>{label(s.status)}</Pill></td>
                      <td className={`${TD} whitespace-nowrap text-text-secondary`}>{fmtDate(s.startDate)} – {fmtDate(s.endDate)}</td>
                      <td className={`${TD} whitespace-nowrap text-right tabular-nums`}>{inr(s.minGrantAmount)} – {inr(s.maxGrantAmount)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{apps.get(s.name) ?? 0}</td>
                      <td className={`${TD} w-48`}>{b ? <Meter value={b.usedPct} /> : <span className="text-xs text-text-secondary">No budget</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            ) : <p className="p-8 text-center text-sm text-text-secondary">No schemes match this filter.</p>}
          </Section>
        </div>
      </QueryState>
    </>
  );
}

export function SchemeDetailPage() {
  const { id = '' } = useParams();
  const scheme = useQuery({ queryKey: ['admin', 'scheme', id], queryFn: () => adminApi.scheme(id) });
  const criteria = useQuery({ queryKey: ['admin', 'scheme', id, 'criteria'], queryFn: () => adminApi.criteria(id) });
  const util = useUtilization();
  const pipeline = usePipeline();
  const s = scheme.data;
  const rows = criteria.data ?? [];
  const weightSum = total(rows, (c) => c.weight);
  const regions = (util.data ?? []).filter((r) => r.schemeId === id);
  const b = budgetBy(regions, 'scheme')[0];
  return (
    <>
      <Link className="mb-3 inline-flex items-center gap-1 text-sm text-gov-blue hover:underline" to="/admin/schemes"><ArrowLeft size={14} />Schemes</Link>
      <QueryState isLoading={scheme.isLoading} isError={scheme.isError} error={scheme.error} isEmpty={false} onRetry={() => void scheme.refetch()}>
        {s && (
          <>
            <Heading eyebrow={s.code} title={s.name} hint={s.description ?? undefined} action={<Pill tone={schemeTone(s.status)}>{label(s.status)}</Pill>} />
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat icon={FileText} label="Window" value={<span className="text-base">{fmtDate(s.startDate)} – {fmtDate(s.endDate)}</span>} hint="Application period" />
                <Stat icon={Banknote} label="Grant range" value={<span className="text-base">{inr(s.minGrantAmount)} – {inr(s.maxGrantAmount)}</span>} hint="Per application" />
                <Stat icon={ClipboardList} label="Applications" value={appsByScheme(pipeline.data ?? []).get(s.name) ?? 0} hint="Submitted (drafts excluded)" />
                <Stat icon={ShieldCheck} label="Budget used" value={b ? `${b.usedPct}%` : '—'} hint={b ? <><Bar pct={b.usedPct} /><p className="mt-1.5">{inr(b.committed + b.disbursed)} of {inr(b.allocated)}</p></> : 'No budget allocated'} />
              </div>

              <Section title={<span className="flex items-center gap-2"><ListChecks size={16} aria-hidden="true" />Eligibility criteria</span>}
                description={`${rows.length} criteria · ${rows.filter((c) => c.mandatory).length} mandatory · score = weighted share of passed criteria`} bodyClassName="overflow-x-auto p-0">
                {criteria.isError ? <p className="p-5 text-sm text-red-700">Criteria unavailable.</p> : !rows.length ? <p className="p-5 text-sm text-text-secondary">{criteria.isLoading ? 'Loading…' : 'No criteria configured — every applicant passes.'}</p> : (
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50"><tr><th className={TH}>Attribute</th><th className={TH}>Operator</th><th className={TH}>Threshold</th><th className={TH}>Weight share</th><th className={TH}>Mandatory</th><th className={TH}>Description</th></tr></thead>
                    <tbody className="divide-y divide-gov-border">{rows.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className={`${TD} font-medium`}>{label(c.attribute)}</td>
                        <td className={`${TD} font-mono text-xs`}>{c.operator}</td>
                        <td className={`${TD} font-mono text-xs`}>{c.threshold}</td>
                        <td className={`${TD} w-48`}><div className="flex items-center gap-2"><div className="flex-1"><Bar pct={pct(c.weight, weightSum)} /></div><span className="w-16 text-right text-xs tabular-nums">{c.weight} · {pct(c.weight, weightSum)}%</span></div></td>
                        <td className={TD}><Pill tone={c.mandatory ? 'blue' : 'slate'}>{c.mandatory ? 'Mandatory' : 'Optional'}</Pill></td>
                        <td className={`${TD} text-text-secondary`}>{c.description ?? '—'}</td>
                      </tr>))}</tbody>
                  </table>
                )}
              </Section>

              <Section title="Budget by region" description="Allocation and use per region for this scheme" bodyClassName="overflow-x-auto p-0">
                {!regions.length ? <p className="p-5 text-sm text-text-secondary">{util.isLoading ? 'Loading…' : 'No regional budget allocated.'}</p> : (
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50"><tr><th className={TH}>Region</th><th className={`${TH} text-right`}>Allocated</th><th className={`${TH} text-right`}>Committed</th><th className={`${TH} text-right`}>Disbursed</th><th className={`${TH} text-right`}>Remaining</th><th className={TH}>Used</th></tr></thead>
                    <tbody className="divide-y divide-gov-border">{regions.map((r) => (
                      <tr key={r.regionId} className="hover:bg-slate-50">
                        <td className={`${TD} font-medium`}>{r.regionName}</td>
                        <td className={`${TD} text-right tabular-nums`}>{inr(r.allocated)}</td>
                        <td className={`${TD} text-right tabular-nums`}>{inr(r.committed)}</td>
                        <td className={`${TD} text-right tabular-nums`}>{inr(r.disbursed)}</td>
                        <td className={`${TD} text-right tabular-nums`}>{inr(r.remaining)}</td>
                        <td className={`${TD} w-48`}><Meter value={Math.round(Number(r.commitmentPct))} /></td>
                      </tr>))}</tbody>
                  </table>
                )}
              </Section>
            </div>
          </>
        )}
      </QueryState>
    </>
  );
}
