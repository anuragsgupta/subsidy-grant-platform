import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, UserRoundPlus } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';
import { cn } from '../../lib/utils';
import { ApiError } from '../../services/api-client';

export const errMsg = (e: unknown, fallback = 'Something went wrong.') => (e instanceof ApiError ? e.message : fallback);

export function Heading({ title, hint, action, eyebrow }: { title: string; hint?: string; action?: ReactNode; eyebrow?: string }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-gov-border pb-5">
      <div>
        {eyebrow && <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gov-blue">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text-primary">{title}</h1>
        {hint && <p className="mt-1 max-w-3xl text-sm text-text-secondary">{hint}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </header>
  );
}

export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <Card className={cn('border-gov-border bg-card-bg p-5 shadow-sm', className)}>{children}</Card>
);

/** Titled card: header row (title, description, right-aligned action) over content. */
export function Section({ title, description, action, children, className, bodyClassName }: {
  title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <Card className={cn('border-gov-border bg-card-bg shadow-sm', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b border-gov-border px-5 py-4">
        <div className="space-y-1"><CardTitle className="text-sm font-semibold text-text-primary">{title}</CardTitle>
          {description && <CardDescription className="text-xs text-text-secondary">{description}</CardDescription>}</div>
        {action}
      </CardHeader>
      <CardContent className={cn('p-5', bodyClassName)}>{children}</CardContent>
    </Card>
  );
}

export function NeedProfile() {
  return (
    <Panel className="flex flex-col items-center py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gov-blue/10 text-gov-blue"><UserRoundPlus size={22} aria-hidden="true" /></span>
      <p className="mt-4 font-semibold">Complete your profile first</p>
      <p className="mt-1 max-w-sm text-sm text-text-secondary">We need your details to check eligibility and accept applications.</p>
      <Button asChild className="mt-5"><Link to="/beneficiary/profile">Create profile</Link></Button>
    </Panel>
  );
}

type Tone = 'green' | 'red' | 'amber' | 'slate' | 'blue';
const TONE: Record<Tone, [string, string]> = {
  green: ['border-emerald-200 bg-emerald-50 text-emerald-800', 'bg-status-green'],
  red: ['border-red-200 bg-red-50 text-red-800', 'bg-status-red'],
  amber: ['border-amber-200 bg-amber-50 text-amber-800', 'bg-status-amber'],
  blue: ['border-blue-200 bg-blue-50 text-blue-800', 'bg-gov-blue'],
  slate: ['border-slate-200 bg-slate-50 text-slate-700', 'bg-status-grey'],
};
/** Status badge: dot + text, so state never relies on colour alone. */
export const Pill = ({ children, tone = 'slate' }: { children: ReactNode; tone?: Tone }) => (
  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${TONE[tone][0]}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${TONE[tone][1]}`} aria-hidden="true" />{children}
  </span>
);

export const statusTone = (s: string): Tone =>
  ['APPROVED', 'CLOSED', 'PAID'].includes(s) ? 'green' : ['REJECTED', 'AUTO_REJECTED', 'TERMINATED', 'CANCELLED'].includes(s) ? 'red'
    : ['BUDGET_HOLD', 'DRAFT'].includes(s) ? 'amber' : ['RELEASED', 'SUBMITTED', 'FIELD_PENDING', 'DISTRICT_REVIEW', 'SECOND_REVIEW', 'FINANCE_REVIEW'].includes(s) ? 'blue' : 'slate';

/** KPI tile: label · value · supporting meta. */
export function Stat({ label, value, hint, icon: Icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ComponentType<{ size?: number; className?: string }> }) {
  return (
    <Card className="border-gov-border bg-card-bg p-5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-text-secondary">{label}</p>
        {Icon && <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gov-blue/10 text-gov-blue"><Icon size={16} aria-hidden="true" /></span>}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-text-primary">{value}</p>
      {hint && <div className="mt-2 text-xs text-text-secondary">{hint}</div>}
    </Card>
  );
}

/** Meter: fill on a lighter step of the same hue. */
export const Bar = ({ pct, tone = 'bg-gov-blue', track = 'bg-gov-blue/15' }: { pct: number; tone?: string; track?: string }) => (
  <div className={`h-1.5 overflow-hidden rounded-full ${track}`} aria-hidden="true"><div className={`h-1.5 rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
);

/** Segmented filter (toggle buttons); `counts` shows a number per option. */
export function Segmented<T extends string>({ value, onChange, options, counts, label }: { value: T; onChange: (v: T) => void; options: readonly T[]; counts?: Partial<Record<T, number>>; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-gov-border bg-slate-50 p-0.5">
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)}
          className={cn('rounded-md px-3 py-1.5 text-xs font-medium transition-colors', value === o ? 'bg-white text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary')}>
          {o}{counts?.[o] !== undefined && <span className="ml-1.5 tabular-nums text-text-secondary">{counts[o]}</span>}
        </button>
      ))}
    </div>
  );
}

/** Shared table cell styles so every grid reads the same. */
export const TH = 'whitespace-nowrap px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-text-secondary';
export const TD = 'px-4 py-3 align-middle';

// Workflow stages a beneficiary cares about; review sub-states fold into their stage.
export const STAGES = ['Submitted', 'Field check', 'District review', 'Finance', 'Approved'];
const STAGE_OF: Record<string, number> = { SUBMITTED: 0, FIELD_PENDING: 1, DISTRICT_REVIEW: 2, SECOND_REVIEW: 2, FINANCE_REVIEW: 3, BUDGET_HOLD: 3, APPROVED: 4, CLOSED: 4 };
export const stageIndex = (status: string): number | undefined => STAGE_OF[status];
export const stageName = (status: string) => (status in STAGE_OF ? STAGES[STAGE_OF[status]] : null);

export function Stepper({ status, compact = false }: { status: string; compact?: boolean }) {
  const at = STAGE_OF[status];
  if (at === undefined) return null;
  const done = (i: number) => i < at || (i === at && (status === 'APPROVED' || status === 'CLOSED'));
  if (compact) {
    return (
      <ol className="flex gap-1" aria-label={`Stage ${at + 1} of ${STAGES.length}: ${STAGES[at]}`}>
        {STAGES.map((s, i) => <li key={s} className={`h-1.5 w-5 rounded-full ${i <= at ? 'bg-gov-blue' : 'bg-gov-blue/15'}`} />)}
      </ol>
    );
  }
  return (
    <ol className="grid grid-cols-5" aria-label={`Stage ${at + 1} of ${STAGES.length}: ${STAGES[at]}`}>
      {STAGES.map((s, i) => (
        <li key={s} className="relative flex flex-col items-center text-center">
          {i > 0 && <span className={`absolute right-1/2 top-3.5 h-0.5 w-full ${i <= at ? 'bg-gov-blue' : 'bg-slate-200'}`} aria-hidden="true" />}
          <span className={cn('relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold',
            done(i) ? 'border-gov-blue bg-gov-blue text-white' : i === at ? 'border-gov-blue bg-white text-gov-blue ring-4 ring-gov-blue/15' : 'border-slate-200 bg-white text-slate-400')}>
            {done(i) ? <Check size={14} aria-hidden="true" /> : i + 1}
          </span>
          <span className={`mt-2 text-xs ${i <= at ? 'font-semibold text-text-primary' : 'text-text-secondary'}`}>{s}</span>
          {i === at && !done(i) && <span className="text-[11px] text-gov-blue">In progress</span>}
        </li>
      ))}
    </ol>
  );
}
