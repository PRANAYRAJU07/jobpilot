'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  LayoutDashboard,
  Briefcase,
  FileText,
  Activity,
  Mail,
  Inbox,
  CalendarCheck,
  ClipboardList,
  Bell,
  User,
  Sparkles,
  Database,
  Settings,
  Sun,
  Moon,
  Cpu,
  Shield,
  ArrowRight,
  Building2,
  Users,
} from 'lucide-react';
import { useTheme } from '@/app/providers';

interface CommandItem {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ElementType;
  action: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const commands: CommandItem[] = useMemo(
    () => [
      { id: 'dash', label: 'Go to Dashboard', group: 'Command', keywords: 'home overview stats', icon: LayoutDashboard, action: () => router.push('/dashboard') },
      { id: 'jobs', label: 'Browse Verified Jobs', group: 'Command', keywords: 'search listings openings', icon: Briefcase, action: () => router.push('/jobs') },
      { id: 'companies', label: 'Explore 490+ Companies', group: 'Command', keywords: 'companies careers ats registry', icon: Building2, action: () => router.push('/companies') },
      { id: 'network', label: 'Open NetworkPilot Referrals', group: 'Command', keywords: 'referral employees networking linkedin outreach', icon: Users, action: () => router.push('/network') },
      { id: 'jobs-india', label: 'Filter India & Hyderabad Jobs', group: 'Quick Filter', keywords: 'india hyderabad', icon: Briefcase, action: () => router.push('/jobs?country=India') },
      { id: 'jobs-intern', label: 'Filter Internships', group: 'Quick Filter', keywords: 'internship fresher', icon: Briefcase, action: () => router.push('/jobs?is_internship=true') },
      { id: 'apps', label: 'Open Application Pipeline', group: 'Command', keywords: 'kanban applied tracker', icon: FileText, action: () => router.push('/applications') },
      { id: 'resume', label: 'Open Resume & Skill Hub', group: 'Intelligence', keywords: 'cv pdf upload parse', icon: Sparkles, action: () => router.push('/resume') },
      { id: 'profile', label: 'Edit Candidate Profile', group: 'Intelligence', keywords: 'skills preferences projects', icon: User, action: () => router.push('/profile') },
      { id: 'notifs', label: 'Notification Center & Email Routing', group: 'Alerts', keywords: 'alerts unread gmail email', icon: Bell, action: () => router.push('/notifications') },
      { id: 'gmail', label: 'Gmail Integration', group: 'Alerts', keywords: 'oauth connect sync', icon: Mail, action: () => router.push('/gmail') },
      { id: 'emails', label: 'Tracked Application Emails', group: 'Alerts', keywords: 'inbox classified', icon: Inbox, action: () => router.push('/emails') },
      { id: 'interviews', label: 'Interviews Schedule', group: 'Alerts', keywords: 'meetings schedule', icon: CalendarCheck, action: () => router.push('/interviews') },
      { id: 'assessments', label: 'Assessments & Challenges', group: 'Alerts', keywords: 'hackerrank coding test', icon: ClipboardList, action: () => router.push('/assessments') },
      { id: 'activity', label: 'Live System Activity', group: 'System', keywords: 'websocket logs events', icon: Activity, action: () => router.push('/activity') },
      { id: 'sources', label: 'Manage Job Sources', group: 'System', keywords: 'greenhouse lever ashby linkedin', icon: Database, action: () => router.push('/settings/job-sources') },
      { id: 'notif-settings', label: 'Configure Per-User Notification Email', group: 'System', keywords: 'gmail friend smtp email alert', icon: Mail, action: () => router.push('/settings/notifications') },
      { id: 'automation', label: 'Automation & Kill Switches', group: 'System', keywords: 'celery worker pause', icon: Cpu, action: () => router.push('/settings/automation') },
      { id: 'account', label: 'Account & Security Settings', group: 'System', keywords: 'password email delete', icon: Shield, action: () => router.push('/settings/account') },
      { id: 'settings', label: 'All Settings', group: 'System', keywords: 'preferences config', icon: Settings, action: () => router.push('/settings') },
      {
        id: 'theme',
        label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        group: 'Appearance',
        keywords: 'theme dark light mode appearance',
        icon: theme === 'dark' ? Sun : Moon,
        action: toggleTheme,
      },
    ],
    [router, theme, toggleTheme]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[selectedIdx]) {
          filtered[selectedIdx].action();
          onClose();
        } else if (query.trim()) {
          router.push(`/jobs?q=${encodeURIComponent(query.trim())}`);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, selectedIdx, onClose, query, router]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[13vh] px-4 bg-black/70 backdrop-blur-md"
        >
          <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="relative w-full max-w-xl glass-float rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center px-4 py-3.5 border-b border-[var(--border-subtle)]">
              <Search className="h-4 w-4 text-[#C5F36A] mr-3 shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command or search jobs (Enter to search)..."
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <kbd className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <button
                  onClick={() => {
                    router.push(`/jobs?q=${encodeURIComponent(query.trim())}`);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Search className="h-4 w-4 text-[#C5F36A]" />
                    Search jobs for &ldquo;{query.trim()}&rdquo;
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                </button>
              ) : (
                filtered.map((item, idx) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      item.action();
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
                      idx === selectedIdx
                        ? 'bg-[#7657FF]/25 text-[var(--text-primary)] border border-[#7657FF]/45'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <item.icon className={`h-4 w-4 shrink-0 ${idx === selectedIdx ? 'text-[#C5F36A]' : 'text-[var(--text-muted)]'}`} />
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0 ml-3">{item.group}</span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
