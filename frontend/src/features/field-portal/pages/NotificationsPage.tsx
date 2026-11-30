import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { fieldApi, label } from '../api';
import type { Notice } from '../api';
import { Heading, Pill, Section, Segmented, errMsg } from '../ui';

// Shared by the field, district and finance portals: keep it role-neutral.
const VIEWS = ['All', 'Unread'] as const;

export default function NotificationsPage() {
  const [page, setPage] = useState(0);
  const [view, setView] = useState<(typeof VIEWS)[number]>('All');
  const navigate = useNavigate();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['fp', 'notes', page], queryFn: () => fieldApi.notifications(page) });
  const refresh = () => client.invalidateQueries({ queryKey: ['fp'] });
  const read = useMutation({ mutationFn: fieldApi.markRead, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: fieldApi.markAllRead, onSuccess: refresh });
  const open = (n: Notice) => {
    if (!n.readAt) read.mutate(n.id);
    if (n.link) navigate(n.link);
  };
  const items = q.data?.content ?? [];
  const unread = items.filter((n) => !n.readAt);
  const shown = view === 'Unread' ? unread : items;
  return (
    <>
      <Heading eyebrow="Inbox" title="Notifications" hint="Assignments, decisions and reminders sent to you. Opening one marks it read."
        action={<Button variant="outline" size="sm" disabled={readAll.isPending} onClick={() => readAll.mutate()}>Mark all read</Button>} />
      {(read.isError || readAll.isError) && <p role="alert" className="mb-2 text-sm text-red-700">{errMsg(read.error ?? readAll.error)}</p>}
      <Section title="Messages" description={q.data ? `${q.data.totalElements} total · ${unread.length} unread on this page` : undefined} bodyClassName="p-0"
        action={<Segmented label="Show" options={VIEWS} value={view} onChange={setView} counts={{ All: items.length, Unread: unread.length }} />}>
        <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!shown.length} emptyMessage={view === 'Unread' ? 'No unread notifications on this page.' : 'No notifications.'} onRetry={() => void q.refetch()}>
          <ul className="divide-y divide-gov-border">{shown.map((n) => (
            <li key={n.id}>
              <button className={`group flex w-full items-start gap-3 px-5 py-3 text-left text-sm hover:bg-slate-50 ${n.readAt ? '' : 'bg-gov-blue/5'}`} onClick={() => open(n)}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-gov-blue'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2"><span className={n.readAt ? 'font-medium text-text-primary' : 'font-semibold text-text-primary'}>{n.title}</span>
                    {!n.readAt && <Pill tone="blue">New</Pill>}<span className="text-[11px] uppercase tracking-wider text-text-secondary">{label(n.type)}</span></span>
                  <span className="mt-0.5 block text-text-secondary">{n.message}</span>
                </span>
                <span className="whitespace-nowrap text-xs tabular-nums text-text-secondary">{new Date(n.createdAt).toLocaleString('en-IN')}</span>
                {n.link && <ArrowRight size={16} className="mt-0.5 text-slate-300 group-hover:text-gov-blue" aria-hidden="true" />}
              </button>
            </li>))}</ul>
        </QueryState>
        <div className="flex items-center justify-between border-t border-gov-border px-5 py-3 text-sm text-text-secondary">
          <span className="tabular-nums">Page {page + 1} of {Math.max(1, q.data?.totalPages ?? 1)}</span>
          <span className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={!q.data || q.data.last} onClick={() => setPage(page + 1)}>Next</Button>
          </span>
        </div>
      </Section>
    </>
  );
}
