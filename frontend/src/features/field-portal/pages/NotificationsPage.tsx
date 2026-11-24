import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { fieldApi } from '../api';
import type { Notice } from '../api';
import { Heading, Panel, errMsg } from '../ui';

export default function NotificationsPage() {
  const [page, setPage] = useState(0);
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
  return (
    <>
      <Heading title="Notifications" action={<Button variant="outline" size="sm" disabled={readAll.isPending} onClick={() => readAll.mutate()}>Mark all read</Button>} />
      {(read.isError || readAll.isError) && <p role="alert" className="mb-2 text-sm text-red-700">{errMsg(read.error ?? readAll.error)}</p>}
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.content.length} emptyMessage="No notifications." onRetry={() => void q.refetch()}>
        <Panel className="p-0">
          <ul className="divide-y">{q.data?.content.map((n) => (
            <li key={n.id}>
              <button className={`w-full p-4 text-left text-sm hover:bg-slate-50 ${n.readAt ? '' : 'bg-blue-50'}`} onClick={() => open(n)}>
                <span className="block font-medium">{n.title}</span><span className="block">{n.message}</span>
                <span className="block text-xs text-text-secondary">{new Date(n.createdAt).toLocaleString('en-IN')}</span>
              </button>
            </li>))}</ul>
        </Panel>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={!q.data || q.data.last} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </QueryState>
    </>
  );
}
