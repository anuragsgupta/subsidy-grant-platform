import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QueryState } from '../../../components/states/QueryState';
import { fieldApi, daysSince, label, useUnreadCount } from '../api';
import { Heading, Panel, Pill } from '../ui';

const Stat = ({ title, value, to }: { title: string; value: number | string; to?: string }) => (
  <Panel>
    <h2 className="text-sm font-medium text-text-secondary">{title}</h2>
    <p className="mt-2 text-3xl font-bold" data-testid={`stat-${title}`}>{value}</p>
    {to && <Link className="mt-2 inline-block text-sm text-blue-700 hover:underline" to={to}>View</Link>}
  </Panel>
);

// No dashboard endpoint exists: every figure is derived from list/queue/unread calls.
export default function DashboardPage() {
  const assigned = useQuery({ queryKey: ['fp', 'dash', 'assigned'], queryFn: () => fieldApi.list({ size: 1 }) });
  const pending = useQuery({ queryKey: ['fp', 'dash', 'pending'], queryFn: () => fieldApi.list({ status: 'FIELD_PENDING', size: 1 }) });
  const queue = useQuery({ queryKey: ['fp', 'dash', 'queue'], queryFn: () => fieldApi.queue(100) });
  const unread = useUnreadCount();
  const escalated = queue.data?.content.filter((a) => a.escalatedAt != null).length ?? 0;
  const oldest = queue.data?.content.slice(0, 5) ?? [];
  const failed = assigned.isError || pending.isError;
  return (
    <>
      <Heading title="Dashboard" hint="Your assigned applications and pending site verifications." />
      <QueryState isLoading={assigned.isLoading || pending.isLoading} isError={failed} error={assigned.error ?? pending.error} isEmpty={false}
        onRetry={() => { void assigned.refetch(); void pending.refetch(); }}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat title="Assigned applications" value={assigned.data?.totalElements ?? 0} to="/field/applications" />
          <Stat title="Pending field reports" value={pending.data?.totalElements ?? 0} to="/field/applications?status=FIELD_PENDING" />
          <Stat title="Escalated (overdue)" value={queue.isError ? '—' : escalated} />
          <Stat title="Unread notifications" value={unread.isError ? '—' : unread.data ?? 0} to="/field/notifications" />
        </div>
      </QueryState>
      <Panel className="mt-6">
        <h2 className="font-semibold">Oldest pending</h2>
        <QueryState isLoading={queue.isLoading} isError={queue.isError} error={queue.error} isEmpty={!oldest.length} emptyMessage="Nothing waiting for a site visit." onRetry={() => void queue.refetch()}>
          <ul className="mt-3 divide-y text-sm">
            {oldest.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="font-medium text-blue-700 hover:underline" to={`/field/applications/${a.id}`}>{a.referenceNo}</Link>
                <span>{a.beneficiaryFullName} · {a.schemeName}</span>
                <span className="flex items-center gap-2">
                  {a.escalatedAt && <Pill tone="red">Escalated</Pill>}
                  <span className="text-text-secondary">{daysSince(a.pendingSince)} days pending</span>
                </span>
              </li>
            ))}
          </ul>
        </QueryState>
        <p className="mt-3 text-xs text-text-secondary">Status: {label('FIELD_PENDING')} applications, oldest first.</p>
      </Panel>
    </>
  );
}
