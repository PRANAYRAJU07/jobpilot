'use client';

import { FloatingGlassNavigation } from '@/components/signature/FloatingGlassNavigation';
import { CommandPalette } from '@/components/CommandPalette';
import { PageTransition } from '@/components/signature/PageTransition';
import { useTheme } from '@/app/providers';
import { authApi } from '@/lib/api/auth';
import { notificationsApi } from '@/lib/api/sources';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Search, Wifi, WifiOff, Sun, Moon, Menu, Command } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';

function computeInitials(name?: string | null, email?: string | null): string {
  const cleanName = (name || '').trim();
  if (cleanName) {
    const parts = cleanName.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return cleanName.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return 'JP';
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { theme, toggleTheme } = useTheme();
  const [wsStatus, setWsStatus] = useState<'connected' | 'disconnected' | 'connecting'>('connecting');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined' && !localStorage.getItem('token')) {
      router.replace('/login');
    }
  }, [router]);

  const { data: me } = useQuery({
    queryKey: ['auth-me'],
    queryFn: authApi.getMe,
    retry: false,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.getNotifications,
    refetchInterval: 30000,
  });

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const initials = useMemo(() => computeInitials(me?.full_name, me?.email), [me]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8001/ws';
    let ws: WebSocket;
    let retryTimeout: ReturnType<typeof setTimeout>;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setWsStatus('connecting');
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setWsStatus('connected');
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed?.event === 'NOTIFICATION_CREATED') {
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
          } else if (parsed?.event === 'APPLICATION_EVENT') {
            queryClient.invalidateQueries({ queryKey: ['applications'] });
          }
        } catch {
          // ignore non-JSON
        }
      };
      ws.onclose = () => {
        if (disposed) return;
        setWsStatus('disconnected');
        retryTimeout = setTimeout(connect, 5000);
      };
      ws.onerror = () => setWsStatus('disconnected');
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimeout);
      ws?.close();
    };
  }, [queryClient]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-hidden relative">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(118,87,255,0.12),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(76,141,255,0.08),transparent_45%)]" />

      <FloatingGlassNavigation
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        unreadCount={unreadCount}
      />

      <div
        className={clsx(
          'relative z-10 flex flex-col min-h-screen transition-all duration-200 min-w-0',
          collapsed ? 'lg:pl-[96px]' : 'lg:pl-[264px]'
        )}
      >
        {/* Floating glass header */}
        <div className="sticky top-3 z-20 px-4 sm:px-6 lg:px-8 pt-3">
          <header className="glass-float rounded-2xl h-14 px-3.5 sm:px-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-xl">
              <button
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)] pointer-events-none" />
                <input
                  type="text"
                  value={headerSearch}
                  onChange={(e) => setHeaderSearch(e.target.value)}
                  placeholder="Search roles, companies, skills..."
                  aria-label="Global search"
                  className="w-full h-9 pl-9 pr-3 sm:pr-20 text-sm bg-[var(--bg-surface)]/80 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-xl focus:outline-none focus:border-[#7657FF] focus:ring-2 focus:ring-[var(--ring-focus)] transition-colors"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && headerSearch.trim()) {
                      router.push(`/jobs?q=${encodeURIComponent(headerSearch.trim())}`);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1 absolute right-2 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[11px] font-mono rounded-lg bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[#C5F36A] border border-[var(--border-subtle)] cursor-pointer"
                  title="Open command palette (Ctrl+K)"
                >
                  <Command className="h-3 w-3" />K
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/activity"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--bg-surface)]/80 border border-[var(--border-subtle)] hover:border-[#7657FF]/50 transition-colors"
              >
                {wsStatus === 'connected' ? (
                  <>
                    <Wifi className="h-3 w-3 text-[#C5F36A]" />
                    <span className="text-[#C5F36A]">Live</span>
                  </>
                ) : wsStatus === 'connecting' ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                    <span className="text-amber-400">Syncing</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-red-400" />
                    <span className="text-red-400">Offline</span>
                  </>
                )}
              </Link>

              {/* Neumorphic theme toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                className="neu-inset p-2 rounded-xl text-[var(--text-secondary)] hover:text-[#C5F36A] border border-[var(--border-subtle)] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#C5F36A] text-[#10111B] text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>

              <Link
                href="/profile"
                title={me ? `${me.full_name} (${me.email})` : 'Profile'}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full hover:bg-[var(--bg-hover)] transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#7657FF] to-[#4C8DFF] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {me ? initials : '··'}
                </div>
                <span className="hidden md:inline text-xs font-semibold text-[var(--text-primary)] max-w-[120px] truncate">
                  {me?.full_name || 'Account'}
                </span>
              </Link>
            </div>
          </header>
        </div>

        {/* Page body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 max-w-full">
          <PageTransition key={pathname}>{children}</PageTransition>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
