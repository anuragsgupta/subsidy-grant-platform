import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Banknote, CheckCircle2, ClipboardList, ShieldCheck, UserRound } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { REQUIRED_DOCS, appliedBySchemeId, daysUntil, docLabel, fundsSummary, inr, inrCompact, label, useMyApplications, useMyDocuments, useMyEligibility, useMyMilestones, useMyProfile, useMySchedules } from '../api';
import type { Beneficiary } from '../api';
import { fmtDate } from '../../field-portal/api';
import { FundsChart, ScoreChart } from '../charts';
import { Bar, Heading, NeedProfile, Pill, STAGES, Section, Stat, Stepper, TD, TH, stageIndex, stageName, statusTone } from '../ui';

const FIELDS: [keyof Beneficiary, string][] = [['fullName', 'name'], ['identityReference', 'Aadhaar'], ['phone', 'phone'], ['email', 'email'], ['address', 'address'],
  ['regionCode', 'region'], ['dateOfBirth', 'date of birth'], ['gender', 'gender'], ['socialCategory', 'social category'], ['annualIncome', 'annual income'],
  ['landHoldingAcres', 'land holding'], ['houseAreaSqft', 'house area']];
const missingFields = (b: Beneficiary) => FIELDS.filter(([f]) => b[f] === null || b[f] === '' || b[f] === undefined).map(([, l]) => l);
const NEGATIVE = ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'];

type Step = { text: string; meta: string; to: string; urgent?: boolean };

