import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlarmClock, Ban, CircleCheck, Hourglass, Search } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { QueryState } from '../../../components/states/QueryState';
import { ALL_STATUSES, financeApi, fmtDate, formatINR, label, matchesTranche, openDueDays } from '../api';
import type { Tranche, TrancheStatus } from '../api';
import { Heading, Pill, Section, Segmented, Stat, TD, TH, errMsg } from '../../beneficiary-portal/ui';
import { DuePill, statusTone } from '../ui';

const FILTERS = ['Pending', 'Released', 'Paid', 'Cancelled', 'All'] as const;
type Filter = (typeof FILTERS)[number];
const STATUS_OF: Record<Exclude<Filter, 'All'>, TrancheStatus> = { Pending: 'PENDING', Released: 'RELEASED', Paid: 'PAID', Cancelled: 'CANCELLED' };
type Action = { kind: 'release' | 'pay'; t: Tranche } | null;
const sum = (rows: Tranche[]) => rows.reduce((s, t) => s + Number(t.amount), 0);

export default function DisbursementsPage() {
  const [filter, setFilter] = useState<Filter>('Pending');
  const [term, setTerm] = useState('');
  const [action, setAction] = useState<Action>(null);
  const [treasuryRef, setTreasuryRef] = useState('');
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['fin', 'tranches', 'all'], queryFn: () => financeApi.tranches(ALL_STATUSES) });

  const mutation = useMutation({
    mutationFn: (a: NonNullable<Action>) => (a.kind === 'release' ? financeApi.release(a.t.id) : financeApi.confirmPayment(a.t.id, treasuryRef.trim())),
    onSuccess: (_d, a) => {
      toast.success(a.kind === 'release' ? `Tranche ${a.t.sequence} of ${a.t.referenceNo} released.` : `Payment confirmed for ${a.t.referenceNo}.`);
      setAction(null);
    },
    onError: (e) => toast.error(errMsg(e)),
    // Disbursement lists, schedules and analytics all live under the 'fin' key.
    onSettled: () => client.invalidateQueries({ queryKey: ['fin'] }),
  });

  const open = (a: NonNullable<Action>) => { setTreasuryRef(''); setAction(a); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!action || mutation.isPending || (action.kind === 'pay' && !treasuryRef.trim())) return;
    mutation.mutate(action);
  };
  const all = q.data ?? [];
  const now = new Date();
  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === 'All' ? all.length : all.filter((t) => t.status === STATUS_OF[f]).length])) as Record<Filter, number>;
  const rows = all.filter((t) => (filter === 'All' || t.status === STATUS_OF[filter]) && matchesTranche(t, term))
    .sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'));
  const pending = all.filter((t) => t.status === 'PENDING');
  const ready = pending.filter((t) => t.releasable);
  const released = all.filter((t) => t.status === 'RELEASED');
  const overdue = all.filter((t) => (openDueDays(t, now) ?? 0) < 0);

  return (
    <>
      <Heading eyebrow="Finance" title="Disbursements" hint="Release eligible tranches and record treasury payment confirmations." />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!all.length}
        emptyMessage="No disbursement tranches yet." onRetry={() => void q.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={CircleCheck} label="Ready to release" value={ready.length} hint={formatINR(sum(ready))} />
            <Stat icon={Ban} label="Blocked" value={pending.length - ready.length} hint="Pending tranches waiting on a milestone" />
            <Stat icon={Hourglass} label="Awaiting payment" value={released.length} hint={`${formatINR(sum(released))} released, unconfirmed`} />
            <Stat icon={AlarmClock} label="Overdue" value={overdue.length} hint={overdue.length ? `${formatINR(sum(overdue))} past due date` : 'Nothing past due'} />
          </div>
          <Section title="Tranches" description={`${rows.length} of ${all.length} shown · soonest due first`} bodyClassName="overflow-x-auto p-0"
            action={<div className="flex flex-wrap items-center gap-2">
              <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
                <Input aria-label="Search tranches" placeholder="Reference, beneficiary, scheme, treasury ref" className="h-8 w-64 pl-8 text-xs" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
              <Segmented label="Filter by tranche status" value={filter} onChange={setFilter} options={FILTERS} counts={counts} />
            </div>}>
            {rows.length ? (
              <table className="w-full min-w-[64rem] text-sm">
                <thead className="bg-slate-50"><tr>
                  <th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Tranche</th><th className={`${TH} text-right`}>Amount</th>
                  <th className={TH}>Due</th><th className={TH}>Milestone</th><th className={TH}>Status</th><th className={TH}>Treasury ref</th><th className={TH}>Action</th>
                </tr></thead>
                <tbody className="divide-y divide-gov-border">{rows.map((t) => (
                  <tr key={t.id} className="align-top hover:bg-slate-50">
                    <td className={TD}><Link className="font-medium text-gov-blue hover:underline" to={`/finance/applications/${t.applicationId}`}>{t.referenceNo}</Link></td>
                    <td className={TD}><span className="block">{t.beneficiaryName}</span><span className="text-xs text-text-secondary">{t.schemeName}</span></td>
                    <td className={`${TD} tabular-nums`}>#{t.sequence}</td>
                    <td className={`${TD} text-right tabular-nums`}>{formatINR(t.amount)}</td>
                    <td className={TD}><span className="block tabular-nums text-text-secondary">{fmtDate(t.dueAt)}</span>{t.status === 'PAID' ? <span className="text-xs text-text-secondary">Paid {fmtDate(t.paidAt)}</span> : <DuePill days={openDueDays(t, now)} />}</td>
                    <td className={TD}>{t.milestoneStatus ? <><span className="block text-xs">{t.milestoneName}</span><Pill tone={statusTone(t.milestoneStatus)}>{label(t.milestoneStatus)}</Pill></> : '—'}</td>
                    <td className={TD}><Pill tone={statusTone(t.status)}>{label(t.status)}</Pill></td>
                    <td className={`${TD} break-all font-mono text-xs`}>{t.treasuryReference ?? <span className="font-sans text-text-secondary">—</span>}</td>
                    <td className={TD}>
                      {t.status === 'PENDING' && (
                        <div className="flex flex-col items-start gap-1">
                          <Button size="sm" disabled={!t.releasable} onClick={() => open({ kind: 'release', t })}>Release</Button>
                          {!t.releasable && t.blockedReason && <span className="max-w-56 text-xs text-red-700">{t.blockedReason}</span>}
                        </div>
                      )}
                      {t.status === 'RELEASED' && <Button size="sm" variant="outline" onClick={() => open({ kind: 'pay', t })}>Confirm payment</Button>}
                    </td>
                  </tr>))}</tbody>
              </table>
            ) : <p className="px-5 py-10 text-center text-sm text-text-secondary">{term.trim() ? 'No tranches match your search.' : `No ${filter.toLowerCase()} tranches.`}</p>}
          </Section>
        </div>
      </QueryState>

      <Dialog open={action != null} onOpenChange={(o) => { if (!o && !mutation.isPending) setAction(null); }}>
        <DialogContent className="bg-white">
          {action && (
            <form onSubmit={submit} className="grid gap-4">
              <DialogHeader>
                <DialogTitle>{action.kind === 'release' ? 'Release tranche?' : 'Confirm treasury payment'}</DialogTitle>
                <DialogDescription>
                  {action.t.referenceNo} · Tranche {action.t.sequence}
                </DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt className="text-text-secondary">Beneficiary</dt><dd>{action.t.beneficiaryName}</dd>
                <dt className="text-text-secondary">Amount</dt><dd className="tabular-nums font-semibold">{formatINR(action.t.amount)}</dd>
              </dl>
              {action.kind === 'pay' && (
                <div className="grid gap-1">
                  <Label htmlFor="treasury-ref">Treasury reference</Label>
                  <Input id="treasury-ref" required autoFocus value={treasuryRef} onChange={(e) => setTreasuryRef(e.target.value)} />
                </div>
              )}
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setAction(null)}>Cancel</Button>
                <Button type="submit" disabled={mutation.isPending || (action.kind === 'pay' && !treasuryRef.trim())}>
                  {mutation.isPending ? 'Saving…' : action.kind === 'release' ? 'Confirm release' : 'Confirm payment'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
