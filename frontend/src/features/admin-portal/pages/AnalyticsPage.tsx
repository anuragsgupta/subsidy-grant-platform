import { Banknote, Clock, Hourglass, Wallet } from 'lucide-react';
import { QueryState } from '../../../components/states/QueryState';
import { budgetBy, inr, inrCompact, pct, total, useDemand, useTurnaround, useUtilization } from '../api';
import type { DemandRow } from '../api';
import { BarsChart, C1, C2, C3, TRACK } from '../charts';
import { Bar, Heading, Section, Stat } from '../../beneficiary-portal/ui';

/** Pending demand vs remaining budget, summed per scheme. */
function demandByScheme(rows: DemandRow[]) {
  const m = new Map<string, { name: string; pending: number; remaining: number; count: number }>();
  for (const r of rows) {
    const d = m.get(r.schemeId) ?? { name: r.schemeName, pending: 0, remaining: 0, count: 0 };
    d.pending += Number(r.pendingAmount); d.remaining += Number(r.remaining); d.count += Number(r.pendingCount);
    m.set(r.schemeId, d);
  }
  return [...m.values()];
}

export default function AnalyticsPage() {
  const util = useUtilization();
  const demand = useDemand();
  const turn = useTurnaround();
  const regions = budgetBy(util.data ?? [], 'region');
  const allocated = total(regions, (r) => r.allocated);
  const disbursed = total(regions, (r) => r.disbursed);
  const committed = total(regions, (r) => r.committed);
  const schemes = demandByScheme(demand.data ?? []);
  const pending = total(schemes, (s) => s.pending);
  const pendingCount = total(schemes, (s) => s.count);
  const timed = (turn.data ?? []).filter((t) => t.avgDecisionDays != null);
  const avgDays = timed.length ? Math.round((total(timed, (t) => t.avgDecisionDays) / timed.length) * 10) / 10 : null;
  const aging = total(turn.data ?? [], (t) => t.agingApplications);
  return (
    <>
      <Heading eyebrow="Overview" title="Analytics" hint="Budget utilisation, demand pressure and decision turnaround across regions and schemes." />
      <QueryState isLoading={util.isLoading} isError={util.isError} error={util.error} isEmpty={false} onRetry={() => void util.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={Wallet} label="Allocated budget" value={inrCompact(allocated)} hint={`${inr(allocated - committed - disbursed)} remaining`} />
            <Stat icon={Banknote} label="Disbursed" value={inrCompact(disbursed)} hint={<><Bar pct={pct(disbursed, allocated)} /><p className="mt-1.5">{pct(disbursed, allocated)}% utilisation · {inr(committed)} committed</p></>} />
            <Stat icon={Hourglass} label="Pending demand" value={inrCompact(pending)} hint={`${pendingCount} application${pendingCount === 1 ? '' : 's'} awaiting decision`} />
            <Stat icon={Clock} label="Avg decision time" value={avgDays === null ? '—' : `${avgDays} days`} hint={`${aging} application${aging === 1 ? '' : 's'} past the aging threshold`} />
          </div>
          <Section title="Budget by region" description="Disbursed, committed and remaining allocation per region">
            <BarsChart title="Budget by region" stacked series={[['disbursed', 'Disbursed', C1], ['committed', 'Committed', C2], ['remaining', 'Remaining', TRACK]]}
              data={regions.map((r) => ({ name: r.name, disbursed: r.disbursed, committed: r.committed, remaining: Math.max(0, r.remaining) }))} />
          </Section>
          <div className="grid gap-6 xl:grid-cols-2">
            <Section title="Demand vs remaining budget" description="Requested amount of in-review applications against unspent allocation, per scheme">
              {demand.isError ? <p className="text-sm text-red-700">Demand data unavailable.</p>
                : <BarsChart title="Pending demand vs remaining budget" series={[['pending', 'Pending demand', C3], ['remaining', 'Remaining budget', C1]]}
                  data={schemes.map((s) => ({ name: s.name, pending: s.pending, remaining: s.remaining }))} />}
            </Section>
            <Section title="Decision turnaround" description="Average days from submission to decision, per region">
              {turn.isError ? <p className="text-sm text-red-700">Turnaround data unavailable.</p>
                : <BarsChart title="Average decision days by region" money={false} series={[['days', 'Avg days', C1]]}
                  data={timed.map((t) => ({ name: t.regionName, days: Number(t.avgDecisionDays) }))} />}
            </Section>
          </div>
        </div>
      </QueryState>
    </>
  );
}
