import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Gauge, IndianRupee, ListChecks, Search } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { appliedBySchemeId, daysUntil, inr, inrCompact, label, portalApi, useMyApplications, useMyEligibility } from '../api';
import type { AppSummary, SchemeEligibility, SchemeSummary } from '../api';
import { fmtDate } from '../../field-portal/api';
import { Bar, Heading, Panel, Pill, Section, Segmented, Stat, TD, TH } from '../ui';

const closing = (s: SchemeSummary) => {
  const left = daysUntil(s.endDate);
  if (s.status !== 'OPEN' || left === null) return null;
  return { left, text: left < 0 ? 'Closed' : left === 0 ? 'Closes today' : `Closes in ${left} day${left === 1 ? '' : 's'}` };
};

/** Score, closing window and applied state for one scheme — shared by list and detail. */
function SchemeMeta({ s, elig, app }: { s: SchemeSummary; elig?: SchemeEligibility; app?: AppSummary }) {
  const c = closing(s);
  return (
    <div className="flex flex-wrap gap-2">
      {elig && <Pill tone={elig.eligible ? 'green' : 'red'}>Your score {elig.score}</Pill>}
      {c && <Pill tone={c.left <= 14 ? 'amber' : 'slate'}>{c.text}</Pill>}
      {app && <Pill tone="blue">Applied</Pill>}
    </div>
  );
}

const FILTERS = ['Open', 'All', 'Eligible'] as const;
type Filter = (typeof FILTERS)[number];

export function SchemeListPage() {
  const q = useQuery({ queryKey: ['bp', 'schemes'], queryFn: () => portalApi.schemes() });
  const elig = useMyEligibility();
  const apps = useMyApplications();
  const [filter, setFilter] = useState<Filter>('Open');
  const [term, setTerm] = useState('');
  const scores = new Map((elig.data ?? []).map((e) => [e.schemeId, e]));
  const applied = appliedBySchemeId(apps.data);
  const all = [...(q.data ?? [])].sort((a, b) => Number(b.status === 'OPEN') - Number(a.status === 'OPEN') || a.endDate.localeCompare(b.endDate));
  const match: Record<Filter, (s: SchemeSummary) => boolean> = { Open: (s) => s.status === 'OPEN', All: () => true, Eligible: (s) => !!scores.get(s.id)?.eligible };
  const needle = term.trim().toLowerCase();
  const rows = all.filter((s) => match[filter](s) && (!needle || `${s.name} ${s.code}`.toLowerCase().includes(needle)));
  const counts = { Open: all.filter(match.Open).length, All: all.length, Eligible: all.filter(match.Eligible).length };
  return (
    <>
      <Heading title="Grant schemes" hint="Open schemes first, closing soonest at the top. Your score is computed from your profile." />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage="No schemes available.">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented label="Filter schemes" value={filter} onChange={setFilter} options={FILTERS} counts={counts} />
            <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <Input aria-label="Search schemes" placeholder="Search name or code" className="h-9 w-64 pl-8 text-sm" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
          </div>
          {rows.length ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((s) => {
                const e = scores.get(s.id);
                return (
                  <Panel key={s.id} className="flex flex-col p-0 transition-shadow hover:shadow-md">
                    <div className="flex-1 p-5">
                      <div className="flex items-start justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{s.code}</p><h2 className="mt-0.5 font-semibold leading-snug">{s.name}</h2></div><Pill tone={s.status === 'OPEN' ? 'green' : 'slate'}>{label(s.status)}</Pill></div>
                      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div><dt className="text-xs text-text-secondary">Grant range</dt><dd className="font-medium tabular-nums">{inrCompact(s.minGrantAmount)} – {inrCompact(s.maxGrantAmount)}</dd></div>
                        <div><dt className="text-xs text-text-secondary">Closes</dt><dd className="font-medium">{fmtDate(s.endDate)}</dd></div>
                      </dl>
                      {e && <div className="mt-4"><div className="mb-1 flex justify-between text-xs"><span className="text-text-secondary">Your eligibility</span><span className="font-semibold tabular-nums">{e.score}/100</span></div>
                        <Bar pct={e.score} tone={e.eligible ? 'bg-status-green' : 'bg-status-red'} track={e.eligible ? 'bg-emerald-100' : 'bg-red-100'} /></div>}
                      <div className="mt-4"><SchemeMeta s={s} app={applied.get(s.id)} /></div>
                    </div>
                    <div className="border-t border-gov-border bg-slate-50/60 px-5 py-3"><Button asChild variant="outline" size="sm"><Link to={`/beneficiary/schemes/${s.id}`}>View details</Link></Button></div>
                  </Panel>
                );
              })}
            </div>
          ) : <Panel className="py-10 text-center text-sm text-text-secondary">No schemes match this filter.</Panel>}
        </div>
      </QueryState>
    </>
  );
}

