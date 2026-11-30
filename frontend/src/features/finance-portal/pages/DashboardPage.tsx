import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Banknote, CalendarClock, CheckCircle2, Landmark } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { ALL_STATUSES, financeApi, fmtDate, formatINR, openDueDays, totals } from '../api';
import type { Tranche } from '../api';
import { Bar, Heading, Pill, Section, Stat, TD, TH } from '../../beneficiary-portal/ui';
import { DuePill } from '../ui';
import { BudgetChart } from '../charts';

const sum = (rows: Tranche[]) => rows.reduce((s, t) => s + Number(t.amount), 0);
const queueTag = (t: Tranche) =>
  t.status === 'RELEASED' ? <Pill tone="blue">Awaiting payment</Pill> : t.releasable ? <Pill tone="green">Ready to release</Pill> : <Pill tone="amber">Blocked</Pill>;

export default function DashboardPage() {
  const regional = useQuery({ queryKey: ['fin', 'analytics', 'regional', '', ''], queryFn: () => financeApi.regional() });
  const tranches = useQuery({ queryKey: ['fin', 'tranches', 'all'], queryFn: () => financeApi.tranches(ALL_STATUSES) });
  const approvals = useQuery({ queryKey: ['fin', 'approvals'], queryFn: () => financeApi.approvals() });
  const rows = regional.data ?? [];
  const budget = totals(rows);
  const usedPct = budget.allocated ? ((budget.committed + budget.disbursed) / budget.allocated) * 100 : 0;

  const all = tranches.data ?? [];
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const pending = all.filter((t) => t.status === 'PENDING');
  const released = all.filter((t) => t.status === 'RELEASED');
  const paid = all.filter((t) => t.status === 'PAID');
  const releasedThisMonth = all.filter((t) => (t.status === 'RELEASED' || t.status === 'PAID') && t.releasedAt?.startsWith(month));
  const ready = pending.filter((t) => t.releasable);
  // Action queue: every open tranche, soonest due first (undated last).
  const queue = [...pending, ...released].sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'));
  const overdue = queue.filter((t) => (openDueDays(t, now) ?? 0) < 0).length;
  const tv = (v: number) => (tranches.isLoading ? '—' : tranches.isError ? 'n/a' : formatINR(v));

  return (
    <>
      <Heading eyebrow="Finance" title="Dashboard" hint="Budget position across your regions and tranches awaiting action." />
      <QueryState isLoading={regional.isLoading} isError={regional.isError} error={regional.error} isEmpty={!rows.length}
        emptyMessage="No regional budgets have been allocated yet." onRetry={() => void regional.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={Landmark} label="Budget allocated" value={<span data-testid="kpi-Allocated">{formatINR(budget.allocated)}</span>}
              hint={<><Bar pct={usedPct} /><p className="mt-1.5">{Math.round(usedPct)}% used · <span data-testid="kpi-Remaining" className="tabular-nums">{formatINR(budget.remaining)}</span> remaining</p></>} />
            <Stat icon={Banknote} label="Released this month" value={tv(sum(releasedThisMonth))} hint={`${releasedThisMonth.length} tranche${releasedThisMonth.length === 1 ? '' : 's'}`} />
            <Stat icon={CalendarClock} label="Pending release" value={tv(sum(pending))} hint={`${ready.length} ready · ${pending.length - ready.length} blocked`} />
            <Stat icon={CheckCircle2} label="Paid to date" value={tv(sum(paid))} hint={`${released.length} awaiting payment confirmation`} />
          </div>

          <Section title="Disbursed vs remaining by region"
            description={<>Disbursed <span data-testid="kpi-Disbursed" className="tabular-nums">{formatINR(budget.disbursed)}</span> · committed <span data-testid="kpi-Committed" className="tabular-nums">{formatINR(budget.committed)}</span> of {formatINR(budget.allocated)}</>}>
            <BudgetChart rows={rows} />
          </Section>
        </div>
      </QueryState>

      <Section className="mt-6" title="Awaiting finance approval" description={`${approvals.data?.totalElements ?? 0} application(s) forwarded by district · oldest first`} bodyClassName="overflow-x-auto p-0"
        action={<Button asChild size="sm" variant="outline"><Link to="/finance/approvals">Open approvals</Link></Button>}>
        <QueryState isLoading={approvals.isLoading} isError={approvals.isError} error={approvals.error} isEmpty={!approvals.data?.content.length}
          emptyMessage="No applications are awaiting finance approval." skeletonRows={3} onRetry={() => void approvals.refetch()}>
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr><th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Pending since</th><th className={`${TH} text-right`}>Approved amount</th><th className={TH}></th></tr></thead>
            <tbody className="divide-y divide-gov-border">{(approvals.data?.content ?? []).slice(0, 5).map((a) => (
              <tr key={a.id} className="hover:bg-slate-50">
                <td className={TD}><Link className="font-medium text-gov-blue hover:underline" to={`/finance/approvals/${a.id}`}>{a.referenceNo}</Link></td>
                <td className={TD}><span className="block">{a.beneficiaryFullName}</span><span className="text-xs text-text-secondary">{a.schemeName}</span></td>
                <td className={`${TD} tabular-nums text-text-secondary`}>{fmtDate(a.pendingSince)}</td>
                <td className={`${TD} text-right tabular-nums`}>{formatINR(a.approvedAmount ?? a.requestedAmount)}</td>
                <td className={TD}><Button asChild size="sm"><Link to={`/finance/approvals/${a.id}`}>Review</Link></Button></td>
              </tr>))}</tbody>
          </table>
        </QueryState>
      </Section>

      <Section className="mt-6" title="Action queue" description={`${queue.length} open tranches · ${overdue} overdue`} bodyClassName="overflow-x-auto p-0"
        action={<Button asChild size="sm" variant="outline"><Link to="/finance/disbursements">All disbursements</Link></Button>}>
        <QueryState isLoading={tranches.isLoading} isError={tranches.isError} error={tranches.error} isEmpty={!queue.length}
          emptyMessage="No tranches are due or awaiting release." skeletonRows={3} onRetry={() => void tranches.refetch()}>
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr><th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Tranche</th><th className={TH}>Due</th><th className={`${TH} text-right`}>Amount</th><th className={TH}>Next action</th></tr></thead>
            <tbody className="divide-y divide-gov-border">{queue.slice(0, 8).map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className={TD}><Link className="font-medium text-gov-blue hover:underline" to={`/finance/applications/${t.applicationId}`}>{t.referenceNo}</Link></td>
                <td className={TD}><span className="block">{t.beneficiaryName}</span><span className="text-xs text-text-secondary">{t.schemeName}</span></td>
                <td className={`${TD} tabular-nums`}>#{t.sequence}</td>
                <td className={TD}><div className="flex items-center gap-2"><span className="tabular-nums text-text-secondary">{fmtDate(t.dueAt)}</span><DuePill days={openDueDays(t, now)} /></div></td>
                <td className={`${TD} text-right tabular-nums`}>{formatINR(t.amount)}</td>
                <td className={TD}>{queueTag(t)}{t.status === 'PENDING' && !t.releasable && t.blockedReason && <span className="mt-1 block max-w-56 text-xs text-text-secondary">{t.blockedReason}</span>}</td>
              </tr>))}</tbody>
          </table>
        </QueryState>
      </Section>
    </>
  );
}
