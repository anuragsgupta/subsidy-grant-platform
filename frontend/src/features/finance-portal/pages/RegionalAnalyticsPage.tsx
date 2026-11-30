import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Landmark, ListChecks, PiggyBank } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { financeApi, formatINR, totals } from '../api';
import { Bar, Heading, Pill, Section, Stat, TD, TH } from '../../beneficiary-portal/ui';
import { BudgetChart, ComplianceChart } from '../charts';

const pct = (n: number | null | undefined) => (n == null ? '—' : `${Number(n)}%`);
const share = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

export default function RegionalAnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const schemeId = params.get('schemeId') ?? '';
  const regionId = params.get('regionId') ?? '';
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const schemes = useQuery({ queryKey: ['fin', 'opts', 'schemes'], queryFn: financeApi.schemes, staleTime: 300_000 });
  const regions = useQuery({ queryKey: ['fin', 'opts', 'regions'], queryFn: financeApi.regions, staleTime: 300_000 });
  const q = useQuery({ queryKey: ['fin', 'analytics', 'regional', schemeId, regionId], queryFn: () => financeApi.regional({ schemeId, regionId }) });
  const rows = q.data ?? [];
  const t = totals(rows);
  const verified = rows.reduce((s, r) => s + r.verifiedMilestones, 0);
  const milestones = rows.reduce((s, r) => s + r.totalMilestones, 0);
  const overdue = rows.reduce((s, r) => s + r.overdueMilestones, 0);
  // Ranked by compliance rate; regions with no rate yet sort last.
  const ranked = [...rows].sort((a, b) => (b.complianceRate == null ? -1 : Number(b.complianceRate)) - (a.complianceRate == null ? -1 : Number(a.complianceRate)));
  const select = 'h-8 rounded-md border border-gov-border bg-white px-2 text-xs';

  return (
    <>
      <Heading eyebrow="Finance" title="Regional analytics" hint="Budget utilisation and milestone compliance per region."
        action={<div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs text-text-secondary">Scheme
            <select className={select} value={schemeId} onChange={(e) => setFilter('schemeId', e.target.value)} disabled={schemes.isLoading}>
              <option value="">All schemes</option>
              {schemes.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-text-secondary">Region
            <select className={select} value={regionId} onChange={(e) => setFilter('regionId', e.target.value)} disabled={regions.isLoading}>
              <option value="">All regions</option>
              {regions.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          {(schemes.isError || regions.isError) && (
            <p role="alert" className="flex items-center gap-2 text-sm text-red-700">
              Could not load filter options.
              <Button size="sm" variant="outline" onClick={() => { void schemes.refetch(); void regions.refetch(); }}>Retry</Button>
            </p>
          )}
        </div>} />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length}
        emptyMessage="No regional data matches these filters." onRetry={() => void q.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={Landmark} label="Allocated" value={formatINR(t.allocated)} hint={`${rows.length} region${rows.length === 1 ? '' : 's'}`} />
            <Stat icon={Banknote} label="Disbursed" value={formatINR(t.disbursed)}
              hint={<><Bar pct={share(t.disbursed, t.allocated)} /><p className="mt-1.5">{Math.round(share(t.disbursed, t.allocated))}% of allocation</p></>} />
            <Stat icon={PiggyBank} label="Remaining" value={formatINR(t.remaining)} hint={`${formatINR(t.committed)} committed`} />
            <Stat icon={ListChecks} label="Milestones verified" value={`${verified} / ${milestones}`} hint={overdue ? <Pill tone="red">{overdue} overdue</Pill> : 'None overdue'} />
          </div>

          <Section title="Budget by region" description="Each column is a region's allocation: disbursed, committed and remaining.">
            <BudgetChart rows={rows} />
          </Section>

          <div className="grid gap-6 lg:grid-cols-5">
            <Section className="lg:col-span-3" title="Compliance rate by region" description="Regions with no verified or overdue milestones have no rate and are not plotted.">
              <ComplianceChart rows={rows} />
            </Section>
            <Section className="lg:col-span-2" title="Ranking" description="Best compliance first" bodyClassName="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>#</th><th className={TH}>Region</th><th className={`${TH} text-right`}>Rate</th><th className={`${TH} text-right`}>Overdue</th></tr></thead>
                <tbody className="divide-y divide-gov-border tabular-nums">{ranked.map((r, i) => (
                  <tr key={r.regionId}>
                    <td className={`${TD} text-text-secondary`}>{r.complianceRate == null ? '—' : i + 1}</td>
                    <td className={`${TD} font-medium`}>{r.regionName}</td>
                    <td className={`${TD} text-right`}>{pct(r.complianceRate)}</td>
                    <td className={`${TD} text-right`}>{r.overdueMilestones ? <Pill tone="red">{r.overdueMilestones}</Pill> : 0}</td>
                  </tr>))}</tbody>
              </table>
            </Section>
          </div>

          <Section title="Regional detail" bodyClassName="overflow-x-auto p-0">
            <table className="w-full min-w-[60rem] text-sm">
              <thead className="bg-slate-50"><tr>
                <th className={TH}>Region</th><th className={`${TH} text-right`}>Allocated</th><th className={`${TH} text-right`}>Committed</th>
                <th className={`${TH} text-right`}>Disbursed</th><th className={`${TH} text-right`}>Remaining</th><th className={TH}>Utilisation</th>
                <th className={`${TH} text-right`}>Milestones verified</th><th className={`${TH} text-right`}>Overdue</th><th className={`${TH} text-right`}>Compliance rate</th>
              </tr></thead>
              <tbody className="divide-y divide-gov-border tabular-nums">{rows.map((r) => {
                const used = share(Number(r.committed) + Number(r.disbursed), Number(r.allocated));
                return (
                  <tr key={r.regionId} className="hover:bg-slate-50">
                    <td className={`${TD} font-medium`}>{r.regionName}</td>
                    <td className={`${TD} text-right`}>{formatINR(r.allocated)}</td>
                    <td className={`${TD} text-right`}>{formatINR(r.committed)}</td>
                    <td className={`${TD} text-right`}>{formatINR(r.disbursed)}</td>
                    <td className={`${TD} text-right`}>{formatINR(r.remaining)}</td>
                    <td className={`${TD} w-36`}><Bar pct={used} /><span className="mt-1 block text-xs text-text-secondary">{Math.round(used)}% used</span></td>
                    <td className={`${TD} text-right`}>{r.verifiedMilestones} / {r.totalMilestones}</td>
                    <td className={`${TD} text-right`}>{r.overdueMilestones}</td>
                    <td className={`${TD} text-right`} data-testid={`compliance-${r.regionId}`}>{pct(r.complianceRate)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </Section>
        </div>
      </QueryState>
    </>
  );
}
