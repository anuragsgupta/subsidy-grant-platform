import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarClock, CheckCircle2, FileWarning, Loader2, Wallet } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { EVIDENCE_HINT, EVIDENCE_TYPES, PAYABLE, fundsSummary, inr, inrCompact, label, portalApi, useMyApplications, validateEvidence } from '../api';
import { FundsChart } from '../charts';
import type { Milestone } from '../api';
import { fmtDate } from '../../field-portal/api';
import { openFile, statusTone as milestoneTone } from '../../finance-portal/ui';
import { Bar, Heading, Pill, Section, Stat, errMsg, statusTone } from '../ui';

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
  // Queried here (not via the api.ts hooks) so tests can stub portalApi.
  const milestones = useQuery({ queryKey: ['bp', 'milestones'], queryFn: portalApi.milestones });
  const approved = (apps.data ?? []).filter((a) => PAYABLE.includes(a.status));
  const schedules = useQueries({ queries: approved.map((a) => ({ queryKey: ['bp', 'tranches', a.id], queryFn: () => portalApi.tranches(a.id) })) });
  const tranches = schedules.flatMap((q) => q.data ?? []);
  const byTranche = new Map((milestones.data ?? []).filter((m) => m.trancheId).map((m) => [m.trancheId, m]));
  const all = fundsSummary(tranches);
  const openEvidence = (milestones.data ?? []).filter((m) => ['PENDING', 'REJECTED', 'OVERDUE'].includes(m.status)).length;
  return (
    <>
      <Heading title="Disbursements" hint="Payment schedule and compliance evidence for your approved applications." />
      <QueryState isLoading={apps.isLoading || milestones.isLoading} isError={apps.isError || milestones.isError} error={apps.error ?? milestones.error}
        isEmpty={!approved.length} onRetry={() => { void apps.refetch(); void milestones.refetch(); }} emptyMessage="No approved applications yet, so there are no payments to show.">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={Wallet} label="Scheduled" value={inrCompact(all.total)} hint={`${tranches.length} tranche${tranches.length === 1 ? '' : 's'} across ${approved.length} application${approved.length === 1 ? '' : 's'}`} />
            <Stat icon={CheckCircle2} label="Paid to you" value={inrCompact(all.paid)} hint={<><Bar pct={all.total ? (all.paid / all.total) * 100 : 0} /><p className="mt-1.5">{all.total ? Math.round((all.paid / all.total) * 100) : 0}% disbursed</p></>} />
            <Stat icon={CalendarClock} label="Next payment" value={all.next ? inrCompact(all.next.amount) : '—'} hint={all.next ? `Due ${fmtDate(all.next.dueAt)} · ${all.next.referenceNo}` : 'Nothing scheduled'} />
            <Stat icon={FileWarning} label="Evidence to submit" value={openEvidence} hint={openEvidence ? 'Payments may wait on compliance evidence' : 'All evidence in'} />
          </div>
          <Section title="Funding flow" description="Tranches by month — paid vs upcoming"><FundsChart tranches={tranches} /></Section>
          {approved.map((a, i) => {
            const s = schedules[i];
            const f = fundsSummary(s.data ?? []);
            return (
              <Section key={a.id} title={<><Link className="text-gov-blue hover:underline" to={`/beneficiary/applications/${a.id}`}>{a.referenceNo}</Link><span className="font-normal text-text-secondary"> · {a.schemeName}</span></>}
                description={s.data?.length ? `${inr(f.paid)} paid of ${inr(f.total)} · ${inr(f.remaining)} remaining${f.next ? ` · next ${inr(f.next.amount)} on ${fmtDate(f.next.dueAt)}` : ''}` : undefined}
                action={s.data?.length ? <div className="w-32 pt-1"><Bar pct={f.total ? (f.paid / f.total) * 100 : 0} /></div> : undefined} bodyClassName="p-0">
                <QueryState isLoading={s.isLoading} isError={s.isError} error={s.error} isEmpty={!s.data?.length} skeletonRows={2}
                  onRetry={() => void s.refetch()} emptyMessage="No payments have been scheduled for this application yet.">
                  <ul className="divide-y divide-gov-border text-sm">
                    <li className="hidden gap-x-4 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary sm:grid sm:grid-cols-[2rem_1fr_8rem_7rem_7rem_8rem]">
                      {['#', 'Milestone', 'Amount', 'Due', 'Status', 'Paid'].map((h) => <span key={h}>{h}</span>)}
                    </li>
                    {s.data?.map((t) => {
                      const m = byTranche.get(t.id);
                      return (
                        <li key={t.id} className="px-4 py-3">
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-[2rem_1fr_8rem_7rem_7rem_8rem] sm:items-center">
                            <span className="font-medium text-text-secondary">#{t.sequence}</span>
                            <span className="font-medium">{t.milestoneName ?? '—'}</span>
                            <span className="tabular-nums">{inr(t.amount)}</span>
                            <span><span className="sm:hidden">Due </span>{fmtDate(t.dueAt)}</span>
                            <span><Pill tone={statusTone(t.status)}>{label(t.status)}</Pill></span>
                            <span className="text-text-secondary">{t.paidAt ? `Paid ${fmtDate(t.paidAt)}` : '—'}{t.treasuryReference && <span className="block text-[11px]">Ref {t.treasuryReference}</span>}</span>
                          </div>
                          {m && <MilestoneBlock m={m} />}
                        </li>
                      );
                    })}
                  </ul>
                </QueryState>
              </Section>
            );
          })}
        </div>
      </QueryState>
    </>
  );
}
