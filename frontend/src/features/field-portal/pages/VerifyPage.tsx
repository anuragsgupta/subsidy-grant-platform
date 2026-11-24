import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { FINDINGS, MAX_PHOTOS, fieldApi, inr, label, today, validateReport } from '../api';
import type { VerifyDraft } from '../api';
import { Heading, Panel, errMsg } from '../ui';

const Err = ({ m }: { m?: string }) => (m ? <span role="alert" className="block text-xs text-red-700">{m}</span> : null);

export default function VerifyPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const app = useQuery({ queryKey: ['fp', 'app', id], queryFn: () => fieldApi.application(id) });
  const [d, setD] = useState<VerifyDraft>({ visitDate: today(), finding: '', remarks: '', recommendedAmount: '' });
  const [photos, setPhotos] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = useMutation({
    mutationFn: () => fieldApi.submitReport(id, { visitDate: d.visitDate, finding: d.finding as (typeof FINDINGS)[number], remarks: d.remarks.trim(), recommendedAmount: Number(d.recommendedAmount) }, photos),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['fp'] }); navigate(`/field/applications/${id}`); },
  });
  const a = app.data;
  const set = (k: keyof VerifyDraft) => (e: { target: { value: string } }) => setD((p) => ({ ...p, [k]: e.target.value }));
  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!a) return;
    const errs = validateReport(d, photos, { submittedAt: a.submittedAt, requestedAmount: a.requestedAmount });
    setErrors(errs);
    if (!Object.keys(errs).length) submit.mutate();
  };
  const field = 'h-9 w-full rounded-md border bg-white px-3 text-sm';
  return (
    <>
      <Heading title="Site verification" hint={a ? `${a.referenceNo} · ${a.beneficiaryFullName} · requested ${inr(a.requestedAmount)}` : undefined} />
      <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={false} onRetry={() => void app.refetch()}>
        {a && !a.availableActions.includes('FIELD_REPORT') ? (
          <Panel><p>A field report cannot be filed for this application right now.</p><Link className="mt-2 inline-block text-blue-700 hover:underline" to={`/field/applications/${id}`}>Back to application</Link></Panel>
        ) : (
          <Panel>
            <form className="max-w-xl space-y-4" onSubmit={onSubmit} noValidate>
              <label className="block space-y-1 text-sm font-medium">Visit date
                <input type="date" className={field} value={d.visitDate} max={today()} onChange={set('visitDate')} /><Err m={errors.visitDate} /></label>
              <label className="block space-y-1 text-sm font-medium">Finding
                <select className={field} value={d.finding} onChange={set('finding')}>
                  <option value="">Select…</option>{FINDINGS.map((f) => <option key={f} value={f}>{label(f)}</option>)}
                </select><Err m={errors.finding} /></label>
              <label className="block space-y-1 text-sm font-medium">Remarks
                <textarea rows={5} className="w-full rounded-md border bg-white p-3 text-sm" value={d.remarks} onChange={set('remarks')} /><Err m={errors.remarks} /></label>
              <label className="block space-y-1 text-sm font-medium">Recommended amount (₹)
                <input type="number" step="0.01" className={field} value={d.recommendedAmount} onChange={set('recommendedAmount')} /><Err m={errors.recommendedAmount} /></label>
              <label className="block space-y-1 text-sm font-medium">Photos (optional, up to {MAX_PHOTOS}, JPEG/PNG, 5 MB each)
                <input type="file" multiple accept="image/jpeg,image/png" className="block text-sm" onChange={(e) => setPhotos(Array.from(e.target.files ?? []))} /><Err m={errors.photos} /></label>
              <p className="text-xs text-text-secondary">Evidence is the photos attached to this report; there is no separate evidence upload.</p>
              {submit.isError && <p role="alert" className="text-sm text-red-700">{errMsg(submit.error)}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={submit.isPending}>{submit.isPending ? 'Submitting…' : 'Submit report'}</Button>
                <Button asChild variant="outline"><Link to={`/field/applications/${id}`}>Cancel</Link></Button>
              </div>
            </form>
          </Panel>
        )}
      </QueryState>
    </>
  );
}
