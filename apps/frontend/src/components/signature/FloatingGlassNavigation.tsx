'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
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
  Building2,
  Users,
} from 'lucide-react';
import { clsx } from 'clsx';

interface NavGroup {
  label: string;
  items: Array<{ name: string; href: string; icon: React.ElementType; exact?: boolean }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Command',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Jobs', href: '/jobs', icon: Briefcase },
      { name: 'Companies', href: '/companies', icon: Building2 },
      { name: 'NetworkPilot', href: '/network', icon: Users },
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

export function FloatingGlassNavigation({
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

  const railContent = (
    <div className="flex flex-col h-full glass-float rounded-2xl overflow-hidden select-none">
      {/* Brand */}
      <div className={clsx('h-14 px-3.5 border-b border-[var(--border-subtle)] flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
        <Link href="/dashboard" onClick={onCloseMobile} className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#7657FF] to-[#4C8DFF] flex items-center justify-center text-[#F6F5F0] font-extrabold text-sm shadow-lg shadow-[#7657FF]/30 shrink-0">
            J
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="text-sm font-extrabold tracking-tight text-[var(--text-primary)] block truncate">
                JOBPILOT
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#C5F36A] block leading-none">
                Career OS v2
              </span>
            </div>
          )}
        </Link>

        <button
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          className="hidden lg:inline-flex p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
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

      {/* Navigation */}
      <nav aria-label="Main navigation" className="flex-1 px-2.5 py-3 overflow-y-auto space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)] mb-1.5">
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
                      'relative flex items-center rounded-xl text-xs font-medium transition-colors group',
                      collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2 gap-2.5',
                      isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="navActivePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#7657FF]/30 to-[#4C8DFF]/15 border border-[#7657FF]/50"
                      />
                    )}
                    <item.icon
                      className={clsx(
                        'relative z-10 h-4 w-4 shrink-0 transition-transform group-hover:scale-110',
                        isActive ? 'text-[#C5F36A]' : 'text-[var(--text-muted)]'
                      )}
                    />
                    {!collapsed && <span className="relative z-10 flex-1 truncate">{item.name}</span>}
                    {!collapsed && item.href === '/notifications' && unreadCount > 0 && (
                      <span className="relative z-10 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#C5F36A] text-[#10111B] tabular-nums">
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

      {/* Sign out */}
      <div className="p-2.5 border-t border-[var(--border-subtle)]">
        <button
          onClick={handleLogout}
          title={collapsed ? 'Sign Out' : undefined}
          className={clsx(
            'flex items-center w-full rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer',
            collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2 gap-2.5'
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
      {/* Desktop floating glass rail */}
      <aside
        className={clsx(
          'hidden lg:block fixed left-3 top-3 bottom-3 z-30 transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-60'
        )}
      >
        {railContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex p-2">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative w-64 max-w-[82vw] h-full z-10">{railContent}</aside>
        </div>
      )}
    </>
  );
}
