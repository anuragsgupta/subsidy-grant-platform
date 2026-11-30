import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlarmClock, Inbox, Loader2, Percent, Search, ShieldCheck } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { QueryState } from '../../../components/states/QueryState';
import { ApiError } from '../../../services/api-client';
import { daysPastDue, districtApi, evidenceTiming, fmtDate, label, useMilestones } from '../api';
import type { Milestone, MilestoneStatus } from '../api';
import { Bar, Heading, Photo, Pill, Section, Segmented, Stat, TD, TH, errMsg, milestoneTone, openFile } from '../ui';

/** Images inline; other types (PDF) open in a new tab. The blob's type comes from the file endpoint's Content-Type. */
function EvidencePreview({ m }: { m: Milestone }) {
  const fileId = m.evidenceFileId as string;
  const q = useQuery({ queryKey: ['fp', 'file', fileId], queryFn: () => districtApi.file(fileId), staleTime: Infinity });
  return (
    <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={false} skeletonRows={1} onRetry={() => void q.refetch()}>
      {q.data?.type.startsWith('image/') ? <Photo fileId={fileId} /> : (
        <Button type="button" variant="outline" size="sm"
          onClick={() => openFile(fileId, m.name, false).catch((e) => toast.error(errMsg(e, 'Could not open the file.')))}>Open evidence file</Button>
      )}
    </QueryState>
  );
}

function ReviewDialog({ m, onClose }: { m: Milestone; onClose: () => void }) {
  const client = useQueryClient();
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
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-dvh overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none">
        <DialogTitle>Review evidence: {m.name}</DialogTitle>
        <DialogDescription>{m.referenceNo} · {m.beneficiaryName} · submitted {fmtDate(m.submittedAt)}</DialogDescription>
        <div className="space-y-4 text-sm">
          <div><h3 className="font-medium">Required evidence</h3><p className="text-text-secondary">{m.description || '—'}</p></div>
          <div><h3 className="mb-1 font-medium">Submitted evidence</h3>{m.evidenceFileId ? <EvidencePreview m={m} /> : <p>No file attached.</p>}</div>
          <div>
            <label htmlFor="reject-reason" className="font-medium">Rejection reason (required to reject)</label>
            <textarea id="reject-reason" rows={3} maxLength={1000} className="mt-1 w-full rounded-md border p-2" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" disabled={busy || !reason.trim()} onClick={() => review.mutate(false)}>
              {busy && review.variables === false && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}Reject
            </Button>
            <Button type="button" disabled={busy} onClick={() => review.mutate(true)}>
              {busy && review.variables === true && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}Verify
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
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
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className={TH}>Reference</th><th className={TH}>Beneficiary</th><th className={TH}>Scheme</th><th className={TH}>Milestone</th>
                <th className={TH}>Due</th><th className={TH}>Submitted</th><th className={TH}>Timing</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody className="divide-y divide-gov-border">{rows.map((m) => {
                const t = evidenceTiming(m);
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className={TD}><Link className="font-medium text-gov-blue hover:underline" to={`/district/applications/${m.applicationId}`}>{m.referenceNo}</Link></td>
                    <td className={TD}>{m.beneficiaryName}</td>
                    <td className={TD}>{m.schemeName}</td>
                    <td className={TD}><span className="block">{m.name}</span><span className="text-xs tabular-nums text-text-secondary">Milestone {m.sequence}</span></td>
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
