import { Link } from 'react-router-dom';
import { Banknote, CheckCircle2, ClipboardList, FileText } from 'lucide-react';
import { QueryState } from '../../../components/states/QueryState';
import { STATUSES } from '../../field-portal/api';
import { appsByScheme, approvalRate, budgetBy, countByStatus, fmtDateTime, inr, inrCompact, label, pct, total, useApplications, useFlags, useMilestones, usePipeline, useRecentAudit, useSchemes, useUtilization } from '../api';
import { BarsChart, C1, C2, TRACK } from '../charts';
import { Bar, Heading, Pill, Section, Stat, TD, TH, statusTone } from '../../beneficiary-portal/ui';

const DAY = 86_400_000;
const LinkTo = ({ to, children }: { to: string; children: string }) => <Link className="text-xs font-medium text-gov-blue hover:underline" to={to}>{children}</Link>;
const Muted = ({ children }: { children: string }) => <p className="p-5 text-sm text-text-secondary">{children}</p>;

export default function DashboardPage() {
  const schemes = useSchemes();
  const pipeline = usePipeline();
  const apps = useApplications();
  const util = useUtilization();
  const audit = useRecentAudit();
  const flags = useFlags();
  const milestones = useMilestones();

  const pipe = pipeline.data ?? [];
  const byStatus = countByStatus(pipe);
  const submitted = total(pipe, (r) => r.count);
  const rate = approvalRate(pipe);
  const since = Date.now() - 30 * DAY;
  const recentApps = (apps.data?.content ?? []).filter((a) => new Date(a.createdAt).getTime() >= since).length;
  const capped = recentApps === apps.data?.content.length && (apps.data?.totalElements ?? 0) > recentApps;
  const budgets = budgetBy(util.data ?? [], 'scheme').sort((a, b) => b.usedPct - a.usedPct);
  const allocated = total(budgets, (b) => b.allocated);
  const disbursed = total(budgets, (b) => b.disbursed);
  const perScheme = appsByScheme(pipe);
  const open = (schemes.data ?? []).filter((s) => s.status === 'OPEN').length;
  const openFlags = (flags.data?.content ?? []).filter((f) => f.status === 'OPEN');
  const overdue = (milestones.data ?? []).filter((m) => m.status === 'OVERDUE').length;

  return (
    <>
      <Heading eyebrow="Admin console" title="Programme overview" hint="Schemes, application flow, budget use and compliance across all regions." />
      <QueryState isLoading={schemes.isLoading} isError={schemes.isError} error={schemes.error} isEmpty={false} onRetry={() => void schemes.refetch()}>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={FileText} label="Active schemes" value={<>{open}<span className="text-base font-normal text-text-secondary"> / {schemes.data?.length ?? 0}</span></>} hint="Open for applications" />
            <Stat icon={ClipboardList} label="Applications (30 days)" value={apps.isSuccess ? `${recentApps}${capped ? '+' : ''}` : '—'} hint={`${submitted} submitted in total`} />
            <Stat icon={CheckCircle2} label="Approval rate" value={rate === null ? '—' : `${rate}%`} hint="Approved share of decided applications" />
            <Stat icon={Banknote} label="Funds disbursed" value={inrCompact(disbursed)}
              hint={<><Bar pct={pct(disbursed, allocated)} /><p className="mt-1.5">{pct(disbursed, allocated)}% of {inr(allocated)} budget</p></>} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Section title="Applications by status" description={`${submitted} submitted applications (drafts excluded)`} action={<LinkTo to="/admin/analytics">Analytics</LinkTo>}>
              {pipeline.isError ? <p className="text-sm text-red-700">Pipeline unavailable.</p>
                : <BarsChart title="Applications by status" money={false} series={[['count', 'Applications', C1]]}
                  data={STATUSES.filter((s) => byStatus.get(s)).map((s) => ({ name: label(s), count: byStatus.get(s) ?? 0 }))} />}
            </Section>
            <Section title="Budget by scheme" description="Disbursed, committed and remaining allocation">
              {util.isError ? <p className="text-sm text-red-700">Budget data unavailable.</p>
                : <BarsChart title="Budget by scheme" stacked series={[['disbursed', 'Disbursed', C1], ['committed', 'Committed', C2], ['remaining', 'Remaining', TRACK]]}
                  data={budgets.map((b) => ({ name: b.name, disbursed: b.disbursed, committed: b.committed, remaining: Math.max(0, b.remaining) }))} />}
            </Section>
          </div>

          <Section title="Scheme budget ranking" description="Ranked by budget used (committed + disbursed)" bodyClassName="overflow-x-auto p-0" action={<LinkTo to="/admin/schemes">All schemes</LinkTo>}>
            {!budgets.length ? <Muted>{util.isLoading ? 'Loading…' : 'No scheme budgets allocated.'}</Muted> : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>#</th><th className={TH}>Scheme</th><th className={`${TH} text-right`}>Applications</th><th className={`${TH} text-right`}>Allocated</th><th className={`${TH} text-right`}>Disbursed</th><th className={TH}>Budget used</th></tr></thead>
                <tbody className="divide-y divide-gov-border">{budgets.map((b, i) => (
                  <tr key={b.key} className="hover:bg-slate-50">
                    <td className={`${TD} tabular-nums text-text-secondary`}>{i + 1}</td>
                    <td className={TD}><Link className="font-medium text-gov-blue hover:underline" to={`/admin/schemes/${b.key}`}>{b.name}</Link></td>
                    <td className={`${TD} text-right tabular-nums`}>{perScheme.get(b.name) ?? 0}</td>
                    <td className={`${TD} text-right tabular-nums`}>{inr(b.allocated)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{inr(b.disbursed)}</td>
                    <td className={`${TD} w-48`}><div className="flex items-center gap-2"><div className="flex-1"><Bar pct={b.usedPct} /></div><span className="w-10 text-right text-xs tabular-nums">{b.usedPct}%</span></div></td>
                  </tr>))}</tbody>
              </table>
            )}
          </Section>

          <div className="grid gap-6 xl:grid-cols-2">
            <Section title="Recent audit events" description="Latest eight entries" bodyClassName="p-0" action={<LinkTo to="/admin/audit">Audit log</LinkTo>}>
              {audit.isError ? <Muted>Audit log unavailable.</Muted> : !audit.data?.length ? <Muted>{audit.isLoading ? 'Loading…' : 'No audit events yet.'}</Muted> : (
                <ul className="divide-y divide-gov-border">{audit.data.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 flex-1"><span className="block font-medium">{label(e.action)}</span>
                      <span className="block truncate text-xs text-text-secondary">{e.entityType}{e.referenceNo ? ` · ${e.referenceNo}` : ''} · {label(e.actorRole ?? e.actorType)}</span></span>
                    <span className="whitespace-nowrap text-xs tabular-nums text-text-secondary">{fmtDateTime(e.occurredAt)}</span>
                  </li>))}</ul>
              )}
            </Section>
            <Section title="Compliance needing attention" description={`${openFlags.length} open flag${openFlags.length === 1 ? '' : 's'} · ${overdue} overdue milestone${overdue === 1 ? '' : 's'}`} bodyClassName="p-0" action={<LinkTo to="/admin/compliance">Compliance</LinkTo>}>
              {flags.isError ? <Muted>Compliance flags unavailable.</Muted> : !openFlags.length ? <Muted>{flags.isLoading ? 'Loading…' : 'No open compliance flags.'}</Muted> : (
                <ul className="divide-y divide-gov-border">{openFlags.slice(0, 6).map((f) => (
                  <li key={f.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 flex-1"><span className="block font-medium">{f.referenceNo} · {f.beneficiaryName}</span>
                      <span className="block truncate text-xs text-text-secondary">{f.milestoneName ?? f.reason ?? '—'} · opened {fmtDateTime(f.openedAt)}</span></span>
                    <Pill tone={f.flagType === 'OVERDUE' ? 'red' : statusTone(f.flagType)}>{label(f.flagType)}</Pill>
                  </li>))}</ul>
              )}
            </Section>
          </div>
        </div>
      </QueryState>
    </>
  );
}
