import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShieldCheck, UserCheck, UserCog, UserX } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { ROLE_LABELS } from '../../../types/auth';
import type { UserRole } from '../../../types/auth';
import { useUsers } from '../api';
import { Heading, Pill, Section, Segmented, Stat, TD, TH } from '../../beneficiary-portal/ui';

const ROLES = ['All', ...Object.values(ROLE_LABELS)] as const;
type RoleFilter = (typeof ROLES)[number];
const roleLabel = (r: string) => ROLE_LABELS[r as UserRole] ?? r;

export default function UsersPage() {
  const q = useUsers();
  const [role, setRole] = useState<RoleFilter>('All');
  const [term, setTerm] = useState('');
  const all = q.data?.content ?? [];
  const counts = Object.fromEntries(ROLES.map((r) => [r, r === 'All' ? all.length : all.filter((u) => roleLabel(u.role) === r).length])) as Record<RoleFilter, number>;
  const needle = term.trim().toLowerCase();
  const rows = all.filter((u) => (role === 'All' || roleLabel(u.role) === role) && (!needle || `${u.fullName} ${u.username} ${u.email}`.toLowerCase().includes(needle)));
  const active = all.filter((u) => u.active).length;
  const staff = all.filter((u) => u.role !== 'BENEFICIARY').length;
  return (
    <>
      <Heading eyebrow="People" title="Users & roles" hint="Every account with its role and status. Open a user to change role, regions or status."
        action={<Button asChild><Link to="/admin/users/new">New user</Link></Button>} />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={!all.length} onRetry={() => void q.refetch()} emptyMessage="No users yet.">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat icon={UserCog} label="Users" value={q.data?.totalElements ?? all.length} hint={all.length < (q.data?.totalElements ?? 0) ? `First ${all.length} loaded` : 'All accounts'} />
            <Stat icon={UserCheck} label="Active" value={active} hint={`${all.length ? Math.round((active / all.length) * 100) : 0}% of accounts`} />
            <Stat icon={UserX} label="Inactive" value={all.length - active} hint="Cannot sign in" />
            <Stat icon={ShieldCheck} label="Staff accounts" value={staff} hint={`${counts[ROLE_LABELS.ADMIN]} admin · ${all.length - staff} beneficiaries`} />
          </div>
          <Section title="Accounts" description={`${rows.length} of ${all.length} shown`} bodyClassName="overflow-x-auto p-0"
            action={<div className="flex flex-wrap items-center gap-2">
              <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
                <Input aria-label="Search users" placeholder="Search name, username, email" className="h-8 w-56 pl-8 text-xs" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
              <Segmented label="Filter by role" value={role} onChange={setRole} options={ROLES} counts={counts} />
            </div>}>
            {rows.length ? (
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr><th className={TH}>Name</th><th className={TH}>Username</th><th className={TH}>Email</th><th className={TH}>Role</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Actions</span></th></tr></thead>
                <tbody className="divide-y divide-gov-border">{rows.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className={`${TD} font-medium`}>{u.fullName}</td>
                    <td className={`${TD} font-mono text-xs`}>{u.username}</td>
                    <td className={`${TD} text-text-secondary`}>{u.email}</td>
                    <td className={TD}>{roleLabel(u.role)}</td>
                    <td className={TD}><Pill tone={u.active ? 'green' : 'slate'}>{u.active ? 'Active' : 'Inactive'}</Pill></td>
                    <td className={`${TD} text-right`}><Button asChild size="sm" variant="outline"><Link to={`/admin/users/${u.id}`}>Manage</Link></Button></td>
                  </tr>))}</tbody>
              </table>
            ) : <p className="p-8 text-center text-sm text-text-secondary">No users match this filter.</p>}
          </Section>
        </div>
      </QueryState>
    </>
  );
}
