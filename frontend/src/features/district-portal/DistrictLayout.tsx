import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, ClipboardCheck, FileCheck2, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PageContainer } from '../../components/layout/PageContainer';
import { cn } from '../../lib/utils';
import { useMilestones, useUnreadCount } from './api';

export const DISTRICT_NAV = [
  { label: 'Dashboard', to: '/district/dashboard', icon: LayoutDashboard },
  { label: 'Applications (Review queue)', to: '/district/applications', icon: ClipboardCheck },
  { label: 'Compliance review', to: '/district/compliance', icon: FileCheck2 },
  { label: 'Notifications', to: '/district/notifications', icon: Bell },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-gov-blue text-white' : 'text-white/70 hover:bg-white/10 hover:text-white');

export function DistrictLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const unread = useUnreadCount().data ?? 0;
  const awaiting = useMilestones(['SUBMITTED']).data?.length ?? 0;
  return (
    <div className="flex h-screen overflow-hidden bg-page-bg">
      <aside className="hidden w-60 flex-shrink-0 flex-col bg-primary-navy md:flex" aria-label="District officer navigation">
        <Link to="/district/dashboard" className="flex items-center gap-2 border-b border-white/10 px-4 py-5 font-bold text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-gov-blue text-xs">G</span>GSDTS District
        </Link>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-2">
          {DISTRICT_NAV.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} className={linkClass}>
              <Icon size={18} />{label}
              {label === 'Notifications' && unread > 0 && <span className="ml-auto rounded-full bg-red-500 px-2 text-xs text-white" aria-label={`${unread} unread`}>{unread}</span>}
              {to === '/district/compliance' && awaiting > 0 && <span className="ml-auto rounded-full bg-amber-500 px-2 text-xs text-white" aria-label={`${awaiting} awaiting review`}>{awaiting}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 flex-shrink-0 items-center gap-3 border-b border-gov-border bg-card-bg px-4 sm:px-6">
          <nav className="flex gap-1 overflow-x-auto md:hidden" aria-label="District officer navigation (mobile)">
            {DISTRICT_NAV.map(({ label, to }) => (
              <NavLink key={to} to={to} className={({ isActive }) => cn('whitespace-nowrap rounded px-2 py-1 text-xs', isActive ? 'bg-gov-blue text-white' : 'text-text-secondary')}>{label}</NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-text-primary sm:inline">{user?.fullName}</span>
            <button className="flex items-center gap-1 rounded-md px-2 py-1.5 text-text-secondary hover:bg-slate-100"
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
