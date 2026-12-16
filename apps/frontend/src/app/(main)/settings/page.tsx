'use client';

import Link from 'next/link';
import { useTheme } from '@/app/providers';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  Database,
  Bell,
  Cpu,
  User,
  Mail,
  Sun,
  Moon,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';

const SETTINGS_CARDS = [
  {
    name: 'Account & Security',
    href: '/settings/account',
    icon: User,
    description: 'View authenticated email, change password, and manage account deletion.',
  },
  {
    name: 'Notification Preferences',
    href: '/settings/notifications',
    icon: Bell,
    description: 'Configure Email, WhatsApp, and In-App alerts, thresholds & test delivery.',
  },
  {
    name: 'Job Sources',
    href: '/settings/job-sources',
    icon: Database,
    description: 'Monitor Greenhouse, Lever, Ashby, Direct Career & LinkedIn source health.',
  },
  {
    name: 'Automation & Kill Switches',
    href: '/settings/automation',
    icon: Cpu,
    description: 'Control Celery discovery, application submission safety & emergency stops.',
  },
  {
    name: 'Gmail Integration',
    href: '/gmail',
    icon: Mail,
    description: 'Manage read-only Google OAuth connection and inbox synchronization.',
  },
];

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">System Preferences</span>
        <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Settings</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Configure appearance, account security, per-user notification emails, sources, and automation safety.
        </p>
      </div>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <Badge variant="purple">{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</Badge>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">Interface Theme</p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Choose between the obsidian dark theme (default) or crisp light theme.
            </p>
          </div>
          <div className="neu-inset p-1.5 rounded-xl flex items-center gap-1.5">
            <Button
              size="sm"
              variant={theme === 'dark' ? 'brutal' : 'ghost'}
              onClick={() => setTheme('dark')}
              icon={<Moon className="h-3.5 w-3.5" />}
            >
              Midnight Dark
            </Button>
            <Button
              size="sm"
              variant={theme === 'light' ? 'brutal' : 'ghost'}
              onClick={() => setTheme('light')}
              icon={<Sun className="h-3.5 w-3.5" />}
            >
              Warm Editorial
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {SETTINGS_CARDS.map((item) => (
          <Link key={item.href} href={item.href}>
            <Card hover className="p-4 h-full flex items-center gap-4 group">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 shrink-0">
                <item.icon className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-indigo-400 transition-colors">
                  {item.name}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{item.description}</p>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            </Card>
          </Link>
        ))}
      </div>

      {/* Security & Privacy Notice */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Security &amp; Privacy Architecture
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[var(--text-secondary)]">
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <p className="font-semibold text-[var(--text-primary)]">JWT Auth &amp; Bcrypt</p>
            <p className="mt-1">All user endpoints require bearer authentication and scoped ownership checks.</p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <p className="font-semibold text-[var(--text-primary)]">Encrypted OAuth Tokens</p>
            <p className="mt-1">Gmail access and refresh tokens are encrypted server-side with Fernet.</p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <p className="font-semibold text-[var(--text-primary)]">Human-in-the-Loop</p>
            <p className="mt-1">External submissions require explicit user confirmation before worker execution.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
