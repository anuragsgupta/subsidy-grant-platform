import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { EVIDENCE_HINT, EVIDENCE_TYPES, inr, label, portalApi, useMyApplications, validateEvidence } from '../api';
import type { Milestone } from '../api';
import { fmtDate } from '../../field-portal/api';
import { openFile, statusTone as milestoneTone } from '../../finance-portal/ui';
import { Heading, Panel, Pill, errMsg, statusTone } from '../ui';

// No "my tranches" list endpoint exists (GET /disbursements is staff-only), so fetch each approved application's schedule.
const PAYABLE = ['APPROVED', 'CLOSED'];
const DAY = 86_400_000;

function EvidenceUpload({ milestone, text }: { milestone: Milestone; text: string }) {
  const client = useQueryClient();
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const upload = useMutation({
    mutationFn: (f: File) => portalApi.submitEvidence(milestone.id, f, setPct),
    onSuccess: () => { setFile(null); toast.success('Evidence submitted for review'); return client.invalidateQueries({ queryKey: ['bp'] }); },
    onError: (e) => toast.error(errMsg(e, 'Upload failed.')),
    onSettled: () => setPct(0),
  });
  const pick = (f: File | null) => {
    const problem = f && validateEvidence(f);
    setErr(problem);
    setFile(problem ? null : f);
  };
  return (
    <form className="mt-2 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (file) upload.mutate(file); }}>
      <div className="text-sm">
        <label htmlFor={id} className="font-medium">{text}</label>
        <input id={id} type="file" className="mt-1 block max-w-full text-sm" accept={EVIDENCE_TYPES.join(',')} aria-describedby={`${id}-hint`}
          disabled={upload.isPending} onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        <p id={`${id}-hint`} className="text-xs text-text-secondary">{EVIDENCE_HINT}</p>
      </div>
      <Button type="submit" size="sm" disabled={!file || upload.isPending}>
        {upload.isPending ? <><Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />Uploading {pct}%</> : 'Submit'}
      </Button>
      {err && <p role="alert" className="w-full text-sm text-red-700">{err}</p>}
    </form>
  );
}

function MilestoneBlock({ m }: { m: Milestone }) {
  const days = Math.ceil((new Date(m.dueAt).getTime() - Date.now()) / DAY);
  return (
    <div className="mt-2 rounded-lg border bg-slate-50 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Compliance: {m.name}</span>
        <Pill tone={milestoneTone(m.status)}>{label(m.status)}</Pill>
        <span className="text-text-secondary">Due {fmtDate(m.dueAt)}</span>
        {m.status === 'PENDING' && days <= 7 && <Pill tone="amber">{days < 0 ? 'Past due' : days === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}`}</Pill>}
      </div>
      {m.description && <p className="mt-1 text-text-secondary">Required evidence: {m.description}</p>}
      {m.status === 'PENDING' && <EvidenceUpload milestone={m} text="Upload evidence" />}
      {m.status === 'REJECTED' && (
        <>
          <p role="note" className="mt-2 rounded-md border border-red-200 bg-red-50 p-2 text-red-800">Evidence rejected: {m.rejectionReason ?? 'No reason given.'}</p>
          <EvidenceUpload milestone={m} text="Resubmit evidence" />
        </>
      )}
      {m.status === 'SUBMITTED' && (
        <p className="mt-2">Under review since {fmtDate(m.submittedAt)}
          {m.evidenceFileId && <> · <button type="button" className="text-blue-700 underline"
            onClick={() => openFile(m.evidenceFileId as string, m.name, false).catch((e) => toast.error(errMsg(e, 'Could not open the file.')))}>View uploaded file</button></>}
        </p>
      )}
      {m.status === 'VERIFIED' && <p className="mt-2 flex items-center gap-1 text-emerald-700"><CheckCircle2 size={16} aria-hidden="true" />Verified on {fmtDate(m.verifiedAt)}</p>}
      {m.status === 'OVERDUE' && <p className="mt-2 font-medium text-red-700">Overdue — contact your district office</p>}
    </div>
  );
}

export default function DisbursementsPage() {
  const apps = useMyApplications();
  const milestones = useQuery({ queryKey: ['bp', 'milestones'], queryFn: portalApi.milestones });
  const approved = (apps.data ?? []).filter((a) => PAYABLE.includes(a.status));
  const schedules = useQueries({ queries: approved.map((a) => ({ queryKey: ['bp', 'tranches', a.id], queryFn: () => portalApi.tranches(a.id) })) });
  const byTranche = new Map((milestones.data ?? []).filter((m) => m.trancheId).map((m) => [m.trancheId, m]));
  return (
    <>
      <Heading title="Disbursements" hint="Payment schedule and compliance evidence for your approved applications." />
      <QueryState isLoading={apps.isLoading || milestones.isLoading} isError={apps.isError || milestones.isError} error={apps.error ?? milestones.error}
        isEmpty={!approved.length} onRetry={() => { void apps.refetch(); void milestones.refetch(); }} emptyMessage="No approved applications yet, so there are no payments to show.">
        <div className="space-y-4">
          {approved.map((a, i) => {
            const s = schedules[i];
            return (
              <Panel key={a.id}>
                <h2 className="font-semibold"><Link className="text-blue-700 hover:underline" to={`/beneficiary/applications/${a.id}`}>{a.referenceNo}</Link> · {a.schemeName}</h2>
                <QueryState isLoading={s.isLoading} isError={s.isError} error={s.error} isEmpty={!s.data?.length} skeletonRows={2}
                  onRetry={() => void s.refetch()} emptyMessage="No payments have been scheduled for this application yet.">
                  <ul className="mt-3 divide-y text-sm">
                    {s.data?.map((t) => {
                      const m = byTranche.get(t.id);
                      return (
                        <li key={t.id} className="py-3">
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-[2rem_1fr_auto_auto_auto_auto] sm:items-center">
                            <span className="font-medium">#{t.sequence}</span>
                            <span>{t.milestoneName ?? '—'}</span>
                            <span>{inr(t.amount)}</span>
                            <span><span className="sm:hidden">Due </span>{fmtDate(t.dueAt)}</span>
                            <span><Pill tone={statusTone(t.status)}>{label(t.status)}</Pill></span>
                            <span>{t.paidAt ? `Paid ${fmtDate(t.paidAt)}` : '—'}</span>
                          </div>
                          {m && <MilestoneBlock m={m} />}
                        </li>
                      );
                    })}
                  </ul>
                </QueryState>
              </Panel>
            );
          })}
        </div>
      </QueryState>
    </>
  );
}
