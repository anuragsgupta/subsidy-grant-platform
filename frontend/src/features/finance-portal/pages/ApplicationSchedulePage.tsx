import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, CircleCheck, Layers, Wallet } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { financeApi, fmtDate, formatINR, label, openDueDays, trancheSummary } from '../api';
import { Bar, Heading, Pill, Section, Stat, TD, TH } from '../../beneficiary-portal/ui';
import { DuePill, statusTone } from '../ui';
import { DecisionPanel } from '../../district-portal/DecisionPanel';

export default function ApplicationSchedulePage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['fin', 'schedule', id], queryFn: () => financeApi.schedule(id), enabled: !!id });
  const app = useQuery({ queryKey: ['fin', 'app', id], queryFn: () => financeApi.application(id), enabled: !!id });
  const a = app.data;
  const rows = [...(q.data ?? [])].sort((a, b) => a.sequence - b.sequence);
  const first = rows[0];
  const s = trancheSummary(rows);
  const paidPct = s.scheduled ? (s.paid / s.scheduled) * 100 : 0;
  const now = new Date();
  return (
    <>
      <Heading eyebrow="Disbursement schedule" title={first?.referenceNo ?? a?.referenceNo ?? 'Disbursement schedule'}
        hint={first ? `${first.beneficiaryName} · ${first.schemeName}` : a ? `${a.beneficiaryFullName} · ${a.schemeName} · ${label(a.status)}` : undefined}
        action={<Button asChild size="sm" variant="outline"><Link to="/finance/disbursements"><ArrowLeft size={14} aria-hidden="true" />Back to disbursements</Link></Button>} />
      {a?.availableActions.includes('DECIDE') && (
        <div className="mb-6 max-w-xl">
          <p className="mb-3 text-sm text-text-secondary">Requested {formatINR(a.requestedAmount)} · district-approved {formatINR(a.approvedAmount)}</p>
          <DecisionPanel key={a.status} applicationId={a.id} level="FINANCE" riskTier={null} min={null} ceiling={Number(a.approvedAmount ?? a.requestedAmount)} />
        </div>
      )}
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length}
        emptyMessage="This application has no disbursement schedule yet." onRetry={() => void q.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={Layers} label="Scheduled" value={formatINR(s.scheduled)} hint={`${s.count} tranche${s.count === 1 ? '' : 's'}`} />
            <Stat icon={CircleCheck} label="Paid" value={formatINR(s.paid)} hint={<><Bar pct={paidPct} /><p className="mt-1.5">{s.paidCount} of {s.count} paid · {Math.round(paidPct)}%</p></>} />
            <Stat icon={Wallet} label="Remaining" value={formatINR(s.remaining)} hint={`${s.count - s.paidCount} tranche${s.count - s.paidCount === 1 ? '' : 's'} open`} />
            <Stat icon={CalendarClock} label="Next due" value={s.nextDue ? fmtDate(s.nextDue.dueAt) : '—'}
              hint={s.nextDue ? <div className="flex items-center gap-2">Tranche #{s.nextDue.sequence} · {formatINR(s.nextDue.amount)}<DuePill days={openDueDays(s.nextDue, now)} /></div> : 'Nothing left to pay'} />
          </div>
          <Section title="Tranches" description="Each tranche is released once its milestone is verified, then confirmed against a treasury reference." bodyClassName="overflow-x-auto p-0">
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="bg-slate-50"><tr>
                <th className={TH}>#</th><th className={`${TH} text-right`}>Amount</th><th className={TH}>Due</th><th className={TH}>Released</th><th className={TH}>Paid</th>
                <th className={TH}>Treasury ref</th><th className={TH}>Milestone</th><th className={TH}>Status</th>
              </tr></thead>
              <tbody className="divide-y divide-gov-border">{rows.map((t) => (
                <tr key={t.id} className="align-top hover:bg-slate-50">
                  <td className={`${TD} font-medium tabular-nums`}>{t.sequence}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatINR(t.amount)}</td>
                  <td className={TD}><span className="block tabular-nums text-text-secondary">{fmtDate(t.dueAt)}</span><DuePill days={openDueDays(t, now)} /></td>
                  <td className={`${TD} tabular-nums text-text-secondary`}>{fmtDate(t.releasedAt)}</td>
                  <td className={`${TD} tabular-nums text-text-secondary`}>{fmtDate(t.paidAt)}</td>
                  <td className={`${TD} break-all font-mono text-xs`}>{t.treasuryReference ?? <span className="font-sans text-text-secondary">—</span>}</td>
                  <td className={TD}>
                    <span className="block">{t.milestoneName ?? '—'}</span>
                    {t.milestoneStatus && <Pill tone={statusTone(t.milestoneStatus)}>{label(t.milestoneStatus)}</Pill>}
                  </td>
                  <td className={TD}>
                    <Pill tone={statusTone(t.status)}>{label(t.status)}</Pill>
                    {t.status === 'PENDING' && !t.releasable && t.blockedReason && <span className="mt-1 block max-w-56 text-xs text-red-700">{t.blockedReason}</span>}
                  </td>
                </tr>))}</tbody>
            </table>
          </Section>
        </div>
      </QueryState>
    </>
  );
}
