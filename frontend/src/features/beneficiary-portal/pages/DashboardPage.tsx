import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { useMyApplications, useMyEligibility, useMyProfile } from '../api';
import type { Beneficiary } from '../api';
import { Heading, NeedProfile, Panel, Pill } from '../ui';

const FIELDS: (keyof Beneficiary)[] = ['fullName', 'identityReference', 'phone', 'email', 'address', 'regionCode', 'dateOfBirth', 'gender', 'socialCategory', 'annualIncome', 'landHoldingAcres', 'houseAreaSqft'];
const completeness = (b: Beneficiary) => Math.round((FIELDS.filter((f) => b[f] !== null && b[f] !== '' && b[f] !== undefined).length / FIELDS.length) * 100);

export default function DashboardPage() {
  const profile = useMyProfile();
  const elig = useMyEligibility();
  const apps = useMyApplications();
  const pct = profile.data ? completeness(profile.data) : 0;
  const counts = (apps.data ?? []).reduce<Record<string, number>>((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {});
  const top = [...(elig.data ?? [])].sort((a, b) => b.score - a.score).slice(0, 3);
  return (
    <>
      <Heading title="Dashboard" hint="Your profile, eligibility and application progress at a glance." />
      <QueryState isLoading={profile.isLoading} isError={profile.isError} error={profile.error} isEmpty={false} onRetry={() => void profile.refetch()}>
        {profile.data === null ? <NeedProfile /> : (
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel>
              <h2 className="font-semibold">Profile completeness</h2>
              <p className="mt-2 text-3xl font-bold">{pct}%</p>
              <div className="mt-2 h-2 rounded bg-slate-100"><div className="h-2 rounded bg-gov-blue" style={{ width: `${pct}%` }} /></div>
              {pct < 100 && <Button asChild variant="outline" size="sm" className="mt-4"><Link to="/beneficiary/profile">Complete profile</Link></Button>}
            </Panel>
            <Panel>
              <h2 className="font-semibold">Top eligible schemes</h2>
              {elig.isError ? <p className="mt-2 text-sm text-red-700">Eligibility unavailable.</p> : !top.length ? <p className="mt-2 text-sm text-slate-500">{elig.isLoading ? 'Loading…' : 'No open schemes.'}</p> : (
                <ul className="mt-2 space-y-2 text-sm">{top.map((s) => <li key={s.schemeId} className="flex justify-between gap-2"><span>{s.schemeName}</span><Pill tone={s.eligible ? 'green' : 'red'}>{s.score}</Pill></li>)}</ul>
              )}
              <Link className="mt-3 inline-block text-sm text-blue-700 hover:underline" to="/beneficiary/eligibility">All schemes</Link>
            </Panel>
            <Panel>
              <h2 className="font-semibold">Applications</h2>
              {apps.isError ? <p className="mt-2 text-sm text-red-700">Applications unavailable.</p> : (
                <>
                  <p className="mt-2 text-3xl font-bold">{apps.data?.length ?? 0}</p>
                  <ul className="mt-2 space-y-1 text-sm">{Object.entries(counts).map(([s, n]) => <li key={s} className="flex justify-between"><span>{s.replace(/_/g, ' ')}</span><span className="font-medium">{n}</span></li>)}</ul>
                </>
              )}
              <Link className="mt-3 inline-block text-sm text-blue-700 hover:underline" to="/beneficiary/applications">View applications</Link>
            </Panel>
          </div>
        )}
      </QueryState>
    </>
  );
}
