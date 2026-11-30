import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, CheckCircle2, ClipboardCheck, FileCheck2, Gavel, Percent } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { FORWARDED, REJECTED, approvalRate, daysSince, districtApi, useMilestones } from '../api';
import { QueueAgeChart } from '../charts';
import { Bar, Heading, Pill, RiskPill, Section, Stat } from '../ui';

const Kpi = ({ id, ...p }: { id: string } & ComponentProps<typeof Stat>) => <div data-testid={`stat-${id}`}><Stat {...p} /></div>;
const URGENT_DAYS = 14;

// No dashboard endpoint exists: every figure is derived from queue/list/milestone calls.
export default function DashboardPage() {
  const queue = useQuery({ queryKey: ['fp', 'dd', 'queue'], queryFn: () => districtApi.queue(0, 100) });
  const first = useQuery({ queryKey: ['fp', 'dd', 'first'], queryFn: () => districtApi.list({ status: 'DISTRICT_REVIEW', size: 1 }) });
  const second = useQuery({ queryKey: ['fp', 'dd', 'second'], queryFn: () => districtApi.list({ status: 'SECOND_REVIEW', size: 1 }) });
  const fwd = useQuery({ queryKey: ['fp', 'dd', 'forwarded'], queryFn: () => districtApi.list({ status: FORWARDED, size: 100 }) });
  const rej = useQuery({ queryKey: ['fp', 'dd', 'rejected'], queryFn: () => districtApi.list({ status: REJECTED, size: 1 }) });
  const evidence = useMilestones(['SUBMITTED']);
  const all = [queue, first, second, fwd, rej, evidence];

  const rows = queue.data?.content ?? [];
  const escalated = rows.filter((a) => a.escalatedAt != null).length;
  const forwarded = fwd.data?.totalElements ?? 0;
  const rejected = rej.data?.totalElements ?? 0;
  const rate = approvalRate(forwarded, rejected);
  // pendingSince is reset on every transition, so a finance-stage row's pendingSince is the district approval time.
  const month = new Date().toISOString().slice(0, 7);
  const fwdThisMonth = (fwd.data?.content ?? []).filter((a) => ['FINANCE_REVIEW', 'BUDGET_HOLD'].includes(a.status) && a.pendingSince?.startsWith(month)).length;
  const oldestEvidence = Math.max(0, ...(evidence.data ?? []).map((m) => daysSince(m.submittedAt)));

  return (
    <>
      <Heading eyebrow="District review" title="Dashboard" hint="Your review workload at a glance — what is waiting, how long it has waited, and how decisions are trending."
        action={<Button asChild><Link to="/district/applications?queue=1">Open review queue</Link></Button>} />
      <QueryState isLoading={all.some((q) => q.isLoading)} isError={all.some((q) => q.isError)} error={all.find((q) => q.isError)?.error} isEmpty={false}
        onRetry={() => all.forEach((q) => void q.refetch())}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi id="Awaiting review" icon={ClipboardCheck} label="Awaiting review" value={queue.data?.totalElements ?? 0}
              hint={`${first.data?.totalElements ?? 0} district · ${second.data?.totalElements ?? 0} second review · ${escalated} escalated`} />
            <Kpi id="Decided" icon={Gavel} label="Decided (all time)" value={forwarded + rejected} hint={`${fwdThisMonth} forwarded to finance this month`} />
            <Kpi id="Approval rate" icon={Percent} label="Approval rate" value={rate == null ? '—' : `${rate}%`}
              hint={<><Bar pct={rate ?? 0} /><p className="mt-1.5">{forwarded} approved / forwarded · {rejected} rejected</p></>} />
            <Kpi id="Evidence awaiting review" icon={FileCheck2} label="Compliance evidence awaiting review" value={evidence.data?.length ?? 0}
              hint={evidence.data?.length ? <Link className="text-gov-blue hover:underline" to="/district/compliance">Oldest submitted {oldestEvidence} days ago</Link> : 'Nothing to verify'} />
          </div>
          {(queue.data?.totalElements ?? 0) > 100 && <p className="text-xs text-text-secondary">Escalated count and chart cover the oldest 100 queued applications only.</p>}

          <div className="grid gap-6 xl:grid-cols-5">
            <Section className="xl:col-span-3" title="Action queue" description={rows.length ? 'Oldest waiting first' : 'Nothing pending'} bodyClassName="p-0"
              action={<Link className="text-xs font-medium text-gov-blue hover:underline" to="/district/applications?queue=1">View all</Link>}>
              {rows.length ? (
                <ul className="divide-y divide-gov-border">
                  {rows.slice(0, 6).map((a) => {
                    const days = daysSince(a.pendingSince);
                    const urgent = days > URGENT_DAYS || a.escalatedAt != null;
                    return (
                      <li key={a.id}>
                        <Link to={`/district/applications/${a.id}`} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${urgent ? 'bg-red-50 text-status-red' : 'bg-gov-blue/10 text-gov-blue'}`}>
                            {urgent ? <AlertCircle size={16} aria-label="Urgent" /> : <ArrowRight size={16} aria-hidden="true" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-text-primary">{a.referenceNo}</span>
                            <span className="block truncate text-xs text-text-secondary">{a.beneficiaryFullName} · {a.schemeName}</span>
                          </span>
                          <RiskPill tier={a.riskTier} />
                          {a.escalatedAt && <Pill tone="red">Escalated</Pill>}
                          <span className="w-20 text-right text-xs tabular-nums text-text-secondary">{days} days</span>
                          <ArrowRight size={16} className="text-slate-300 group-hover:text-gov-blue" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="flex items-center gap-2 px-5 py-8 text-sm text-text-secondary"><CheckCircle2 size={18} className="text-status-green" aria-hidden="true" />Nothing waiting for review.</p>}
            </Section>
            <Section className="xl:col-span-2" title="Queue age" description="Applications by days waiting in review">
              {rows.length ? <QueueAgeChart rows={rows} /> : <p className="py-8 text-center text-sm text-text-secondary">The queue is empty.</p>}
            </Section>
          </div>
        </div>
      </QueryState>
    </>
  );
}