export default function DashboardPage() {
  const profile = useMyProfile();
  const elig = useMyEligibility();
  const apps = useMyApplications();
  const docs = useMyDocuments(profile.data?.id);
  const milestones = useMyMilestones();
  const funds = useMySchedules(apps.data);
  const sum = fundsSummary(funds.tranches);

  const all = apps.data ?? [];
  const missing = profile.data ? missingFields(profile.data) : [];
  const pct = Math.round(((FIELDS.length - missing.length) / FIELDS.length) * 100);
  const applied = appliedBySchemeId(all);
  const eligible = (elig.data ?? []).filter((s) => s.eligible);
  const inReview = all.filter((a) => (stageIndex(a.status) ?? 9) < 4);
  const approvedTotal = all.reduce((s, a) => s + (a.approvedAmount ?? 0), 0);
  const requestedTotal = all.filter((a) => a.approvedAmount != null).reduce((s, a) => s + a.requestedAmount, 0);
  const haveDocs = new Set((docs.data ?? []).map((d) => d.documentType));
  const missingDocs = REQUIRED_DOCS.filter((t) => !haveDocs.has(t));
  const recent = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const pipeline = STAGES.map((_, i) => all.filter((a) => stageIndex(a.status) === i).length);
  const closedOut = all.filter((a) => NEGATIVE.includes(a.status)).length;

  // Most urgent first: compliance evidence, then profile gaps, documents, unapplied eligible schemes.
  const steps: Step[] = [
    ...(milestones.data ?? []).filter((m) => m.status !== 'SUBMITTED' && m.status !== 'VERIFIED').map((m) => {
      const d = daysUntil(m.dueAt) ?? 0;
      const when = m.status === 'OVERDUE' ? 'Overdue' : m.status === 'REJECTED' ? 'Rejected — resubmit' : d < 0 ? 'Past due' : d === 0 ? 'Due today' : `Due in ${d} day${d === 1 ? '' : 's'}`;
      return { text: `Upload evidence: ${m.name}`, meta: `${m.referenceNo} · ${when}`, to: '/beneficiary/disbursements', urgent: m.status !== 'PENDING' || d <= 7 };
    }),
    ...(missing.length ? [{ text: 'Complete your profile', meta: `Missing: ${missing.join(', ')}`, to: '/beneficiary/profile' }] : []),
    ...(docs.isSuccess && missingDocs.length ? [{ text: 'Upload required documents', meta: missingDocs.map(docLabel).join(', '), to: '/beneficiary/documents' }] : []),
    ...eligible.filter((s) => !applied.has(s.schemeId)).map((s) => ({ text: `Apply to ${s.schemeName}`, meta: `You are eligible · score ${s.score}/100`, to: `/beneficiary/applications/new?schemeId=${s.schemeId}` })),
  ];

  return (
    <>
      <Heading title={profile.data ? `Welcome back, ${profile.data.fullName.split(' ')[0]}` : 'Dashboard'} hint="Your grants at a glance — what needs attention, where applications stand, and how funds are flowing."
        action={<Button asChild><Link to="/beneficiary/applications/new">New application</Link></Button>} />
      <QueryState isLoading={profile.isLoading} isError={profile.isError} error={profile.error} isEmpty={false} onRetry={() => void profile.refetch()}>
        {profile.data === null ? <NeedProfile /> : (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={UserRound} label="Profile completeness" value={`${pct}%`} hint={<><Bar pct={pct} /><p className="mt-1.5">{missing.length ? `${missing.length} field${missing.length === 1 ? '' : 's'} missing` : 'All fields complete'}</p></>} />
              <Stat icon={ShieldCheck} label="Eligible schemes" value={elig.isSuccess ? <>{eligible.length}<span className="text-base font-normal text-text-secondary"> / {elig.data.length}</span></> : '—'} hint="Open schemes you currently qualify for" />
              <Stat icon={ClipboardList} label="Applications in review" value={inReview.length} hint={`${all.length} total · ${all.filter((a) => a.status === 'APPROVED' || a.status === 'CLOSED').length} approved · ${closedOut} rejected`} />
              <Stat icon={Banknote} label="Approved funding" value={inrCompact(approvedTotal)}
                hint={funds.tranches.length ? <><Bar pct={sum.total ? (sum.paid / sum.total) * 100 : 0} /><p className="mt-1.5">{inr(sum.paid)} paid of {inr(sum.total)} scheduled</p></>
                  : requestedTotal ? `${Math.round((approvedTotal / requestedTotal) * 100)}% of requested amount` : 'No approved grants yet'} />
            </div>

            <Section title="Application pipeline" description="Where each of your applications sits in the review workflow">
              <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gov-border bg-gov-border sm:grid-cols-3 lg:grid-cols-6">
                {STAGES.map((s, i) => (
                  <li key={s} className="bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{i + 1}. {s}</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">{pipeline[i]}</p>
                  </li>
                ))}
                <li className="bg-slate-50 p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">Rejected / closed</p><p className="mt-1 text-2xl font-semibold tabular-nums text-text-secondary">{closedOut}</p></li>
              </ol>
            </Section>

            <div className="grid gap-6 xl:grid-cols-5">
              <Section className="xl:col-span-3" title="Action queue" description={steps.length ? `${steps.length} item${steps.length === 1 ? '' : 's'} need your attention, most urgent first` : 'Nothing pending'} bodyClassName="p-0">
                {steps.length ? (
                  <ul className="divide-y divide-gov-border">
                    {steps.map((s) => (
                      <li key={s.text + s.meta}>
                        <Link to={s.to} className="group flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${s.urgent ? 'bg-red-50 text-status-red' : 'bg-gov-blue/10 text-gov-blue'}`}>
                            {s.urgent ? <AlertCircle size={16} aria-label="Urgent" /> : <ArrowRight size={16} aria-hidden="true" />}
                          </span>
                          <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-text-primary">{s.text}</span><span className="block truncate text-xs text-text-secondary">{s.meta}</span></span>
                          {s.urgent && <Pill tone="red">Urgent</Pill>}
                          <ArrowRight size={16} className="text-slate-300 group-hover:text-gov-blue" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="flex items-center gap-2 px-5 py-8 text-sm text-text-secondary"><CheckCircle2 size={18} className="text-status-green" aria-hidden="true" />You&apos;re all caught up.</p>}
              </Section>

              <Section className="xl:col-span-2" title="Eligibility scores" description="Live score per open scheme from your profile"
                action={<Link className="text-xs font-medium text-gov-blue hover:underline" to="/beneficiary/eligibility">Breakdown</Link>}>
                {elig.isError ? <p className="text-sm text-red-700">Eligibility unavailable.</p> : elig.data?.length ? <ScoreChart rows={elig.data} />
                  : <p className="text-sm text-text-secondary">{elig.isLoading ? 'Loading…' : 'No open schemes.'}</p>}
              </Section>
            </div>

            <Section title="Funding flow" description="Grant tranches by month — paid vs upcoming, across approved applications"
              action={<Link className="text-xs font-medium text-gov-blue hover:underline" to="/beneficiary/disbursements">Disbursements</Link>}>
              {funds.isLoading ? <p className="text-sm text-text-secondary">Loading…</p> : funds.approved.length ? <FundsChart tranches={funds.tranches} />
                : <p className="py-8 text-center text-sm text-text-secondary">Funding appears here once an application is approved.</p>}
            </Section>

            <Section title="Recent applications" description="Latest five" bodyClassName="overflow-x-auto p-0"
              action={<Link className="text-xs font-medium text-gov-blue hover:underline" to="/beneficiary/applications">View all</Link>}>
              {apps.isError ? <p className="p-5 text-sm text-red-700">Applications unavailable.</p> : !recent.length ? <p className="p-5 text-sm text-text-secondary">{apps.isLoading ? 'Loading…' : 'No applications yet.'}</p> : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50"><tr><th className={TH}>Reference</th><th className={TH}>Scheme</th><th className={`${TH} text-right`}>Requested</th><th className={TH}>Submitted</th><th className={TH}>Progress</th><th className={TH}>Status</th></tr></thead>
                  <tbody className="divide-y divide-gov-border">
                    {recent.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className={TD}><Link to={`/beneficiary/applications/${a.id}`} className="font-medium text-gov-blue hover:underline">{a.referenceNo}</Link></td>
                        <td className={TD}>{a.schemeName}</td>
                        <td className={`${TD} text-right tabular-nums`}>{inr(a.requestedAmount)}</td>
                        <td className={`${TD} text-text-secondary`}>{fmtDate(a.submittedAt)}</td>
                        <td className={TD}>{stageName(a.status) ? <div className="flex items-center gap-2"><Stepper status={a.status} compact /><span className="text-xs text-text-secondary">{stageName(a.status)}</span></div> : '—'}</td>
                        <td className={TD}><Pill tone={statusTone(a.status)}>{label(a.status)}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          </div>
        )}
      </QueryState>
    </>
  );
}
