import { Link } from 'react-router-dom';
import { Award, Check, Gauge, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { appliedBySchemeId, useMyApplications, useMyEligibility, useMyProfile } from '../api';
import { ScoreChart } from '../charts';
import { Bar, Heading, NeedProfile, Panel, Pill, Section, Stat, TD, TH } from '../ui';

export default function EligibilityPage() {
  const profile = useMyProfile();
  const q = useMyEligibility();
  const apps = useMyApplications();
  const needsProfile = profile.isSuccess && profile.data === null;
  const applied = appliedBySchemeId(apps.data);
  const sorted = [...(q.data ?? [])].sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
  const eligibleCount = sorted.filter((s) => s.eligible).length;
  const avg = sorted.length ? Math.round(sorted.reduce((s, x) => s + x.score, 0) / sorted.length) : 0;
  const blockers = sorted.reduce((n, s) => n + s.criterionResults.filter((c) => c.mandatory && !c.passed).length, 0);
  return (
    <>
      <Heading title="My eligibility" hint={sorted.length ? `You qualify for ${eligibleCount} of ${sorted.length} open schemes. Scores update when your profile changes.` : 'Live score against every open scheme, based on your profile.'}
        action={<Button asChild variant="outline"><Link to="/beneficiary/profile">Update profile</Link></Button>} />
      {needsProfile ? <NeedProfile /> : (
        <QueryState isLoading={q.isLoading || profile.isLoading} isError={q.isError} error={q.error} isEmpty={!q.data?.length} onRetry={() => void q.refetch()} emptyMessage="No open schemes right now.">
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={ShieldCheck} label="Eligible schemes" value={<>{eligibleCount}<span className="text-base font-normal text-text-secondary"> / {sorted.length}</span></>} hint={<Bar pct={sorted.length ? (eligibleCount / sorted.length) * 100 : 0} />} />
              <Stat icon={Gauge} label="Average score" value={`${avg}/100`} hint="Across all open schemes" />
              <Stat icon={Award} label="Best match" value={`${sorted[0]?.score ?? 0}/100`} hint={sorted[0]?.schemeCode} />
              <Stat icon={ShieldAlert} label="Blocking rules" value={blockers} hint={blockers ? 'Mandatory rules you do not meet' : 'No mandatory rule failures'} />
            </div>

            <Section title="Score comparison" description="Weighted share of rules met per scheme; a failed mandatory rule makes a scheme ineligible">
              <ScoreChart rows={sorted} />
            </Section>

            <div className="grid gap-6 xl:grid-cols-2">
              {sorted.map((s) => {
                const met = s.criterionResults.filter((c) => c.passed).length;
                const blocking = s.criterionResults.filter((c) => c.mandatory && !c.passed);
                const app = applied.get(s.schemeId);
                return (
                  <article key={s.schemeId} aria-label={s.schemeName}>
                    <Panel className="h-full p-0">
                      <div className="flex items-start justify-between gap-3 p-5">
                        <div><p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{s.schemeCode}</p><h2 className="text-lg font-semibold">{s.schemeName}</h2>
                          <p className="mt-0.5 text-xs text-text-secondary">{met}/{s.criterionResults.length} rules met</p></div>
                        <div className="text-right"><p className="text-3xl font-semibold tabular-nums">{s.score}<span className="text-sm font-normal text-text-secondary">/100</span></p>
                          <Pill tone={s.eligible ? 'green' : 'red'}>{s.eligible ? 'Eligible' : 'Not eligible'}</Pill></div>
                      </div>
                      <div className="px-5"><Bar pct={s.score} tone={s.eligible ? 'bg-status-green' : 'bg-status-red'} track={s.eligible ? 'bg-emerald-100' : 'bg-red-100'} /></div>
                      {blocking.length > 0 && (
                        <p role="note" className="mx-5 mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                          Blocked by mandatory rule{blocking.length > 1 ? 's' : ''}: {blocking.map((c) => c.description).join('; ')}
                        </p>
                      )}
                      {s.criterionResults.length > 0 && (
                        <table className="mt-4 w-full border-t border-gov-border text-sm">
                          <thead className="bg-slate-50"><tr><th className={TH}>Rule</th><th className={TH}>Your value</th><th className={`${TH} text-right`}>Points</th></tr></thead>
                          <tbody className="divide-y divide-gov-border">
                            {s.criterionResults.map((c) => (
                              <tr key={c.criterionId}>
                                <td className={TD}><span className="flex items-start gap-2">
                                  {c.passed ? <Check size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-label="Passed" /> : <X size={16} className="mt-0.5 shrink-0 text-red-600" aria-label="Failed" />}
                                  <span>{c.description}{c.mandatory && <span className="ml-2 rounded border border-amber-200 bg-amber-50 px-1.5 text-[11px] text-amber-800">Mandatory</span>}</span></span></td>
                                <td className={`${TD} text-text-secondary`}>{c.beneficiaryValue ?? '—'}</td>
                                <td className={`${TD} text-right font-medium tabular-nums`}>{c.pointsAwarded}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      <div className="flex flex-wrap gap-2 border-t border-gov-border bg-slate-50/60 p-4">
                        {app ? <Button asChild variant="outline" size="sm"><Link to={`/beneficiary/applications/${app.id}`}>Applied · track {app.referenceNo}</Link></Button>
                          : s.eligible && <Button asChild size="sm"><Link to={`/beneficiary/applications/new?schemeId=${s.schemeId}`}>Apply</Link></Button>}
                        <Button asChild variant="ghost" size="sm"><Link to={`/beneficiary/schemes/${s.schemeId}`}>Scheme details</Link></Button>
                      </div>
                    </Panel>
                  </article>
                );
              })}
            </div>
          </div>
        </QueryState>
      )}
    </>
  );
}
