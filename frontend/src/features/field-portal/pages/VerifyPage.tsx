import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Circle, ImageIcon } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { cn } from '../../../lib/utils';
import { FINDINGS, MAX_PHOTOS, daysSince, fieldApi, fmtDate, inr, label, today, validateReport } from '../api';
import type { VerifyDraft } from '../api';
import { Bar, Heading, Panel, Section, errMsg } from '../ui';

const Err = ({ m }: { m?: string }) => (m ? <span role="alert" className="block text-xs text-red-700">{m}</span> : null);
const Step = ({ n, title, description, children }: { n: number; title: string; description?: string; children: ReactNode }) => (
  <Section title={<span className="flex items-center gap-2.5"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-gov-blue text-xs font-semibold text-white">{n}</span>{title}</span>} description={description}>
    {children}
  </Section>
);
const FINDING_HINT: Record<string, string> = {
  CONSISTENT: 'Site matches the application.',
  MINOR_MISMATCH: 'Small differences that do not change eligibility.',
  MAJOR_MISMATCH: 'Material differences; district should review closely.',
};
const CHECKS: [string, string][] = [['visitDate', 'Visit date'], ['finding', 'Finding'], ['remarks', 'Remarks'], ['recommendedAmount', 'Recommended amount'], ['photos', 'Photos (optional)']];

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
  // Live readiness for the sidebar checklist; inline errors still only appear after a submit attempt.
  const live = a ? validateReport(d, photos, { submittedAt: a.submittedAt, requestedAmount: a.requestedAmount }) : {};
  const amt = Number(d.recommendedAmount);
  const pct = a?.requestedAmount && amt > 0 ? (amt / a.requestedAmount) * 100 : 0;
  const remarksLen = d.remarks.trim().length;
  return (
    <>
      <Heading eyebrow="Site verification" title={a ? `Field report · ${a.referenceNo}` : 'Site verification'} hint={a ? `${a.beneficiaryFullName} · ${a.schemeName} · requested ${inr(a.requestedAmount)}` : undefined} />
      <QueryState isLoading={app.isLoading} isError={app.isError} error={app.error} isEmpty={false} onRetry={() => void app.refetch()}>
        {a && !a.availableActions.includes('FIELD_REPORT') ? (
          <Panel><p>A field report cannot be filed for this application right now.</p><Link className="mt-2 inline-block text-gov-blue hover:underline" to={`/field/applications/${id}`}>Back to application</Link></Panel>
        ) : (
          <form className="grid gap-6 lg:grid-cols-3" onSubmit={onSubmit} noValidate>
            <div className="space-y-6 lg:col-span-2">
              <Step n={1} title="Visit" description="When you inspected the site">
                <label className="block max-w-xs space-y-1 text-sm font-medium">Visit date
                  <Input type="date" className="bg-white" value={d.visitDate} max={today()} min={a?.submittedAt?.slice(0, 10)} onChange={set('visitDate')} /><Err m={errors.visitDate} /></label>
              </Step>

              <Step n={2} title="Finding" description="How the site compares with the application">
                <fieldset>
                  <legend className="sr-only">Finding</legend>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {FINDINGS.map((f) => (
                      <label key={f} className={cn('cursor-pointer rounded-lg border p-3 text-sm transition-colors', d.finding === f ? 'border-gov-blue bg-gov-blue/5 ring-1 ring-gov-blue' : 'border-gov-border hover:bg-slate-50')}>
                        <span className="flex items-center gap-2 font-medium"><input type="radio" name="finding" value={f} checked={d.finding === f} onChange={set('finding')} className="accent-gov-blue" />{label(f)}</span>
                        <span className="mt-1 block text-xs text-text-secondary">{FINDING_HINT[f]}</span>
                      </label>
                    ))}
                  </div>
                  <Err m={errors.finding} />
                </fieldset>
              </Step>

              <Step n={3} title="Remarks and recommendation" description="What you saw, and the grant amount you recommend">
                <div className="space-y-4">
                  <label className="block space-y-1 text-sm font-medium">Remarks
                    <textarea rows={5} className="w-full rounded-md border border-input bg-white p-3 text-sm" value={d.remarks} onChange={set('remarks')} />
                    <span className={cn('block text-right text-xs tabular-nums', remarksLen && (remarksLen < 10 || remarksLen > 2000) ? 'text-red-700' : 'text-text-secondary')}>{remarksLen} / 2000 (min 10)</span>
                    <Err m={errors.remarks} /></label>
                  <label className="block max-w-xs space-y-1 text-sm font-medium">Recommended amount (₹)
                    <Input type="number" step="0.01" className="bg-white" value={d.recommendedAmount} onChange={set('recommendedAmount')} /><Err m={errors.recommendedAmount} /></label>
                  {a && (
                    <div className="max-w-xs text-xs text-text-secondary">
                      <Bar pct={pct} tone={pct > 100 ? 'bg-status-red' : 'bg-gov-blue'} />
                      <p className="mt-1.5 tabular-nums">{Math.round(pct)}% of the requested {inr(a.requestedAmount)}</p>
                    </div>
                  )}
                </div>
              </Step>

              <Step n={4} title="Evidence photos" description={`Optional · up to ${MAX_PHOTOS} JPEG/PNG photos, 5 MB each. These photos are the evidence for this report.`}>
                <label className="block space-y-1 text-sm font-medium">Photos (optional, up to {MAX_PHOTOS}, JPEG/PNG, 5 MB each)
                  <input type="file" multiple accept="image/jpeg,image/png" className="block text-sm" onChange={(e) => setPhotos(Array.from(e.target.files ?? []))} /><Err m={errors.photos} /></label>
                {photos.length > 0 && (
                  <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Selected photos">
                    {photos.map((f) => (
                      <li key={f.name + f.size} className="flex items-center gap-2 rounded-lg border border-gov-border bg-slate-50 p-2 text-xs">
                        <ImageIcon size={16} className="shrink-0 text-gov-blue" aria-hidden="true" />
                        <span className="min-w-0"><span className="block truncate font-medium text-text-primary">{f.name}</span><span className="tabular-nums text-text-secondary">{Math.max(1, Math.round(f.size / 1024))} KB</span></span>
                      </li>
                    ))}
                  </ul>
                )}
              </Step>

              {submit.isError && <p role="alert" className="text-sm text-red-700">{errMsg(submit.error)}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={submit.isPending}>{submit.isPending ? 'Submitting…' : 'Submit report'}</Button>
                <Button asChild variant="outline"><Link to={`/field/applications/${id}`}>Cancel</Link></Button>
              </div>
            </div>

            {a && (
              <aside className="space-y-6">
                <Section title="Application">
                  <dl className="-my-2 divide-y divide-gov-border text-sm">
                    {([['Reference', a.referenceNo], ['Beneficiary', a.beneficiaryFullName], ['Scheme', a.schemeName], ['Region', a.regionCode ?? '—'],
                      ['Requested', inr(a.requestedAmount)], ['Submitted', fmtDate(a.submittedAt)], ['Waiting', `${daysSince(a.pendingSince ?? a.submittedAt)} days`]] as const).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-text-secondary">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>
                    ))}
                  </dl>
                </Section>
                <Section title="Report checklist" description={`${CHECKS.filter(([k]) => !live[k]).length} of ${CHECKS.length} ready`}>
                  <ul className="space-y-2 text-sm">
                    {CHECKS.map(([k, name]) => (
                      <li key={k} className="flex items-center gap-2">
                        {live[k] ? <Circle size={16} className="text-slate-300" aria-hidden="true" /> : <Check size={16} className="text-status-green" aria-hidden="true" />}
                        <span className={live[k] ? 'text-text-secondary' : 'text-text-primary'}>{name}</span>
                        <span className="sr-only">{live[k] ? 'not ready' : 'ready'}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              </aside>
            )}
          </form>
        )}
      </QueryState>
    </>
  );
}
