import { useState } from 'react';
import { AlertTriangle, Clock, FileSearch, ShieldAlert } from 'lucide-react';
import { QueryState } from '../../../components/states/QueryState';
import { fmtDate, label, useFlags, useMilestones } from '../api';
import { Heading, Pill, Section, Segmented, Stat, TD, TH } from '../../beneficiary-portal/ui';

const M_FILTERS = ['All', 'Overdue', 'Rejected', 'Awaiting review', 'Pending', 'Verified'] as const;
type MFilter = (typeof M_FILTERS)[number];
const M_STATUS: Record<Exclude<MFilter, 'All'>, string> = { Overdue: 'OVERDUE', Rejected: 'REJECTED', 'Awaiting review': 'SUBMITTED', Pending: 'PENDING', Verified: 'VERIFIED' };
const F_FILTERS = ['All', 'Open', 'Suspended', 'Terminated', 'Resolved'] as const;
type FFilter = (typeof F_FILTERS)[number];
const tone = (s: string) => (['OVERDUE', 'REJECTED', 'TERMINATED', 'OPEN'].includes(s) ? 'red' : ['SUSPENDED', 'EXTENDED'].includes(s) ? 'amber'
  : ['VERIFIED', 'RESOLVED'].includes(s) ? 'green' : s === 'SUBMITTED' ? 'blue' : 'slate') as 'red' | 'amber' | 'green' | 'blue' | 'slate';

export default function CompliancePage() {
  const ms = useMilestones();
  const flags = useFlags();
  const [mf, setMf] = useState<MFilter>('Overdue');
  const [ff, setFf] = useState<FFilter>('Open');
  const allM = [...(ms.data ?? [])].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const allF = flags.data?.content ?? [];
  const mCounts = Object.fromEntries(M_FILTERS.map((f) => [f, f === 'All' ? allM.length : allM.filter((m) => m.status === M_STATUS[f]).length])) as Record<MFilter, number>;
  const fCounts = Object.fromEntries(F_FILTERS.map((f) => [f, f === 'All' ? allF.length : allF.filter((x) => x.status === f.toUpperCase()).length])) as Record<FFilter, number>;
  const mRows = allM.filter((m) => mf === 'All' || m.status === M_STATUS[mf]);
  const fRows = allF.filter((x) => ff === 'All' || x.status === ff.toUpperCase());
  return (
    <>
      <Heading eyebrow="Programmes" title="Compliance" hint="Post-disbursement milestones and the flags raised when beneficiaries miss them. District officers act on flags; this view is read-only." />
      <QueryState isLoading={ms.isLoading} isError={ms.isError} error={ms.error} isEmpty={false} onRetry={() => void ms.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={ShieldAlert} label="Open flags" value={flags.isSuccess ? fCounts.Open : '—'} hint={`${fCounts.Suspended} suspended · ${fCounts.Terminated} terminated`} />
            <Stat icon={Clock} label="Overdue milestones" value={mCounts.Overdue} hint={`of ${allM.length} milestones`} />
            <Stat icon={AlertTriangle} label="Rejected evidence" value={mCounts.Rejected} hint="Awaiting resubmission" />
            <Stat icon={FileSearch} label="Awaiting review" value={mCounts['Awaiting review']} hint={`${mCounts.Verified} verified so far`} />
          </div>

          <Section title="Milestones" description={`${mRows.length} of ${allM.length} shown, earliest due first`} bodyClassName="overflow-x-auto p-0"
            action={<Segmented label="Filter milestones" value={mf} onChange={setMf} options={M_FILTERS} counts={mCounts} />}>
            {mRows.length ? (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>Application</th><th className={TH}>Beneficiary</th><th className={TH}>Scheme</th><th className={TH}>Milestone</th><th className={TH}>Due</th><th className={TH}>Submitted</th><th className={TH}>Status</th></tr></thead>
                <tbody className="divide-y divide-gov-border">{mRows.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className={`${TD} font-medium`}>{m.referenceNo}</td>
                    <td className={TD}>{m.beneficiaryName}</td>
                    <td className={`${TD} text-text-secondary`}>{m.schemeName}</td>
                    <td className={TD}><span className="block">{m.sequence}. {m.name}</span>{m.rejectionReason && <span className="text-xs text-red-700">{m.rejectionReason}</span>}</td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDate(m.dueAt)}</td>
                    <td className={`${TD} whitespace-nowrap tabular-nums text-text-secondary`}>{fmtDate(m.submittedAt)}</td>
                    <td className={TD}><Pill tone={tone(m.status)}>{label(m.status)}</Pill></td>
                  </tr>))}</tbody>
              </table>
            ) : <p className="p-8 text-center text-sm text-text-secondary">No milestones match this filter.</p>}
          </Section>

          <Section title="Compliance flags" description={flags.isSuccess ? `${fRows.length} of ${allF.length} shown` : undefined} bodyClassName="overflow-x-auto p-0"
            action={<Segmented label="Filter flags" value={ff} onChange={setFf} options={F_FILTERS} counts={fCounts} />}>
            {flags.isError ? <p className="p-5 text-sm text-red-700">Flags unavailable.</p> : fRows.length ? (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>Application</th><th className={TH}>Beneficiary</th><th className={TH}>Milestone</th><th className={TH}>Type</th><th className={TH}>Reason</th><th className={TH}>Opened</th><th className={TH}>Due</th><th className={TH}>Status</th></tr></thead>
                <tbody className="divide-y divide-gov-border">{fRows.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className={`${TD} font-medium`}>{f.referenceNo}</td>
                    <td className={TD}>{f.beneficiaryName}</td>
                    <td className={TD}>{f.milestoneName ?? '—'}</td>
                    <td className={TD}><Pill tone={tone(f.flagType)}>{label(f.flagType)}</Pill></td>
                    <td className={`${TD} text-text-secondary`}>{f.reason ?? '—'}{f.actionRemark && <span className="block text-xs">Action: {f.actionRemark}</span>}</td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDate(f.openedAt)}</td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{fmtDate(f.extendedDueAt ?? f.originalDueAt)}{f.extendedDueAt && <span className="block text-xs text-text-secondary">extended</span>}</td>
                    <td className={TD}><Pill tone={tone(f.status)}>{label(f.status)}</Pill></td>
                  </tr>))}</tbody>
              </table>
            ) : <p className="p-8 text-center text-sm text-text-secondary">{flags.isLoading ? 'Loading…' : 'No flags match this filter.'}</p>}
          </Section>
        </div>
      </QueryState>
    </>
  );
}
