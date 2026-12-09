import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlarmClock, FileCheck2, FileText, FileX, Inbox, Loader2, Percent, Search, ShieldCheck } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { QueryState } from '../../../components/states/QueryState';
import { ApiError } from '../../../services/api-client';
import { daysPastDue, districtApi, evidenceTiming, fmtDate, label, useMilestones } from '../api';
import type { Milestone, MilestoneStatus } from '../api';
import { Bar, Heading, Photo, Pill, Section, Segmented, Stat, TABLE, TD, TH, errMsg, milestoneTone, openFile } from '../ui';

/** Images inline; other types (PDF) open in a new tab. The blob's type comes from the file endpoint's Content-Type. */
function EvidencePreview({ m }: { m: Milestone }) {
  const fileId = m.evidenceFileId as string;
  const q = useQuery({ queryKey: ['fp', 'file', fileId], queryFn: () => districtApi.file(fileId), staleTime: Infinity });
  return (
    <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={false} skeletonRows={1} onRetry={() => void q.refetch()}>
      {q.data?.type.startsWith('image/') ? <Photo fileId={fileId} /> : (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs text-text-secondary"><FileText size={14} aria-hidden="true" />Evidence document</p>
          <Button type="button" variant="outline" size="sm"
            onClick={() => openFile(fileId, m.name, false).catch((e) => toast.error(errMsg(e, 'Could not open the file.')))}>Open evidence file</Button>
        </div>
      )}
    </QueryState>
  );
}

