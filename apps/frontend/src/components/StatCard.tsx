'use client';

import React from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';

export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'indigo',
  href,
}: {
  title: string;
  value: number | string;
  subtitle?: string;
  icon: React.ElementType;
  accent?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'blue' | 'purple';
  href?: string;
}) {
  const accentMap = {
    indigo: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/20',
    emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
    amber: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
    rose: 'bg-rose-500/15 text-rose-400 border-rose-500/20',
    blue: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
    purple: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
  };

  const inner = (
    <div
      className={clsx(
        'surface-card rounded-xl p-5 flex items-start justify-between gap-3 transition-all duration-150',
        href && 'hover:border-[var(--border-strong)] hover:-translate-y-[1px] cursor-pointer'
      )}
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-[var(--text-secondary)] truncate">{title}</p>
        <p className="text-2xl font-bold text-[var(--text-primary)] mt-1.5 tabular-nums tracking-tight">{value}</p>
        {subtitle && <p className="text-xs text-[var(--text-muted)] mt-1 truncate">{subtitle}</p>}
      </div>
      <div className={clsx('w-9 h-9 rounded-lg border flex items-center justify-center shrink-0', accentMap[accent])}>
        <Icon className="h-4 w-4" />
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block min-w-0">
        {inner}
      </Link>
    );
  }
  return inner;
}
