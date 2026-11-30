import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot, History, ListFilter, Search, Users } from 'lucide-react';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { Pagination } from '../../../components/common/Pagination';
import { adminApi, fmtDateTime, label, useUsers } from '../api';
import { Heading, Pill, Section, Stat, TD, TH } from '../../beneficiary-portal/ui';

const SIZE = 25;
const SELECT = 'h-8 rounded-md border border-gov-border bg-white px-2 text-xs';
const json = (v: unknown) => (v == null ? '—' : JSON.stringify(v, null, 2));

export default function AuditPage() {
  const users = useUsers();
  const [page, setPage] = useState(0); // 0 = newest
  const [refInput, setRefInput] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const base = { size: SIZE, referenceNo, actorId };
  // Backend sorts oldest-first; read page 0 for the page count, then walk pages from the end so newest comes first.
  const meta = useQuery({ queryKey: ['admin', 'audit', base, 0], queryFn: () => adminApi.audit({ ...base, page: 0 }) });
  const totalPages = meta.data?.totalPages ?? 0;
  const backendPage = Math.max(0, totalPages - 1 - page);
  const q = useQuery({ queryKey: ['admin', 'audit', base, backendPage], queryFn: () => adminApi.audit({ ...base, page: backendPage }), enabled: meta.isSuccess });
  const pageRows = [...(q.data?.content ?? [])].reverse();
  const actions = [...new Set(pageRows.map((r) => r.action))].sort();
  const rows = pageRows.filter((r) => !action || r.action === action);
  const names = new Map((users.data?.content ?? []).map((u) => [u.id, u.fullName]));
  const reset = () => { setPage(0); setAction(''); };
  return (
    <>
      <Heading eyebrow="System" title="Audit log" hint="Every state change, newest first. Personal data is shown exactly as the backend masks it." />
      <QueryState isLoading={meta.isLoading || q.isLoading} isError={meta.isError || q.isError} error={meta.error ?? q.error} isEmpty={false} onRetry={() => { void meta.refetch(); void q.refetch(); }}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={History} label="Matching entries" value={meta.data?.totalElements ?? 0} hint={referenceNo || actorId ? 'With current filters' : 'Entire log'} />
            <Stat icon={ListFilter} label="On this page" value={rows.length} hint={`Page ${page + 1} of ${Math.max(1, totalPages)}`} />
            <Stat icon={Users} label="Distinct actors" value={new Set(pageRows.map((r) => r.actorId ?? r.actorType)).size} hint="On this page" />
            <Stat icon={Bot} label="System events" value={pageRows.filter((r) => r.actorType === 'SYSTEM').length} hint="Jobs and automated transitions on this page" />
          </div>
          <Section title="Entries" description="Action filter applies to the current page; reference and actor filter the whole log." bodyClassName="overflow-x-auto p-0"
            action={<form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); setReferenceNo(refInput.trim()); reset(); }}>
              <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
                <Input aria-label="Reference number" placeholder="Reference no. (Enter)" className="h-8 w-48 pl-8 text-xs" value={refInput} onChange={(e) => setRefInput(e.target.value)} /></div>
              <select aria-label="Filter by actor" className={SELECT} value={actorId} onChange={(e) => { setActorId(e.target.value); reset(); }}>
                <option value="">All actors</option>{(users.data?.content ?? []).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
              </select>
              <select aria-label="Filter by action" className={SELECT} value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="">All actions</option>{actions.map((a) => <option key={a} value={a}>{label(a)}</option>)}
              </select>
            </form>}>
            {rows.length ? (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>Time</th><th className={TH}>Actor</th><th className={TH}>Action</th><th className={TH}>Entity</th><th className={TH}>Remark</th><th className={TH}>IP</th><th className={TH}>Change</th></tr></thead>
                <tbody className="divide-y divide-gov-border">{rows.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-slate-50">
                    <td className={`${TD} whitespace-nowrap tabular-nums text-text-secondary`}>{fmtDateTime(r.occurredAt)}</td>
                    <td className={TD}><span className="block">{(r.actorId && names.get(r.actorId)) ?? label(r.actorRole ?? r.actorType)}</span>
                      <span className="text-xs text-text-secondary">{label(r.actorRole)} · {label(r.actorType)}</span></td>
                    <td className={TD}><Pill tone="blue">{label(r.action)}</Pill></td>
                    <td className={TD}><span className="block">{r.entityType}</span><span className="font-mono text-xs text-text-secondary">{r.referenceNo ?? r.entityId ?? '—'}</span></td>
                    <td className={`${TD} max-w-xs text-text-secondary`}>{r.remark ?? '—'}</td>
                    <td className={`${TD} font-mono text-xs text-text-secondary`}>{r.ipAddress ?? '—'}</td>
                    <td className={TD}>{r.oldValue == null && r.newValue == null ? <span className="text-text-secondary">—</span> : (
                      <details className="text-xs"><summary className="cursor-pointer text-gov-blue">View</summary>
                        <div className="mt-1 grid gap-2 sm:grid-cols-2"><pre className="max-w-xs overflow-auto rounded bg-slate-50 p-2">{json(r.oldValue)}</pre><pre className="max-w-xs overflow-auto rounded bg-slate-50 p-2">{json(r.newValue)}</pre></div>
                      </details>)}</td>
                  </tr>))}</tbody>
              </table>
            ) : <p className="p-8 text-center text-sm text-text-secondary">No audit entries match these filters.</p>}
            <div className="border-t border-gov-border px-5">
              <Pagination page={page} totalPages={totalPages} totalElements={meta.data?.totalElements ?? 0} onPageChange={(p) => { setPage(p); setAction(''); }} />
            </div>
          </Section>
        </div>
      </QueryState>
    </>
  );
}
