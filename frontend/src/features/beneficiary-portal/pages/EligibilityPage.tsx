import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { useMyEligibility, useMyProfile } from '../api';
import { Heading, NeedProfile, Panel, Pill } from '../ui';

export default function EligibilityPage() {
  const profile = useMyProfile();
  const q = useMyEligibility();
  const needsProfile = profile.isSuccess && profile.data === null;
  return (
    <>
      <Heading title="My eligibility" hint="Live score against every open scheme, based on your profile." />
      {needsProfile ? <NeedProfile /> : (
        <QueryState isLoading={q.isLoading || profile.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage="No open schemes right now.">
          <div className="grid gap-4 lg:grid-cols-2">
            {q.data?.map((s) => (
              <Panel key={s.schemeId}>
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-xs font-semibold tracking-wider text-slate-500">{s.schemeCode}</p><h2 className="text-lg font-semibold">{s.schemeName}</h2></div>
                  <div className="text-right"><p className="text-2xl font-bold">{s.score}<span className="text-sm font-normal text-slate-500">/100</span></p>
                    <Pill tone={s.eligible ? 'green' : 'red'}>{s.eligible ? 'Eligible' : 'Not eligible'}</Pill></div>
                </div>
                <ul className="mt-4 divide-y text-sm">
                  {s.criterionResults.map((c) => (
                    <li key={c.criterionId} className="flex items-start gap-2 py-2">
                      {c.passed ? <Check size={16} className="mt-0.5 text-emerald-600" aria-label="Passed" /> : <X size={16} className="mt-0.5 text-red-600" aria-label="Failed" />}
                      <span className="flex-1">{c.description}{c.mandatory && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs text-amber-800">Mandatory</span>}
                        {c.beneficiaryValue && <span className="block text-xs text-slate-500">Your value: {c.beneficiaryValue}</span>}</span>
                      <span className="text-xs text-slate-500">{c.pointsAwarded} pts</span>
                    </li>
                  ))}
                </ul>
                {s.eligible && <Button asChild className="mt-4"><Link to={`/beneficiary/applications/new?schemeId=${s.schemeId}`}>Apply</Link></Button>}
              </Panel>
            ))}
          </div>
        </QueryState>
      )}
    </>
  );
}