export function SchemeDetailPage() {
  const { id = '' } = useParams();
  const scheme = useQuery({ queryKey: ['bp', 'scheme', id], queryFn: () => portalApi.scheme(id) });
  const criteria = useQuery({ queryKey: ['bp', 'scheme', id, 'criteria'], queryFn: () => portalApi.criteria(id) });
  const elig = useMyEligibility();
  const apps = useMyApplications();
  const s = scheme.data;
  const mine = elig.data?.find((e) => e.schemeId === id);
  const app = appliedBySchemeId(apps.data).get(id);
  const totalWeight = (criteria.data ?? []).reduce((n, c) => n + c.weight, 0);
  const c = s && closing(s);
  const action = app ? <Button asChild variant="outline"><Link to={`/beneficiary/applications/${app.id}`}>Track {app.referenceNo}</Link></Button>
    : s?.status === 'OPEN' ? <Button asChild><Link to={`/beneficiary/applications/new?schemeId=${id}`}>Apply</Link></Button> : <Pill>{label(s?.status)}</Pill>;
  return (
    <>
      <Link className="mb-3 inline-flex items-center gap-1 text-sm text-gov-blue hover:underline" to="/beneficiary/schemes"><ArrowLeft size={14} />Schemes</Link>
      <QueryState isLoading={scheme.isLoading} isError={scheme.isError} error={scheme.error} isEmpty={!s} onRetry={() => void scheme.refetch()} emptyMessage="Scheme not found.">
        {s && (
          <div className="space-y-6">
            <Heading eyebrow={s.code} title={s.name} hint={s.description ?? undefined} action={action} />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={IndianRupee} label="Grant range" value={`${inrCompact(s.minGrantAmount)} – ${inrCompact(s.maxGrantAmount)}`} hint={`${inr(s.minGrantAmount)} to ${inr(s.maxGrantAmount)}`} />
              <Stat icon={CalendarClock} label="Application window" value={c ? c.text : label(s.status)} hint={`${fmtDate(s.startDate)} – ${fmtDate(s.endDate)}`} />
              <Stat icon={Gauge} label="Your score" value={mine ? `${mine.score}/100` : '—'} hint={mine ? <Pill tone={mine.eligible ? 'green' : 'red'}>{mine.eligible ? 'Eligible' : 'Not eligible'}</Pill> : 'Not scored (scheme not open or no profile)'} />
              <Stat icon={ListChecks} label="Eligibility rules" value={criteria.data?.length ?? '—'} hint={`${criteria.data?.filter((x) => x.mandatory).length ?? 0} mandatory`} />
            </div>
            {app && <div><SchemeMeta s={s} app={app} /></div>}
            <Section title="Eligibility rules" description="Each rule carries a weight; your score is the weighted share of rules you meet." bodyClassName="overflow-x-auto p-0">
              {criteria.data?.length ? (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50"><tr><th className={TH}>Rule</th><th className={TH}>Type</th><th className={TH}>Weight</th><th className={TH}>Your result</th></tr></thead>
                  <tbody className="divide-y divide-gov-border">{criteria.data.map((cr) => {
                    const r = mine?.criterionResults.find((x) => x.criterionId === cr.id);
                    const share = totalWeight ? (cr.weight / totalWeight) * 100 : 0;
                    return (
                      <tr key={cr.id}>
                        <td className={TD}>{cr.description || `${label(cr.attribute)} ${cr.operator} ${cr.threshold}`}<span className="block text-xs text-text-secondary">{label(cr.attribute)}</span></td>
                        <td className={TD}>{cr.mandatory ? <Pill tone="amber">Mandatory</Pill> : <span className="text-xs text-text-secondary">Weighted</span>}</td>
                        <td className={`${TD} w-40`}><div className="flex items-center gap-2"><div className="flex-1"><Bar pct={share} /></div><span className="w-10 text-right text-xs tabular-nums">{Math.round(share)}%</span></div></td>
                        <td className={TD}>{r ? <Pill tone={r.passed ? 'green' : 'red'}>{r.passed ? 'Met' : 'Not met'}</Pill> : <span className="text-xs text-text-secondary">—</span>}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              ) : <p className="p-5 text-sm text-text-secondary">{criteria.isLoading ? 'Loading…' : 'No published rules.'}</p>}
            </Section>
          </div>
        )}
      </QueryState>
    </>
  );
}
