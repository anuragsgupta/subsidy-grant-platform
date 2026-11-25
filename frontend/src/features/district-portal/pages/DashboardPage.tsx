import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QueryState } from '../../../components/states/QueryState';
import { districtApi, daysSince, useMilestones, useUnreadCount } from '../api';
import { Heading, Panel, Pill, RiskPill } from '../ui';

const Stat = ({ title, value, to }: { title: string; value: number | string; to?: string }) => (
  <Panel>
    <h2 className="text-sm font-medium text-text-secondary">{title}</h2>
    <p className="mt-2 text-3xl font-bold" data-testid={`stat-${title}`}>{value}</p>
    {to && <Link className="mt-2 inline-block text-sm text-blue-700 hover:underline" to={to}>View</Link>}
  </Panel>
);

// No dashboard endpoint exists: every figure is derived from queue/list/unread calls.
export default function DashboardPage() {
  const queue = useQuery({ queryKey: ['fp', 'dd', 'queue'], queryFn: () => districtApi.queue(0, 100) });
  const first = useQuery({ queryKey: ['fp', 'dd', 'first'], queryFn: () => districtApi.list({ status: 'DISTRICT_REVIEW', size: 1 }) });
  const second = useQuery({ queryKey: ['fp', 'dd', 'second'], queryFn: () => districtApi.list({ status: 'SECOND_REVIEW', size: 1 }) });
  const unread = useUnreadCount();
  const evidence = useMilestones(['SUBMITTED']);
  const rows = queue.data?.content ?? [];
  const escalated = rows.filter((a) => a.escalatedAt != null).length;
  const failed = queue.isError || first.isError || second.isError || evidence.isError;
  return (
    <>
      <Heading title="Dashboard" hint="Applications waiting for your district review." />
      <QueryState isLoading={queue.isLoading || first.isLoading || second.isLoading || evidence.isLoading} isError={failed} error={queue.error ?? first.error ?? second.error ?? evidence.error} isEmpty={false}
        onRetry={() => { void queue.refetch(); void first.refetch(); void second.refetch(); void evidence.refetch(); }}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Stat title="Review queue" value={queue.data?.totalElements ?? 0} to="/district/applications?queue=1" />
          <Stat title="District review" value={first.data?.totalElements ?? 0} to="/district/applications?status=DISTRICT_REVIEW" />
          <Stat title="Second review" value={second.data?.totalElements ?? 0} to="/district/applications?status=SECOND_REVIEW" />
          <Stat title="Escalated" value={escalated} />
          <Stat title="Evidence awaiting review" value={evidence.data?.length ?? 0} to="/district/compliance" />
          <Stat title="Unread notifications" value={unread.isError ? '—' : unread.data ?? 0} to="/district/notifications" />
        </div>
        {(queue.data?.totalElements ?? 0) > 100 && <p className="mt-2 text-xs text-text-secondary">Escalated count covers the oldest 100 queued applications only.</p>}
      </QueryState>
      <Panel className="mt-6">
        <h2 className="font-semibold">Oldest waiting</h2>
        <QueryState isLoading={queue.isLoading} isError={queue.isError} error={queue.error} isEmpty={!rows.length} emptyMessage="Nothing waiting for review." onRetry={() => void queue.refetch()}>
          <ul className="mt-3 divide-y text-sm">
            {rows.slice(0, 5).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="font-medium text-blue-700 hover:underline" to={`/district/applications/${a.id}`}>{a.referenceNo}</Link>
                <span>{a.beneficiaryFullName} · {a.schemeName}</span>
                <span className="flex items-center gap-2">
                  <RiskPill tier={a.riskTier} />{a.escalatedAt && <Pill tone="red">Escalated</Pill>}
                  <span className="text-text-secondary">{daysSince(a.pendingSince)} days pending</span>
                </span>
              </li>
            ))}
          </ul>
        </QueryState>
      </Panel>
    </>
  );
}
