import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { districtApi, buildDecision, validateDecision, inr } from './api';
import type { Decision, DecisionDraft, DistrictLevel } from './api';
import { Panel, errMsg } from './ui';

const OPTIONS: { value: Decision; text: string }[] = [
  { value: 'APPROVE', text: 'Approve' },
  { value: 'REJECT', text: 'Reject' },
  { value: 'RETURN', text: 'Return to field officer for clarification' },
];

const approveHint = (level: DistrictLevel, tier: string | null) =>
  level === 'SECOND_DISTRICT' ? 'Second-level approval; the system decides the next step.'
    : tier === 'HIGH' ? 'High risk: approving sends the application to second district review.'
      : tier === 'MEDIUM' ? 'Medium risk: approving forwards the application to finance (or a budget hold if funds are short).'
        : tier === 'LOW' ? 'Low risk: approving can approve the application outright.'
          : 'The system decides the next step from the risk tier.';

interface Props { applicationId: string; level: DistrictLevel; riskTier: string | null; min: number | null; ceiling: number }

export function DecisionPanel({ applicationId, level, riskTier, min, ceiling }: Props) {
  const client = useQueryClient();
  const [d, setD] = useState<DecisionDraft>({ decision: '', comment: '', publicRemark: '', approvedAmount: String(ceiling) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({ mutationFn: () => districtApi.decide(applicationId, buildDecision(d, level)), onSuccess: () => client.invalidateQueries({ queryKey: ['fp'] }) });
  const set = (k: keyof DecisionDraft, v: string) => setD((p) => ({ ...p, [k]: v }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateDecision(d, { level, min, ceiling });
    setErrors(found);
    if (Object.keys(found).length === 0) m.mutate();
  };
  const err = (k: string) => errors[k] && <p role="alert" className="mt-1 text-xs text-red-700">{errors[k]}</p>;
  return (
    <Panel>
      <h2 className="font-semibold">Decision ({level === 'DISTRICT' ? 'district review' : 'second district review'})</h2>
      <form className="mt-3 space-y-3 text-sm" onSubmit={submit} noValidate>
        <fieldset>
          <legend className="mb-1 font-medium">Decision</legend>
          {OPTIONS.map((o) => (
            <label key={o.value} className="mr-4 inline-flex items-center gap-1">
              <input type="radio" name="decision" value={o.value} checked={d.decision === o.value} onChange={() => set('decision', o.value)} />{o.text}
            </label>))}
          {err('decision')}
          {d.decision === 'APPROVE' && <p className="mt-1 text-xs text-text-secondary">{approveHint(level, riskTier)} There is no separate forward-to-finance step; forwarding happens on approval.</p>}
          {d.decision === 'RETURN' && <p className="mt-1 text-xs text-text-secondary">The application goes back to the field officer (field pending).</p>}
        </fieldset>
        {d.decision === 'APPROVE' && level === 'DISTRICT' && (
          <div>
            <label className="block font-medium" htmlFor="approvedAmount">Approved amount</label>
            <input id="approvedAmount" type="number" step="0.01" className="mt-1 h-9 rounded-md border px-3" value={d.approvedAmount} onChange={(e) => set('approvedAmount', e.target.value)} />
            <p className="text-xs text-text-secondary">Between {inr(min)} and {inr(ceiling)} (field report recommendation, else requested amount).</p>
            {err('approvedAmount')}
          </div>
        )}
        <div>
          <label className="block font-medium" htmlFor="comment">Internal comment{d.decision && d.decision !== 'APPROVE' ? ' (min 10 characters)' : ''}</label>
          <textarea id="comment" rows={3} maxLength={2000} className="mt-1 w-full rounded-md border p-2" value={d.comment} onChange={(e) => set('comment', e.target.value)} />
          {err('comment')}
        </div>
        <div>
          <label className="block font-medium" htmlFor="publicRemark">Remark visible to the beneficiary{d.decision === 'REJECT' ? ' (required)' : ''}</label>
          <textarea id="publicRemark" rows={2} maxLength={500} className="mt-1 w-full rounded-md border p-2" value={d.publicRemark} onChange={(e) => set('publicRemark', e.target.value)} />
          {err('publicRemark')}
        </div>
        {m.isError && <p role="alert" className="text-sm text-red-700">{errMsg(m.error)}</p>}
        {m.isSuccess && <p role="status" className="text-sm text-emerald-700">Decision recorded.</p>}
        <Button type="submit" disabled={m.isPending}>{m.isPending ? 'Submitting…' : 'Submit decision'}</Button>
      </form>
    </Panel>
  );
}
