import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bell, CheckCircle2, ClipboardCheck, ClipboardList, Hourglass, MapPin } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { daysSince, useUnreadCount, workload } from '../api';
import { WorkloadChart } from '../charts';
import { Bar, Heading, Pill, STAGES, Section, Stat, stageIndex, useAssigned, usePendingQueue } from '../ui';

const NEGATIVE = ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'];
// Grid item that stretches the Stat card and keeps a stable test hook.
const Tile = ({ id, children }: { id: string; children: ReactNode }) => <div className="grid" data-testid={`stat-${id}`}>{children}</div>;

// No dashboard endpoint exists: every figure is derived from the assigned list, the work queue and the unread count.
export default function DashboardPage() {
  const assigned = useAssigned();
  const queue = usePendingQueue();
  const unread = useUnreadCount();
  const all = assigned.data?.content ?? [];
  const pending = queue.data?.content ?? [];
  const w = workload(all, pending);
  const total = assigned.data?.totalElements ?? 0;
  const pendingTotal = queue.data?.totalElements ?? 0;
  const pipeline = STAGES.map((_, i) => all.filter((a) => stageIndex(a.status) === i).length);
  const closedOut = all.filter((a) => NEGATIVE.includes(a.status)).length;
  const oldest = pending.slice(0, 6);

  return (
    <>
      <Heading eyebrow="Field verification" title="Dashboard" hint="Your assigned applications, the site visits waiting on you, and how long they have waited."
        action={<>
          <Button asChild variant="outline"><Link to="/field/notifications"><Bell size={16} className="mr-1.5" aria-hidden="true" />Notifications{unread.data ? ` (${unread.data})` : ''}</Link></Button>
          <Button asChild><Link to="/field/applications?status=FIELD_PENDING">Open pending visits</Link></Button>
        </>} />
      <QueryState isLoading={assigned.isLoading || queue.isLoading} isError={assigned.isError || queue.isError} error={assigned.error ?? queue.error} isEmpty={false}
        onRetry={() => { void assigned.refetch(); void queue.refetch(); }}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile id="Assigned applications"><Stat icon={ClipboardList} label="Assigned applications" value={total} hint={`${pendingTotal} pending · ${w.filed} report${w.filed === 1 ? '' : 's'} filed`} /></Tile>
            <Tile id="Pending verification"><Stat icon={MapPin} label="Pending verification" value={pendingTotal} hint={pendingTotal ? `Average wait ${w.avgDays} days` : 'No site visits waiting'} /></Tile>
            <Tile id="Reports filed"><Stat icon={ClipboardCheck} label="Reports filed" value={w.filed}
              hint={<><Bar pct={all.length ? (w.filed / all.length) * 100 : 0} /><p className="mt-1.5">{all.length ? Math.round((w.filed / all.length) * 100) : 0}% of assigned applications</p></>} /></Tile>
            <Tile id="Overdue (escalated)"><Stat icon={AlertTriangle} label="Overdue (escalated)" value={w.escalated} hint={pendingTotal ? `Oldest visit waiting ${w.oldestDays} days` : 'Nothing overdue'} /></Tile>
          </div>

          <div className="grid gap-6 xl:grid-cols-5">
            <Section className="xl:col-span-3" title="Action queue" bodyClassName="p-0"
              description={oldest.length ? `Oldest ${oldest.length} of ${pendingTotal} pending site visits, longest waiting first` : 'Nothing pending'}
              action={<Link className="text-xs font-medium text-gov-blue hover:underline" to="/field/applications?status=FIELD_PENDING">View all</Link>}>
              {oldest.length ? (
                <ul className="divide-y divide-gov-border">
                  {oldest.map((a) => {
                    const d = daysSince(a.pendingSince);
                    const urgent = a.escalatedAt != null;
                    return (
                      <li key={a.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${urgent ? 'bg-red-50 text-status-red' : 'bg-gov-blue/10 text-gov-blue'}`}>
                          {urgent ? <AlertTriangle size={16} aria-hidden="true" /> : <Hourglass size={16} aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <Link className="block text-sm font-medium text-gov-blue hover:underline" to={`/field/applications/${a.id}`}>{a.referenceNo}</Link>
                          <span className="block truncate text-xs text-text-secondary">{a.beneficiaryFullName} · {a.schemeName}{a.regionCode ? ` · ${a.regionCode}` : ''}</span>
                        </span>
                        {urgent ? <Pill tone="red">Escalated</Pill> : d > 14 && <Pill tone="amber">Ageing</Pill>}
                        <span className="w-20 text-right text-xs tabular-nums text-text-secondary">{d} days pending</span>
                        <Link to={`/field/applications/${a.id}/verify`} className="text-slate-300 hover:text-gov-blue" aria-label={`Verify ${a.referenceNo}`}><ArrowRight size={16} /></Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="flex items-center gap-2 px-5 py-8 text-sm text-text-secondary"><CheckCircle2 size={18} className="text-status-green" aria-hidden="true" />Nothing waiting for a site visit.</p>}
            </Section>

            <Section className="xl:col-span-2" title="Verification workload" description="Pending site visits by days waiting since assignment">
              {pending.length ? <WorkloadChart data={w.buckets} /> : <p className="py-10 text-center text-sm text-text-secondary">No pending visits.</p>}
            </Section>
          </div>

          <Section title="Assignments by stage" description="Where the applications you were assigned sit in the workflow now">
            <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gov-border bg-gov-border sm:grid-cols-3 lg:grid-cols-6">
              {STAGES.map((s, i) => (
                <li key={s} className="bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{i + 1}. {s}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{pipeline[i]}</p>
                </li>
              ))}
              <li className="bg-slate-50 p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">Rejected / closed</p><p className="mt-1 text-2xl font-semibold tabular-nums text-text-secondary">{closedOut}</p></li>
            </ol>
          </Section>
        </div>
      </QueryState>
    </>
  );
}
