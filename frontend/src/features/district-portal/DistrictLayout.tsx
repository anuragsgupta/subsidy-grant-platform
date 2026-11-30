import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, ClipboardCheck, FileCheck2, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PageContainer } from '../../components/layout/PageContainer';
import { cn } from '../../lib/utils';
import { useMilestones, useUnreadCount } from './api';

export const DISTRICT_NAV = [
  { group: 'Overview', label: 'Dashboard', to: '/district/dashboard', icon: LayoutDashboard },
  { group: 'Review', label: 'Applications', to: '/district/applications', icon: ClipboardCheck },
  { group: 'Review', label: 'Compliance review', to: '/district/compliance', icon: FileCheck2 },
  { group: 'Inbox', label: 'Notifications', to: '/district/notifications', icon: Bell },
];
const GROUPS = [...new Set(DISTRICT_NAV.map((n) => n.group))];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn('group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0_0_#38BDF8]' : 'text-white/65 hover:bg-white/5 hover:text-white');

const initials = (name?: string) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
const Badge = ({ n, text }: { n: number; text: string }) =>
  n > 0 ? <span className="ml-auto rounded-full bg-white/15 px-2 text-[11px] font-semibold tabular-nums text-white" aria-label={`${n} ${text}`}>{n}</span> : null;

export function DistrictLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const current = DISTRICT_NAV.find((n) => pathname.startsWith(n.to));
  const unread = useUnreadCount().data ?? 0;
  const awaiting = useMilestones(['SUBMITTED']).data?.length ?? 0;
  return (
    <div className="flex h-screen overflow-hidden bg-page-bg">
      <aside className="hidden w-64 flex-shrink-0 flex-col bg-primary-navy md:flex" aria-label="District officer navigation">
        <Link to="/district/dashboard" className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gov-blue text-sm font-bold text-white">G</span>
          <span className="leading-tight"><span className="block font-semibold text-white">GSDTS</span><span className="text-[11px] text-white/50">District review portal</span></span>
        </Link>
        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
          {GROUPS.map((g) => (
            <div key={g}>
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">{g}</p>
              <div className="flex flex-col gap-0.5">
                {DISTRICT_NAV.filter((n) => n.group === g).map(({ label, to, icon: Icon }) => (
                  <NavLink key={to} to={to} className={linkClass}>
                    <Icon size={17} />{label}
                    {to === '/district/notifications' && <Badge n={unread} text="unread" />}
                    {to === '/district/compliance' && <Badge n={awaiting} text="awaiting review" />}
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
            <span className="text-text-secondary">District officer</span><ChevronRight size={14} className="text-slate-300" aria-hidden="true" />
            <span className="font-medium text-text-primary">{current?.label ?? 'Dashboard'}</span>
          </nav>
          <nav className="flex gap-1 overflow-x-auto md:hidden" aria-label="District officer navigation (mobile)">
            {DISTRICT_NAV.map(({ label, to }) => (
              <NavLink key={to} to={to} className={({ isActive }) => cn('whitespace-nowrap rounded px-2 py-1 text-xs', isActive ? 'bg-gov-blue text-white' : 'text-text-secondary')}>{label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden items-center gap-2.5 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gov-blue/10 text-xs font-semibold text-gov-blue" aria-hidden="true">{initials(user?.fullName)}</span>
              <span className="leading-tight"><span className="block font-medium text-text-primary">{user?.fullName}</span><span className="text-[11px] text-text-secondary">District officer</span></span>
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
