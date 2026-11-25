import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { QueryState } from '../../../components/states/QueryState';
import { ApiError } from '../../../services/api-client';
import { districtApi, fmtDate, label, useMilestones } from '../api';
import type { Milestone, MilestoneStatus } from '../api';
import { Heading, Panel, Photo, Pill, errMsg, openFile } from '../ui';
import { statusTone } from '../../finance-portal/ui';

const TABS: { key: string; text: string; statuses: MilestoneStatus[]; empty: string }[] = [
  { key: 'awaiting', text: 'Awaiting review', statuses: ['SUBMITTED'], empty: 'No evidence is waiting for review.' },
  { key: 'overdue', text: 'Overdue', statuses: ['OVERDUE'], empty: 'No milestones are overdue.' },
  { key: 'reviewed', text: 'Reviewed', statuses: ['VERIFIED', 'REJECTED'], empty: 'No evidence has been reviewed yet.' },
];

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

const Cell = ({ k, children }: { k: string; children: ReactNode }) => (
  <div><span className="text-text-secondary sm:hidden">{k}: </span>{children}</div>
);
const GRID = 'sm:grid sm:grid-cols-[1.2fr_1.2fr_1fr_1.2fr_0.8fr_0.8fr_auto] sm:items-center sm:gap-3';

export default function ComplianceReviewPage() {
  const [tab, setTab] = useState(TABS[0]);
  const [open, setOpen] = useState<Milestone | null>(null);
  const q = useMilestones(tab.statuses);
  return (
    <>
      <Heading title="Compliance review" hint="Verify or reject milestone evidence submitted by beneficiaries in your district." />
      <div role="tablist" aria-label="Milestone status" className="mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.key} role="tab" type="button" aria-selected={tab.key === t.key} onClick={() => setTab(t)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${tab.key === t.key ? 'bg-gov-blue text-white' : 'bg-white text-text-secondary hover:bg-slate-100'}`}>{t.text}</button>
        ))}
      </div>
      <Panel>
        <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage={tab.empty}>
          <div role="tabpanel" className="text-sm">
            <div className={`hidden border-b pb-2 font-medium text-text-secondary ${GRID}`}>
              <span>Reference</span><span>Beneficiary</span><span>Scheme</span><span>Milestone</span><span>Due</span><span>Submitted</span><span />
            </div>
            <ul className="divide-y">
              {q.data?.map((m) => (
                <li key={m.id} className={`space-y-1 py-3 sm:space-y-0 ${GRID}`}>
                  <Cell k="Reference"><Link className="font-medium text-blue-700 hover:underline" to={`/district/applications/${m.applicationId}`}>{m.referenceNo}</Link></Cell>
                  <Cell k="Beneficiary">{m.beneficiaryName}</Cell>
                  <Cell k="Scheme">{m.schemeName}</Cell>
                  <Cell k="Milestone">{m.name}</Cell>
                  <Cell k="Due">{fmtDate(m.dueAt)}</Cell>
                  <Cell k="Submitted">{fmtDate(m.submittedAt)}</Cell>
                  <div>{m.status === 'SUBMITTED'
                    ? <Button size="sm" onClick={() => setOpen(m)}>Review</Button>
                    : <Pill tone={statusTone(m.status)}>{label(m.status)}</Pill>}</div>
                </li>
              ))}
            </ul>
          </div>
        </QueryState>
      </Panel>
      {open && <ReviewDialog key={open.id} m={open} onClose={() => setOpen(null)} />}
    </>
  );
}
