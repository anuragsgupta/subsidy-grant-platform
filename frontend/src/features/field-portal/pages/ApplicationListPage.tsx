import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { STATUSES, fieldApi, fmtDate, inr, label } from '../api';
import { Heading, Panel, Pill, statusTone } from '../ui';

export default function ApplicationListPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const search = params.get('search') ?? '';
  const page = Number(params.get('page') ?? 0);
  const [text, setText] = useState(search);
  const set = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setParams(n); };
  const q = useQuery({ queryKey: ['fp', 'apps', status, search, page], queryFn: () => fieldApi.list({ status, search, page }) });
  return (
    <>
      <Heading title="Assigned applications" />
      <div className="mb-4 flex flex-wrap gap-3">
        <select aria-label="Status filter" className="h-9 rounded-md border bg-white px-3 text-sm" value={status} onChange={(e) => set('status', e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); set('search', text.trim()); }}>
          <input aria-label="Search" className="h-9 rounded-md border px-3 text-sm" placeholder="Reference or beneficiary" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="outline" size="sm">Search</Button>
        </form>
      </div>
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.content.length} onRetry={() => void q.refetch()} emptyMessage="No applications match.">
        <Panel className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="p-3">Reference</th><th>Beneficiary</th><th>Scheme</th><th>Requested</th><th>Status</th><th>Submitted</th><th /></tr></thead>
            <tbody className="divide-y">{q.data?.content.map((a) => (
              <tr key={a.id}>
                <td className="p-3 font-medium">{a.referenceNo}</td><td>{a.beneficiaryFullName}</td><td>{a.schemeName}</td><td>{inr(a.requestedAmount)}</td>
                <td><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill>{a.escalatedAt && <span className="ml-1"><Pill tone="red">Escalated</Pill></span>}</td>
                <td>{fmtDate(a.submittedAt)}</td>
                <td className="pr-3 text-right"><Button asChild size="sm" variant="outline"><Link to={`/field/applications/${a.id}`}>Open</Link></Button></td>
              </tr>))}</tbody>
          </table>
        </Panel>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span>Page {(q.data?.currentPage ?? 0) + 1} of {Math.max(1, q.data?.totalPages ?? 1)} ({q.data?.totalElements ?? 0} total)</span>
          <span className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => set('page', String(page - 1))}>Previous</Button>
            <Button size="sm" variant="outline" disabled={!q.data || q.data.last} onClick={() => set('page', String(page + 1))}>Next</Button>
          </span>
        </div>
      </QueryState>
    </>
  );
}
