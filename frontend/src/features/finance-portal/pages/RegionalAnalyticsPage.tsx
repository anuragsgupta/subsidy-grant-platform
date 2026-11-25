import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { financeApi, formatINR } from '../api';
import { Heading, Panel } from '../ui';

const pct = (n: number | null | undefined) => (n == null ? '—' : `${Number(n)}%`);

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
  // Null compliance (no milestone outcomes yet) stays null so recharts skips the bar instead of plotting 0.
  const chart = rows.map((r) => ({ name: r.regionName, complianceRate: r.complianceRate == null ? null : Number(r.complianceRate) }));
  const select = 'h-9 rounded-md border bg-white px-2 text-sm';

  return (
    <>
      <Heading title="Regional analytics" hint="Budget utilisation and milestone compliance per region." />
      <Panel className="mb-6 flex flex-wrap items-end gap-4">
        <label className="grid gap-1 text-sm">Scheme
          <select className={select} value={schemeId} onChange={(e) => setFilter('schemeId', e.target.value)} disabled={schemes.isLoading}>
            <option value="">All schemes</option>
            {schemes.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Region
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
      </Panel>
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length}
        emptyMessage="No regional data matches these filters." onRetry={() => void q.refetch()}>
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-slate-50 text-left text-text-secondary">
              <tr>
                <th className="p-3">Region</th><th className="p-3 text-right">Allocated</th><th className="p-3 text-right">Committed</th>
                <th className="p-3 text-right">Disbursed</th><th className="p-3 text-right">Remaining</th><th className="p-3 text-right">Milestones verified</th>
                <th className="p-3 text-right">Overdue</th><th className="p-3 text-right">Compliance rate</th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {rows.map((r) => (
                <tr key={r.regionId}>
                  <td className="p-3 font-medium">{r.regionName}</td>
                  <td className="p-3 text-right">{formatINR(r.allocated)}</td>
                  <td className="p-3 text-right">{formatINR(r.committed)}</td>
                  <td className="p-3 text-right">{formatINR(r.disbursed)}</td>
                  <td className="p-3 text-right">{formatINR(r.remaining)}</td>
                  <td className="p-3 text-right">{r.verifiedMilestones} / {r.totalMilestones}</td>
                  <td className="p-3 text-right">{r.overdueMilestones}</td>
                  <td className="p-3 text-right" data-testid={`compliance-${r.regionId}`}>{pct(r.complianceRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel className="mt-6">
          <h2 className="mb-3 font-semibold">Compliance rate by region</h2>
          <p className="mb-2 text-xs text-text-secondary">Regions with no verified or overdue milestones have no rate and are not plotted.</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => (v == null ? '—' : `${v}%`)} />
                <Bar dataKey="complianceRate" name="Compliance rate" fill="#059669" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </QueryState>
    </>
  );
}
