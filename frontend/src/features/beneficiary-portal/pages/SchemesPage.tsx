import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { inr, portalApi } from '../api';
import { Heading, Panel, Pill } from '../ui';

export function SchemeListPage() {
  const q = useQuery({ queryKey: ['bp', 'schemes'], queryFn: () => portalApi.schemes() });
  return (
    <>
      <Heading title="Grant schemes" hint="Browse schemes and their rules." />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage="No schemes available.">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data?.map((s) => (
            <Panel key={s.id}>
              <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-semibold text-slate-500">{s.code}</p><h2 className="font-semibold">{s.name}</h2></div><Pill tone={s.status === 'OPEN' ? 'green' : 'slate'}>{s.status}</Pill></div>
              <p className="mt-3 text-sm text-slate-600">{inr(s.minGrantAmount)} – {inr(s.maxGrantAmount)}</p>
              <Button asChild variant="outline" className="mt-4"><Link to={`/beneficiary/schemes/${s.id}`}>View details</Link></Button>
            </Panel>
          ))}
        </div>
      </QueryState>
    </>
  );
}

export function SchemeDetailPage() {
  const { id = '' } = useParams();
  const scheme = useQuery({ queryKey: ['bp', 'scheme', id], queryFn: () => portalApi.scheme(id) });
  const criteria = useQuery({ queryKey: ['bp', 'scheme', id, 'criteria'], queryFn: () => portalApi.criteria(id) });
  const s = scheme.data;
  return (
    <>
      <Link className="text-sm text-blue-700 hover:underline" to="/beneficiary/schemes">&larr; Schemes</Link>
      <QueryState isLoading={scheme.isLoading} isError={scheme.isError} error={scheme.error} isEmpty={!s} onRetry={() => void scheme.refetch()} emptyMessage="Scheme not found.">
        {s && (
          <div className="mt-4 space-y-4">
            <Heading title={s.name} hint={s.description ?? undefined} action={s.status === 'OPEN' ? <Button asChild><Link to={`/beneficiary/applications/new?schemeId=${s.id}`}>Apply</Link></Button> : <Pill>{s.status}</Pill>} />
            <Panel><p className="text-sm">Grant range: <strong>{inr(s.minGrantAmount)} – {inr(s.maxGrantAmount)}</strong></p><p className="mt-1 text-sm text-slate-600">Open {s.startDate} to {s.endDate}</p></Panel>
            <Panel><h2 className="font-semibold">Eligibility rules</h2>
              {criteria.data?.length ? <ul className="mt-3 divide-y text-sm">{criteria.data.map((c) => <li key={c.id} className="py-2">{c.description || `${c.attribute} ${c.operator} ${c.threshold}`}{c.mandatory && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs text-amber-800">Mandatory</span>}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">{criteria.isLoading ? 'Loading…' : 'No published rules.'}</p>}</Panel>
          </div>
        )}
      </QueryState>
    </>
  );
}
