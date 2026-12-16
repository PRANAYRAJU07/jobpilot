'use client';

import React from 'react';
import { clsx } from 'clsx';

export function Card({
  className,
  children,
  hover = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div
      className={clsx(
        'surface-card rounded-xl transition-all duration-150',
        hover && 'hover:border-[var(--border-strong)] hover:-translate-y-[1px]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={clsx('px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3', className)}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children }: { className?: string; children: React.ReactNode }) {
  return <h2 className={clsx('text-sm font-semibold text-[var(--text-primary)] tracking-tight', className)}>{children}</h2>;
}

export function CardContent({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={clsx('p-5', className)}>{children}</div>;
}
