import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardCheck, Hourglass, Landmark, PauseCircle, CheckCircle2, Wallet } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { AGE_BANDS, SLA_DAYS, approvalAmount, approvalStats, daysSince, financeApi, fmtDate, formatINR, totals } from '../api';
import { Bar, Heading, Pill, Section, Stat, TD, TH } from '../ui';
import { RiskPill } from '../../district-portal/ui';

const waitTone = (d: number) => (d > 14 ? 'red' as const : d > SLA_DAYS ? 'amber' as const : 'slate' as const);

export default function ApprovalsPage() {
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['fin', 'approvals'], queryFn: () => financeApi.approvals() });
  const regional = useQuery({ queryKey: ['fin', 'analytics', 'regional', '', ''], queryFn: () => financeApi.regional() });
  const onHold = useQuery({ queryKey: ['fin', 'count', 'BUDGET_HOLD'], queryFn: () => financeApi.countByStatus('BUDGET_HOLD') });
  const approved = useQuery({ queryKey: ['fin', 'count', 'APPROVED'], queryFn: () => financeApi.countByStatus('APPROVED') });

  const rows = q.data?.content ?? [];
  const budget = totals(regional.data ?? []);
  const s = approvalStats(rows, budget.remaining);
  const needle = search.trim().toLowerCase();
  const shown = rows.filter((a) => !needle || `${a.referenceNo} ${a.beneficiaryFullName} ${a.schemeName} ${a.regionCode ?? ''}`.toLowerCase().includes(needle));
  const n = (v: number | undefined) => (v == null ? '—' : v.toLocaleString('en-IN'));

  return (
    <>
      <Heading eyebrow="Finance review" title="Approvals"
        hint="Applications forwarded by district officers. Approving creates the disbursement schedule, or puts the application on budget hold if funds are short." />

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={ClipboardCheck} label="Awaiting approval" value={q.isLoading ? '—' : n(q.data?.totalElements)}
            hint={`${s.highRisk} high risk · ${s.escalated} escalated`} />
          <Stat icon={Wallet} label="Amount awaiting approval" value={formatINR(s.pending)} hint={`Average ${formatINR(s.average)} per application`} />
          <Stat icon={Hourglass} label="Oldest wait" value={`${s.oldest} day${s.oldest === 1 ? '' : 's'}`}
            hint={<span className={s.overSla ? 'text-red-700' : undefined}>{s.overSla} over the {SLA_DAYS}-day target</span>} />
          <Stat icon={Landmark} label="Budget after approving all" value={regional.isLoading ? '—' : formatINR(s.afterApproval)}
            hint={<><Bar pct={s.coveragePct} tone={s.afterApproval < 0 ? 'bg-status-red' : 'bg-gov-blue'} /><p className="mt-1.5">
              {s.afterApproval < 0 ? 'Not enough budget to approve everything' : `${formatINR(budget.remaining)} remaining today`}</p></>} />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Section title="Waiting time" description="How long applications have been in finance review">
            <ul className="space-y-3 text-sm">{AGE_BANDS.map((band, i) => (
              <li key={band}>
                <div className="mb-1 flex justify-between"><span className="text-text-secondary">{band}</span><span className="font-medium tabular-nums">{s.bands[i]}</span></div>
                <Bar pct={s.count ? (s.bands[i] / s.count) * 100 : 0} tone={i >= 2 ? 'bg-amber-500' : 'bg-gov-blue'} />
              </li>))}</ul>
          </Section>
          <Section title="Pipeline" description="Where finance-stage applications stand" className="lg:col-span-2">
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat icon={ClipboardCheck} label="In finance review" value={n(q.data?.totalElements)} />
              <Stat icon={PauseCircle} label="On budget hold" value={n(onHold.data)} hint="Resumed by admin when funds are added" />
              <Stat icon={CheckCircle2} label="Approved to date" value={n(approved.data)} hint={<Link className="text-gov-blue hover:underline" to="/finance/disbursements">View disbursements</Link>} />
            </div>
          </Section>
        </div>

        {s.afterApproval < 0 && (
          <p role="note" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            Pending approvals total {formatINR(s.pending)} but only {formatINR(budget.remaining)} of budget remains. Some approvals will go on budget hold.
          </p>
        )}

        <Section title="Approval queue" description={`${shown.length} of ${rows.length} shown · oldest waiting first`} bodyClassName="overflow-x-auto p-0"
          action={<Input aria-label="Search approvals" placeholder="Search reference, beneficiary, scheme…" className="h-8 w-64" value={search} onChange={(e) => setSearch(e.target.value)} />}>
          <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!shown.length}
            emptyMessage={rows.length ? 'No applications match your search.' : 'No applications are awaiting finance approval.'} onRetry={() => void q.refetch()}>
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="bg-slate-50"><tr>
                <th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Region</th><th className={TH}>Risk</th>
                <th className={`${TH} text-right`}>Requested</th><th className={`${TH} text-right`}>District approved</th><th className={TH}>Waiting</th><th className={TH} />
              </tr></thead>
              <tbody className="divide-y divide-gov-border">{shown.map((a) => {
                const d = daysSince(a.pendingSince);
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className={TD}><Link className="font-medium text-gov-blue hover:underline" to={`/finance/approvals/${a.id}`}>{a.referenceNo}</Link>
                      {a.escalatedAt && <span className="ml-2"><Pill tone="red">Escalated</Pill></span>}</td>
                    <td className={TD}><span className="block">{a.beneficiaryFullName}</span><span className="text-xs text-text-secondary">{a.schemeName}</span></td>
                    <td className={TD}>{a.regionCode ?? '—'}</td>
                    <td className={TD}><RiskPill tier={a.riskTier} /></td>
                    <td className={`${TD} text-right tabular-nums text-text-secondary`}>{formatINR(a.requestedAmount)}</td>
                    <td className={`${TD} text-right font-medium tabular-nums`}>{formatINR(approvalAmount(a))}</td>
                    <td className={TD}><Pill tone={waitTone(d)}>{d} day{d === 1 ? '' : 's'}</Pill><span className="mt-0.5 block text-xs text-text-secondary">since {fmtDate(a.pendingSince)}</span></td>
                    <td className={`${TD} text-right`}><Button asChild size="sm"><Link to={`/finance/approvals/${a.id}`}>Review</Link></Button></td>
                  </tr>);
              })}</tbody>
            </table>
          </QueryState>
          {(q.data?.totalElements ?? 0) > rows.length && <p className="border-t border-gov-border px-5 py-2 text-xs text-text-secondary">Showing the oldest {rows.length}; stats cover these only.</p>}
        </Section>
      </div>
    </>
  );
}