/** Second, explicit confirmation step so a verify/reject is never a single click. */
function ConfirmDialog({ title, children, onClose, confirmLabel, onConfirm, destructive, busy, disabled, confirmBusy }: {
  title: string; children: ReactNode; onClose: () => void; confirmLabel: string; onConfirm: () => void;
  destructive?: boolean; busy?: boolean; disabled?: boolean; confirmBusy?: boolean;
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogTitle>{title}</DialogTitle>
        {children}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" variant={destructive ? 'destructive' : 'default'} disabled={disabled || busy} onClick={onConfirm}>
            {confirmBusy && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}{confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ReviewDialog({ m, onClose }: { m: Milestone; onClose: () => void }) {
  const client = useQueryClient();
  const [step, setStep] = useState<null | 'verify' | 'reject'>(null);
  const [reason, setReason] = useState('');
  const review = useMutation({
    mutationFn: (verified: boolean) => districtApi.review(m.id, verified ? { verified: true } : { verified: false, reason: reason.trim() }),
    onSuccess: (_, verified) => { toast.success(verified ? 'Evidence verified' : 'Evidence rejected'); onClose(); },
    onError: (e) => {
      if (e instanceof ApiError && e.httpStatus === 409) { toast.error('This evidence was already reviewed.'); onClose(); }
      else toast.error(errMsg(e, 'Review failed.'));
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['fp'] }),
  });
  const busy = review.isPending;
  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
        <DialogContent className="max-h-dvh overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none">
          <DialogTitle>Review evidence: {m.name}</DialogTitle>
          <DialogDescription>{m.referenceNo} · {m.beneficiaryName} · submitted {fmtDate(m.submittedAt)}</DialogDescription>
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Required evidence</h3>
              <p className="mt-1">{m.description || '—'}</p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Submitted evidence</h3>
              <div className="mt-1.5">{m.evidenceFileId ? <EvidencePreview m={m} /> : <p className="rounded-md border border-gov-border bg-slate-50 px-3 py-2 text-text-secondary">No file attached — reject with a reason or contact the beneficiary.</p>}</div>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-gov-border pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" disabled={busy} onClick={() => { setReason(''); setStep('reject'); }}>Reject…</Button>
              <Button type="button" disabled={busy} onClick={() => setStep('verify')}>Verify…</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {step === 'verify' && (
        <ConfirmDialog title="Verify this evidence?" confirmLabel="Confirm verification" onClose={() => setStep(null)} onConfirm={() => review.mutate(true)}
          busy={busy} confirmBusy={busy && review.variables === true}>
          <DialogDescription>
            You are marking milestone “{m.name}” ({m.referenceNo}) as verified. The beneficiary will be able to proceed with the next milestone.
          </DialogDescription>
        </ConfirmDialog>
      )}

      {step === 'reject' && (
        <ConfirmDialog title="Reject this evidence?" confirmLabel="Confirm rejection" destructive onClose={() => setStep(null)}
          onConfirm={() => review.mutate(false)} busy={busy} confirmBusy={busy && review.variables === false}
          disabled={!reason.trim() || reason.trim().length < 10}>
          <DialogDescription>
            The beneficiary will be able to resubmit evidence for milestone “{m.name}” ({m.referenceNo}).
          </DialogDescription>
          <div>
            <label htmlFor="reject-reason" className="block text-sm font-medium">Rejection reason (required, minimum 10 characters)</label>
            <textarea id="reject-reason" rows={3} maxLength={1000}
              className="mt-1 w-full rounded-md border border-gov-border p-2 text-sm focus:outline-none focus:ring-2 focus:ring-gov-blue/30"
              value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby="reject-reason-help" />
            <p id="reject-reason-help" className="mt-1 text-xs text-text-secondary">State what is wrong with the evidence and what the beneficiary should resubmit.</p>
          </div>
        </ConfirmDialog>
      )}
    </>
  );
}

const TABS = ['Awaiting review', 'Overdue', 'Reviewed'] as const;
type Tab = (typeof TABS)[number];
const IN_TAB: Record<Tab, MilestoneStatus[]> = { 'Awaiting review': ['SUBMITTED'], Overdue: ['OVERDUE'], Reviewed: ['VERIFIED', 'REJECTED'] };
const EMPTY: Record<Tab, string> = { 'Awaiting review': 'No evidence is waiting for review.', Overdue: 'No milestones are overdue.', Reviewed: 'No evidence has been reviewed yet.' };
const ALL: MilestoneStatus[] = ['SUBMITTED', 'OVERDUE', 'VERIFIED', 'REJECTED'];

export default function ComplianceReviewPage() {
  const [tab, setTab] = useState<Tab>('Awaiting review');
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState<Milestone | null>(null);
  // One call for every tab so the filter can show counts.
  const q = useMilestones(ALL);
  const all = q.data ?? [];
  const counts = Object.fromEntries(TABS.map((t) => [t, all.filter((m) => IN_TAB[t].includes(m.status)).length])) as Record<Tab, number>;
  const needle = term.trim().toLowerCase();
  const rows = all.filter((m) => IN_TAB[tab].includes(m.status) && (!needle || `${m.referenceNo} ${m.beneficiaryName} ${m.schemeName} ${m.name}`.toLowerCase().includes(needle)))
    .sort((x, y) => (x.submittedAt ?? x.dueAt).localeCompare(y.submittedAt ?? y.dueAt));
  const late = all.filter((m) => m.status === 'SUBMITTED' && daysPastDue(m) > 0).length;
  const verified = all.filter((m) => m.status === 'VERIFIED').length;
  const reviewed = counts.Reviewed;
  return (
    <>
      <Heading eyebrow="District review" title="Compliance review" hint="Verify or reject milestone evidence submitted by beneficiaries in your district." />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Inbox} label="Awaiting review" value={q.data ? counts['Awaiting review'] : '—'} hint={`${late} submitted after the due date`} />
          <Stat icon={AlarmClock} label="Overdue milestones" value={q.data ? counts.Overdue : '—'} hint="No evidence by the due date" />
          <Stat icon={ShieldCheck} label="Verified" value={q.data ? verified : '—'} hint={`${reviewed - verified} rejected`} />
          <Stat icon={Percent} label="Verification rate" value={reviewed ? `${Math.round((verified / reviewed) * 100)}%` : '—'}
            hint={<><Bar pct={reviewed ? (verified / reviewed) * 100 : 0} /><p className="mt-1.5">Of {reviewed} reviewed</p></>} />
        </div>
        <Section title={tab} description={q.data ? `${rows.length} of ${counts[tab]} shown, oldest first` : undefined} bodyClassName="overflow-x-auto p-0"
          action={<div className="flex flex-wrap items-center gap-2">
            <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <Input aria-label="Search milestones" placeholder="Reference, beneficiary, milestone" className="h-8 w-56 pl-8 text-xs" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
            <Segmented label="Milestone status" value={tab} onChange={setTab} options={TABS} counts={q.data ? counts : undefined} />
          </div>}>
          <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length} onRetry={() => void q.refetch()} emptyMessage={needle ? 'No milestones match your search.' : EMPTY[tab]}>
            <table className={TABLE}>
              <caption className="sr-only">{tab} — compliance evidence awaiting district review</caption>
              <thead className="bg-slate-50"><tr>
                <th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Scheme</th><th className={TH}>Milestone &amp; required evidence</th>
                <th className={TH}>Due</th><th className={TH}>Submitted</th><th className={TH}>Timing</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody className="divide-y divide-gov-border">{rows.map((m) => {
                const t = evidenceTiming(m);
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className={TD}><Link className="font-medium text-gov-blue hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-gov-blue rounded-sm" to={`/district/applications/${m.applicationId}`}>{m.referenceNo}</Link></td>
                    <td className={TD}>{m.beneficiaryName}</td>
                    <td className={TD}>{m.schemeName}</td>
                    <td className={TD}>
                      <span className="block font-medium">{m.name}</span>
                      {m.description && <span className="mt-0.5 block max-w-md text-xs text-text-secondary">{m.description}</span>}
                      <span className="mt-1 flex items-center gap-1.5 text-xs">
                        {m.evidenceFileId
                          ? <><FileCheck2 size={13} className="text-status-green" aria-hidden="true" /><span className="text-text-secondary">Evidence attached · milestone {m.sequence}</span></>
                          : <><FileX size={13} className="text-text-secondary" aria-hidden="true" /><span className="text-text-secondary">No file · milestone {m.sequence}</span></>}
                      </span>
                    </td>
                    <td className={`${TD} tabular-nums text-text-secondary`}>{fmtDate(m.dueAt)}</td>
                    <td className={`${TD} tabular-nums text-text-secondary`}>{fmtDate(m.submittedAt)}</td>
                    <td className={TD}><Pill tone={t.tone}>{t.text}</Pill></td>
                    <td className={TD}><Pill tone={milestoneTone(m.status)}>{label(m.status)}</Pill></td>
                    <td className={`${TD} text-right`}>{m.status === 'SUBMITTED' && <Button size="sm" onClick={() => setOpen(m)}>Review</Button>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </QueryState>
        </Section>
      </div>
      {open && <ReviewDialog key={open.id} m={open} onClose={() => setOpen(null)} />}
    </>
  );
}
