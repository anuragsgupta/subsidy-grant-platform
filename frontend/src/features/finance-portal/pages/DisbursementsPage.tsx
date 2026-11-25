import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { QueryState } from '../../../components/states/QueryState';
import { financeApi, fmtDate, formatINR, label } from '../api';
import type { Tranche, TrancheStatus } from '../api';
import { Heading, Panel, Pill, errMsg, statusTone } from '../ui';

const TABS: [TrancheStatus, string][] = [['PENDING', 'Pending'], ['RELEASED', 'Released'], ['PAID', 'Paid']];
type Action = { kind: 'release' | 'pay'; t: Tranche } | null;

export default function DisbursementsPage() {
  const [status, setStatus] = useState<TrancheStatus>('PENDING');
  const [action, setAction] = useState<Action>(null);
  const [treasuryRef, setTreasuryRef] = useState('');
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['fin', 'tranches', status], queryFn: () => financeApi.tranches([status]) });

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
  const rows = q.data ?? [];

  return (
    <>
      <Heading title="Disbursements" hint="Release eligible tranches and record treasury payment confirmations." />
      <div role="tablist" aria-label="Tranche status" className="mb-4 flex gap-1 border-b">
        {TABS.map(([s, text]) => (
          <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${status === s ? 'border-gov-blue text-gov-blue' : 'border-transparent text-text-secondary hover:text-text-primary'}`}>
            {text}
          </button>
        ))}
      </div>
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length}
        emptyMessage={`No ${status.toLowerCase()} tranches.`} onRetry={() => void q.refetch()}>
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-slate-50 text-left text-text-secondary">
              <tr>
                <th className="p-3">Reference no</th><th className="p-3">Beneficiary</th><th className="p-3">Scheme</th><th className="p-3">Tranche</th>
                <th className="p-3 text-right">Amount</th><th className="p-3">Due date</th><th className="p-3">Milestone</th><th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((t) => (
                <tr key={t.id} className="align-top">
                  <td className="p-3"><Link className="font-medium text-blue-700 hover:underline" to={`/finance/applications/${t.applicationId}`}>{t.referenceNo}</Link></td>
                  <td className="p-3">{t.beneficiaryName}</td>
                  <td className="p-3">{t.schemeName}</td>
                  <td className="p-3">{t.sequence}</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(t.amount)}</td>
                  <td className="p-3">{fmtDate(t.dueAt)}</td>
                  <td className="p-3">{t.milestoneStatus ? <Pill tone={statusTone(t.milestoneStatus)}>{label(t.milestoneStatus)}</Pill> : '—'}</td>
                  <td className="p-3">
                    {t.status === 'PENDING' && (
                      <div className="flex flex-col items-start gap-1">
                        <Button size="sm" disabled={!t.releasable} onClick={() => open({ kind: 'release', t })}>Release</Button>
                        {!t.releasable && t.blockedReason && <span className="max-w-56 text-xs text-red-700">{t.blockedReason}</span>}
                      </div>
                    )}
                    {t.status === 'RELEASED' && <Button size="sm" variant="outline" onClick={() => open({ kind: 'pay', t })}>Confirm payment</Button>}
                    {t.status === 'PAID' && <span className="text-xs text-text-secondary">{t.treasuryReference ?? '—'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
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
