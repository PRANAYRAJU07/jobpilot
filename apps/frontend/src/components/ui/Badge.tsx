'use client';

import React from 'react';
import { clsx } from 'clsx';

export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  success: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
  warning: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
  danger: 'bg-red-500/15 text-red-400 border-red-500/25',
  info: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
  purple: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-zinc-400',
  success: 'bg-emerald-400',
  warning: 'bg-amber-400',
  danger: 'bg-red-400',
  info: 'bg-blue-400',
  purple: 'bg-indigo-400',
};

export function Badge({
  variant = 'neutral',
  dot = false,
  className,
  children,
}: {
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        BADGE_CLASSES[variant],
        className
      )}
    >
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full', DOT_CLASSES[variant])} />}
      {children}
    </span>
  );
}
