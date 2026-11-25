import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { QueryState } from '../../../components/states/QueryState';
import { financeApi, fmtDate, formatINR, totals } from '../api';
import type { Tranche } from '../api';
import { Heading, Panel } from '../ui';

const WEEK_MS = 7 * 86_400_000;

function TrancheList({ title, rows, empty, q }: { title: string; rows: Tranche[]; empty: string; q: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown } }) {
  return (
    <Panel>
      <h2 className="font-semibold">{title}</h2>
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length} emptyMessage={empty} skeletonRows={3} onRetry={() => void q.refetch()}>
        <ul className="mt-3 divide-y text-sm">
          {rows.slice(0, 8).map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <Link className="font-medium text-blue-700 hover:underline" to={`/finance/applications/${t.applicationId}`}>{t.referenceNo}</Link>
              <span className="min-w-0 flex-1 truncate">{t.beneficiaryName} · Tranche {t.sequence}</span>
              <span className="text-text-secondary">Due {fmtDate(t.dueAt)}</span>
              <span className="tabular-nums font-medium">{formatINR(t.amount)}</span>
            </li>
          ))}
        </ul>
      </QueryState>
    </Panel>
  );
}

export default function DashboardPage() {
  const regional = useQuery({ queryKey: ['fin', 'analytics', 'regional', '', ''], queryFn: () => financeApi.regional() });
  const pending = useQuery({ queryKey: ['fin', 'tranches', 'PENDING'], queryFn: () => financeApi.tranches(['PENDING']) });
  const rows = regional.data ?? [];
  const sum = totals(rows);
  const chart = rows.map((r) => ({ name: r.regionName, Disbursed: Number(r.disbursed), Remaining: Number(r.remaining) }));
  const now = Date.now();
  const all = pending.data ?? [];
  const ready = all.filter((t) => t.releasable);
  const dueSoon = all
    .filter((t) => t.dueAt && new Date(t.dueAt).getTime() >= now && new Date(t.dueAt).getTime() <= now + WEEK_MS)
    .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
  const kpis: [string, number][] = [['Allocated', sum.allocated], ['Committed', sum.committed], ['Disbursed', sum.disbursed], ['Remaining', sum.remaining]];
  return (
    <>
      <Heading title="Dashboard" hint="Budget position across your regions and tranches awaiting action." />
      <QueryState isLoading={regional.isLoading} isError={regional.isError} error={regional.error} isEmpty={!rows.length}
        emptyMessage="No regional budgets have been allocated yet." onRetry={() => void regional.refetch()}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map(([title, value]) => (
            <Panel key={title}>
              <h2 className="text-sm font-medium text-text-secondary">{title}</h2>
              <p className="mt-2 text-2xl font-bold tabular-nums" data-testid={`kpi-${title}`}>{formatINR(value)}</p>
            </Panel>
          ))}
        </div>
        <Panel className="mt-6">
          <h2 className="mb-3 font-semibold">Disbursed vs remaining by region</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={(v: number) => formatINR(v)} tick={{ fontSize: 11 }} width={90} />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Legend />
                <Bar dataKey="Disbursed" stackId="a" fill="#1d4ed8" />
                <Bar dataKey="Remaining" stackId="a" fill="#cbd5e1" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </QueryState>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <TrancheList title="Ready to release" rows={ready} empty="No pending tranches are ready to release." q={pending} />
        <TrancheList title="Due in the next 7 days" rows={dueSoon} empty="No pending tranches fall due in the next 7 days." q={pending} />
      </div>
    </>
  );
}
