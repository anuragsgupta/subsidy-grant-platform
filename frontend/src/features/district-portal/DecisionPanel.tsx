import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Gavel } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { cn } from '../../lib/utils';
import { districtApi, buildDecision, validateDecision, inr } from './api';
import type { Decision, DecisionDraft, DecisionLevel } from './api';
import { errMsg } from './ui';

const OPTIONS: { value: Decision; text: string }[] = [
  { value: 'APPROVE', text: 'Approve' },
  { value: 'REJECT', text: 'Reject' },
  { value: 'RETURN', text: 'Return to field officer for clarification' },
];

// Selected option tint; the radio + text carry the meaning, colour only reinforces it.
const TONE: Record<Decision, string> = {
  APPROVE: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  REJECT: 'border-red-300 bg-red-50 text-red-900',
  RETURN: 'border-amber-300 bg-amber-50 text-amber-900',
};

const approveHint = (level: DecisionLevel, tier: string | null) =>
  level === 'FINANCE' ? 'Final approval: the disbursement schedule is created, or the application goes on budget hold if funds are short.'
    : level === 'SECOND_DISTRICT' ? 'Second-level approval; the system decides the next step.'
    : tier === 'HIGH' ? 'High risk: approving sends the application to second district review.'
      : tier === 'MEDIUM' ? 'Medium risk: approving forwards the application to finance (or a budget hold if funds are short).'
        : tier === 'LOW' ? 'Low risk: approving can approve the application outright.'
          : 'The system decides the next step from the risk tier.';

interface Props { applicationId: string; level: DecisionLevel; riskTier: string | null; min: number | null; ceiling: number }

export function DecisionPanel({ applicationId, level, riskTier, min, ceiling }: Props) {
  const client = useQueryClient();
  const [d, setD] = useState<DecisionDraft>({ decision: '', comment: '', publicRemark: '', approvedAmount: String(ceiling) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({ mutationFn: () => districtApi.decide(applicationId, buildDecision(d, level)), onSuccess: () => client.invalidateQueries() });
  const set = (k: keyof DecisionDraft, v: string) => setD((p) => ({ ...p, [k]: v }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateDecision(d, { level, min, ceiling });
    setErrors(found);
    if (Object.keys(found).length === 0) m.mutate();
  };
  const err = (k: string) => errors[k] && <p role="alert" className="mt-1 text-xs text-red-700">{errors[k]}</p>;
  const field = 'mt-1 w-full rounded-md border border-gov-border bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-gov-blue/30';
  return (
    <Card className="overflow-hidden border-gov-border bg-card-bg shadow-sm">
      <div className="flex items-center gap-3 border-b border-gov-border bg-primary-navy px-5 py-4 text-white">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><Gavel size={16} aria-hidden="true" /></span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">{level === 'DISTRICT' ? 'District review' : level === 'FINANCE' ? 'Finance review' : 'Second district review'}</p>
          <h2 className="text-sm font-semibold">Your decision</h2>
        </div>
      </div>
      <form className="space-y-4 p-5 text-sm" onSubmit={submit} noValidate>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">Decision</legend>
          <div className="space-y-2">
            {OPTIONS.filter((o) => level !== 'FINANCE' || o.value !== 'RETURN').map((o) => (
              <label key={o.value} className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 font-medium transition-colors',
                d.decision === o.value ? TONE[o.value] : 'border-gov-border hover:bg-slate-50')}>
                <input type="radio" name="decision" value={o.value} className="accent-gov-blue" checked={d.decision === o.value} onChange={() => set('decision', o.value)} />{o.text}
              </label>))}
          </div>
          {err('decision')}
          {d.decision === 'APPROVE' && <p className="mt-2 rounded-md bg-slate-50 p-2 text-xs text-text-secondary">{approveHint(level, riskTier)}{level !== 'FINANCE' && ' There is no separate forward-to-finance step; forwarding happens on approval.'}</p>}
          {d.decision === 'RETURN' && <p className="mt-2 rounded-md bg-slate-50 p-2 text-xs text-text-secondary">The application goes back to the field officer (field pending).</p>}
        </fieldset>
        {d.decision === 'APPROVE' && level === 'DISTRICT' && (
          <div>
            <label className="block font-medium" htmlFor="approvedAmount">Approved amount</label>
            <Input id="approvedAmount" type="number" step="0.01" className="mt-1 tabular-nums" value={d.approvedAmount} onChange={(e) => set('approvedAmount', e.target.value)} />
            <p className="mt-1 text-xs text-text-secondary">Between {inr(min)} and {inr(ceiling)} (field report recommendation, else requested amount).</p>
            {err('approvedAmount')}
          </div>
        )}
        <div>
          <label className="block font-medium" htmlFor="comment">Internal comment{d.decision && d.decision !== 'APPROVE' ? ' (min 10 characters)' : ''}</label>
          <textarea id="comment" rows={3} maxLength={2000} className={field} value={d.comment} onChange={(e) => set('comment', e.target.value)} />
          <p className="text-right text-[11px] tabular-nums text-text-secondary">{d.comment.length}/2000</p>
          {err('comment')}
        </div>
        <div>
          <label className="block font-medium" htmlFor="publicRemark">Remark visible to the beneficiary{d.decision === 'REJECT' ? ' (required)' : ''}</label>
          <textarea id="publicRemark" rows={2} maxLength={500} className={field} value={d.publicRemark} onChange={(e) => set('publicRemark', e.target.value)} />
          <p className="text-right text-[11px] tabular-nums text-text-secondary">{d.publicRemark.length}/500</p>
          {err('publicRemark')}
        </div>
        {m.isError && <p role="alert" className="text-sm text-red-700">{errMsg(m.error)}</p>}
        {m.isSuccess && <p role="status" className="text-sm text-emerald-700">Decision recorded.</p>}
        <Button type="submit" className="w-full" disabled={m.isPending}>{m.isPending ? 'Submitting…' : 'Submit decision'}</Button>
      </form>
    </Card>
  );
}
