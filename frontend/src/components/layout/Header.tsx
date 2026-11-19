import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { LogOut, ChevronDown, Loader2, Menu, X, Bell, LayoutDashboard, FileText, Users, ClipboardList, Map, FileSearch, Settings } from 'lucide-react';
import { Breadcrumbs } from './Breadcrumbs';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_LABELS } from '../../types/auth';

export function Header() {
  const { user, isInitializing, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  // While the session is initializing, show a minimal skeleton
  if (isInitializing || !user) {
    return (
      <header className="h-16 bg-card-bg border-b border-gov-border flex items-center px-6 flex-shrink-0">
        <Breadcrumbs />
        <div className="ml-auto flex items-center gap-2">
          <Loader2 size={16} className="animate-spin text-text-secondary" />
        </div>
      </header>
    );
  }

  const initials = user.fullName
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const mobileItems = [
    ['Overview','/dashboard',LayoutDashboard], ['Schemes','/schemes',FileText], ['Applications','/applications',ClipboardList],
    ['Beneficiaries','/admin/beneficiaries',Users], ['Users & Roles','/admin/users',Users], ['Regions','/admin/regions',Map],
    ['Audit Logs','/admin/audit',FileSearch], ['Settings','/admin/settings',Settings],
  ] as const;

  return (
    <header className="h-16 bg-card-bg border-b border-gov-border flex items-center px-3 sm:px-6 flex-shrink-0">
      <button className="mr-2 rounded-md p-2 text-text-secondary md:hidden" onClick={()=>setMobileOpen(true)} aria-label="Open navigation"><Menu size={20}/></button>
      <div className="hidden sm:block"><Breadcrumbs /></div>
      <div className="ml-auto flex items-center gap-1">
        <button className="rounded-md p-2 text-text-secondary hover:bg-slate-100" aria-label="Notifications"><Bell size={18}/></button>
      <div className="relative">
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-gov-blue/5 transition-colors"
          aria-label="User menu"
        >
          <div className="w-8 h-8 rounded-full bg-gov-blue flex items-center justify-center flex-shrink-0">
            <span className="text-white text-xs font-semibold">{initials}</span>
          </div>
          <div className="text-left hidden sm:block">
            <p className="text-sm font-medium text-text-primary leading-tight">{user.fullName}</p>
            <p className="text-xs text-text-secondary leading-tight">{ROLE_LABELS[user.role]}</p>
          </div>
          <ChevronDown size={16} className="text-text-secondary" />
        </button>

        {menuOpen && (
          <>
            {/* Click-away overlay */}
            <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 top-full mt-1 w-48 bg-card-bg border border-gov-border rounded-md shadow-lg z-50">
              <div className="px-3 py-2 border-b border-gov-border">
                <p className="text-sm font-medium text-text-primary truncate">{user.fullName}</p>
                <p className="text-xs text-text-secondary truncate">{user.email}</p>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-gov-blue/5 transition-colors"
              >
                <LogOut size={16} />
                Sign Out
              </button>
            </div>
          </>
        )}
      </div>
      </div>
      {mobileOpen && <div className="fixed inset-0 z-[60] md:hidden"><button className="absolute inset-0 bg-slate-950/40" onClick={()=>setMobileOpen(false)} aria-label="Close navigation"/><aside className="absolute left-0 top-0 h-full w-72 bg-primary-navy p-3 shadow-xl"><div className="mb-4 flex items-center justify-between border-b border-white/10 px-2 pb-3 text-white"><span className="font-semibold">GSDTS</span><button onClick={()=>setMobileOpen(false)} aria-label="Close navigation"><X size={20}/></button></div><nav className="space-y-1">{mobileItems.filter(([,href])=>user.role==='ADMIN'||!href.startsWith('/admin')).map(([label,href,Icon])=>{const I=Icon as typeof LayoutDashboard;return <Link key={href} to={href} onClick={()=>setMobileOpen(false)} className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-white/80 hover:bg-white/10"><I size={18}/>{label}</Link>})}</nav></aside></div>}
    </header>
  );
}
