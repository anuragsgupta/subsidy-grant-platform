import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { ApiError } from '../../services/api-client';

export const errMsg = (e: unknown, fallback = 'Something went wrong.') => (e instanceof ApiError ? e.message : fallback);

export function Heading({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-semibold text-text-primary">{title}</h1>{hint && <p className="mt-1 text-sm text-text-secondary">{hint}</p>}</div>
      {action}
    </header>
  );
}

export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`rounded-xl border bg-white p-5 shadow-sm ${className}`}>{children}</section>
);

export function NeedProfile() {
  return (
    <Panel className="text-center">
      <p className="font-medium">Complete your profile first</p>
      <p className="mt-1 text-sm text-text-secondary">We need your details to check eligibility and accept applications.</p>
      <Button asChild className="mt-4"><Link to="/beneficiary/profile">Create profile</Link></Button>
    </Panel>
  );
}

export const Pill = ({ children, tone = 'slate' }: { children: ReactNode; tone?: 'green' | 'red' | 'amber' | 'slate' }) => {
  const c = { green: 'bg-emerald-100 text-emerald-800', red: 'bg-red-100 text-red-800', amber: 'bg-amber-100 text-amber-800', slate: 'bg-slate-100 text-slate-700' }[tone];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c}`}>{children}</span>;
};

export const statusTone = (s: string) =>
  (['APPROVED', 'CLOSED', 'PAID'].includes(s) ? 'green' : ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'].includes(s) ? 'red' : ['BUDGET_HOLD', 'DRAFT'].includes(s) ? 'amber' : 'slate') as 'green' | 'red' | 'amber' | 'slate';
