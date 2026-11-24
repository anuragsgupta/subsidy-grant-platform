import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { QueryState } from '../../../components/states/QueryState';
import { inr, label, portalApi, useMyApplications } from '../api';
import { Heading, Panel, Pill, statusTone } from '../ui';

// No "my tranches" list endpoint exists (GET /disbursements is staff-only), so fetch each approved application's schedule.
const PAYABLE = ['APPROVED', 'CLOSED'];

export default function DisbursementsPage() {
  const apps = useMyApplications();
  const approved = (apps.data ?? []).filter((a) => PAYABLE.includes(a.status));
  const schedules = useQueries({ queries: approved.map((a) => ({ queryKey: ['bp', 'tranches', a.id], queryFn: () => portalApi.tranches(a.id) })) });
  return (
    <>
      <Heading title="Disbursements" hint="Payment schedule for your approved applications." />
      <QueryState isLoading={apps.isLoading} isError={apps.isError} error={apps.error} isEmpty={!approved.length} onRetry={() => void apps.refetch()} emptyMessage="No approved applications yet, so there are no payments to show.">
        <div className="space-y-4">
          {approved.map((a, i) => {
            const s = schedules[i];
            return (
              <Panel key={a.id}>
                <h2 className="font-semibold"><Link className="text-blue-700 hover:underline" to={`/beneficiary/applications/${a.id}`}>{a.referenceNo}</Link> · {a.schemeName}</h2>
                {s.isError ? <p className="mt-2 text-sm text-red-700">Schedule unavailable.</p> : !s.data?.length ? <p className="mt-2 text-sm text-slate-500">{s.isLoading ? 'Loading…' : 'No tranches scheduled.'}</p> : (
                  <table className="mt-3 w-full text-left text-sm"><thead className="text-slate-500"><tr><th className="py-1">#</th><th>Milestone</th><th>Amount</th><th>Due</th><th>Status</th><th>Paid</th></tr></thead>
                    <tbody className="divide-y">{s.data.map((t) => (
                      <tr key={t.id}><td className="py-2">{t.sequence}</td><td>{t.milestoneName ?? '—'}</td><td>{inr(t.amount)}</td><td>{t.dueAt ? new Date(t.dueAt).toLocaleDateString() : '—'}</td>
                        <td><Pill tone={statusTone(t.status)}>{label(t.status)}</Pill></td><td>{t.paidAt ? new Date(t.paidAt).toLocaleDateString() : '—'}</td></tr>))}</tbody></table>
                )}
              </Panel>
            );
          })}
        </div>
      </QueryState>
    </>
  );
}
