import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QueryState } from '../../../components/states/QueryState';
import { financeApi, fmtDate, formatINR, label } from '../api';
import { Heading, Panel, Pill, statusTone } from '../ui';

export default function ApplicationSchedulePage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['fin', 'schedule', id], queryFn: () => financeApi.schedule(id), enabled: !!id });
  const rows = [...(q.data ?? [])].sort((a, b) => a.sequence - b.sequence);
  const first = rows[0];
  return (
    <>
      <Heading title={first ? `Disbursement schedule · ${first.referenceNo}` : 'Disbursement schedule'}
        hint={first ? `${first.beneficiaryName} · ${first.schemeName}` : undefined}
        action={<Link className="text-sm text-blue-700 hover:underline" to="/finance/disbursements">Back to disbursements</Link>} />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!rows.length}
        emptyMessage="This application has no disbursement schedule yet." onRetry={() => void q.refetch()}>
        <Panel>
          <ol className="relative ml-2 border-l border-slate-200">
            {rows.map((t) => (
              <li key={t.id} className="mb-6 ml-6 last:mb-0">
                <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-gov-blue text-xs font-bold text-white">{t.sequence}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">Tranche {t.sequence}</h2>
                  <Pill tone={statusTone(t.status)}>{label(t.status)}</Pill>
                  <span className="ml-auto tabular-nums font-semibold">{formatINR(t.amount)}</span>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                  <div><dt className="text-text-secondary">Due</dt><dd>{fmtDate(t.dueAt)}</dd></div>
                  <div><dt className="text-text-secondary">Released</dt><dd>{fmtDate(t.releasedAt)}</dd></div>
                  <div><dt className="text-text-secondary">Paid</dt><dd>{fmtDate(t.paidAt)}</dd></div>
                  <div><dt className="text-text-secondary">Treasury reference</dt><dd className="break-all">{t.treasuryReference ?? '—'}</dd></div>
                  <div className="col-span-2">
                    <dt className="text-text-secondary">Milestone</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      {t.milestoneName ?? '—'}
                      {t.milestoneStatus && <Pill tone={statusTone(t.milestoneStatus)}>{label(t.milestoneStatus)}</Pill>}
                    </dd>
                  </div>
                </dl>
                {t.status === 'PENDING' && !t.releasable && t.blockedReason && <p className="mt-2 text-xs text-red-700">{t.blockedReason}</p>}
              </li>
            ))}
          </ol>
        </Panel>
      </QueryState>
    </>
  );
}
