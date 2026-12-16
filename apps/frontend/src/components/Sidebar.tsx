'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  Activity,
  Mail,
  User,
  Settings,
  Bell,
  Database,
  LogOut,
  Inbox,
  CalendarCheck,
  ClipboardList,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';

interface NavGroup {
  label: string;
  items: Array<{ name: string; href: string; icon: React.ElementType; exact?: boolean }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Jobs', href: '/jobs', icon: Briefcase },
      { name: 'Applications', href: '/applications', icon: FileText },
      { name: 'Activity', href: '/activity', icon: Activity },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { name: 'Resume Hub', href: '/resume', icon: Sparkles },
      { name: 'Profile', href: '/profile', icon: User },
      { name: 'Gmail', href: '/gmail', icon: Mail },
      { name: 'Emails', href: '/emails', icon: Inbox },
      { name: 'Interviews', href: '/interviews', icon: CalendarCheck },
      { name: 'Assessments', href: '/assessments', icon: ClipboardList },
      { name: 'Notifications', href: '/notifications', icon: Bell },
    ],
  },
  {
    label: 'System',
    items: [
      { name: 'Job Sources', href: '/settings/job-sources', icon: Database },
      { name: 'Settings', href: '/settings', icon: Settings, exact: true },
    ],
  },
];

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  unreadCount = 0,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  unreadCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    localStorage.removeItem('token');
    router.push('/login');
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] select-none">
      {/* Brand + collapse */}
      <div className={clsx('h-14 px-4 border-b border-[var(--border-subtle)] flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
        <Link href="/dashboard" onClick={onCloseMobile} className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0">
            J
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] block truncate">
                JobPilot AI
              </span>
              <span className="text-[10px] text-[var(--text-muted)] block leading-none">Career Autopilot</span>
            </div>
          )}
        </Link>

        <button
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>

        <button
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav aria-label="Main navigation" className="flex-1 px-2.5 py-4 overflow-y-auto space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href || (pathname.startsWith('/settings/') && pathname !== '/settings/job-sources')
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    title={collapsed ? item.name : undefined}
                    className={clsx(
                      'flex items-center rounded-lg text-sm font-medium transition-all duration-150',
                      collapsed ? 'justify-center px-2 py-2.5' : 'px-2.5 py-2 gap-2.5',
                      isActive
                        ? 'bg-indigo-600/15 text-indigo-400 border border-indigo-500/25'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                    )}
                  >
                    <item.icon className={clsx('h-4 w-4 shrink-0', isActive ? 'text-indigo-400' : 'text-[var(--text-muted)]')} />
                    {!collapsed && <span className="flex-1 truncate">{item.name}</span>}
                    {!collapsed && item.href === '/notifications' && unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-indigo-500 text-white tabular-nums">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-2.5 border-t border-[var(--border-subtle)]">
        <button
          onClick={handleLogout}
          title={collapsed ? 'Sign Out' : undefined}
          className={clsx(
            'flex items-center w-full rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer',
            collapsed ? 'justify-center px-2 py-2.5' : 'px-2.5 py-2 gap-2.5'
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={clsx(
          'hidden lg:block fixed left-0 top-0 bottom-0 z-30 transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {sidebarBody}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">{sidebarBody}</aside>
        </div>
      )}
    </>
  );
}
