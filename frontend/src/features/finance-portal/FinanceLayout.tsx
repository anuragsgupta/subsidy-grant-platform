import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Bell, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PageContainer } from '../../components/layout/PageContainer';
import { cn } from '../../lib/utils';
import { useQuery } from '@tanstack/react-query';
import { financeApi, useUnreadCount } from './api';

export const FINANCE_NAV = [
  { group: 'Overview', label: 'Dashboard', to: '/finance/dashboard', icon: LayoutDashboard },
  { group: 'Review', label: 'Approvals', to: '/finance/approvals', icon: ClipboardCheck },
  { group: 'Funds', label: 'Disbursements', to: '/finance/disbursements', icon: Wallet },
  { group: 'Insight', label: 'Regional analytics', to: '/finance/analytics', icon: BarChart3 },
  { group: 'Inbox', label: 'Notifications', to: '/finance/notifications', icon: Bell },
];
const GROUPS = [...new Set(FINANCE_NAV.map((n) => n.group))];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn('group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0_0_#38BDF8]' : 'text-white/65 hover:bg-white/5 hover:text-white');

const initials = (name?: string) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

export function FinanceLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const unread = useUnreadCount().data ?? 0;
  const awaiting = useQuery({ queryKey: ['fin', 'approvals'], queryFn: () => financeApi.approvals(), refetchInterval: 60_000 }).data?.totalElements ?? 0;
  // Application schedules hang off disbursements but have no nav entry of their own.
  const page = FINANCE_NAV.find((n) => pathname.startsWith(n.to))?.label ?? (pathname.startsWith('/finance/applications') ? 'Application schedule' : 'Dashboard');
  return (
    <div className="flex h-screen overflow-hidden bg-page-bg">
      <aside className="hidden w-64 flex-shrink-0 flex-col bg-primary-navy md:flex" aria-label="Finance navigation">
        <Link to="/finance/dashboard" className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gov-blue text-sm font-bold text-white">G</span>
          <span className="leading-tight"><span className="block font-semibold text-white">GSDTS</span><span className="text-[11px] text-white/50">Finance portal</span></span>
        </Link>
        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
          {GROUPS.map((g) => (
            <div key={g}>
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">{g}</p>
              <div className="flex flex-col gap-0.5">
                {FINANCE_NAV.filter((n) => n.group === g).map(({ label, to, icon: Icon }) => (
                  <NavLink key={to} to={to} className={linkClass}>
                    <Icon size={17} />{label}
                    {label === 'Notifications' && unread > 0 && <span className="ml-auto rounded-full bg-status-red px-2 text-xs tabular-nums text-white" aria-label={`${unread} unread`}>{unread}</span>}
                    {label === 'Approvals' && awaiting > 0 && <span className="ml-auto rounded-full bg-amber-500 px-2 text-xs tabular-nums text-white" aria-label={`${awaiting} awaiting approval`}>{awaiting}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-[11px] text-white/40">Government Subsidy & Grant Disbursement</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 flex-shrink-0 items-center gap-3 border-b border-gov-border bg-card-bg px-4 sm:px-6">
          <nav className="hidden items-center gap-1.5 text-sm md:flex" aria-label="Breadcrumb">
            <span className="text-text-secondary">Finance</span><ChevronRight size={14} className="text-slate-300" aria-hidden="true" />
            <span className="font-medium text-text-primary">{page}</span>
          </nav>
          <nav className="flex gap-1 overflow-x-auto md:hidden" aria-label="Finance navigation (mobile)">
            {FINANCE_NAV.map(({ label, to }) => (
              <NavLink key={to} to={to} className={({ isActive }) => cn('whitespace-nowrap rounded px-2 py-1 text-xs', isActive ? 'bg-gov-blue text-white' : 'text-text-secondary')}>{label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden items-center gap-2.5 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gov-blue/10 text-xs font-semibold text-gov-blue" aria-hidden="true">{initials(user?.fullName)}</span>
              <span className="leading-tight"><span className="block font-medium text-text-primary">{user?.fullName}</span><span className="text-[11px] text-text-secondary">Finance approver</span></span>
            </span>
            <span className="hidden h-6 w-px bg-gov-border sm:block" aria-hidden="true" />
            <button className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-text-secondary hover:bg-slate-100 hover:text-text-primary"
              onClick={() => { logout(); navigate('/login', { replace: true }); }}>
              <LogOut size={16} />Sign out
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto"><PageContainer><Outlet /></PageContainer></main>
      </div>
    </div>
  );
}
