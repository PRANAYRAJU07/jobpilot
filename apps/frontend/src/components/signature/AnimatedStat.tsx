'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, useSpring, useMotionValueEvent } from 'framer-motion';
import { clsx } from 'clsx';
import { ArrowUpRight } from 'lucide-react';

export type StatTreatment = 'flat' | 'outlined' | 'glass' | 'brutal';

export function AnimatedStat({
  title,
  value,
  subtitle,
  icon: Icon,
  treatment = 'flat',
  href,
  delay = 0,
}: {
  title: string;
  value: number;
  subtitle?: string;
  icon: React.ElementType;
  treatment?: StatTreatment;
  href?: string;
  delay?: number;
}) {
  const spring = useSpring(0, { stiffness: 90, damping: 18 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  useMotionValueEvent(spring, 'change', (latest: number) => {
    setDisplay(Math.round(latest));
  });

  const treatmentClasses: Record<StatTreatment, string> = {
    flat: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]',
    outlined: 'bg-transparent border-2 border-[var(--border-strong)] text-[var(--text-primary)]',
    glass: 'glass-float text-[var(--text-primary)]',
    brutal: 'brutal-card',
  };

  const isBrutal = treatment === 'brutal';

  const card = (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={href ? { y: -3 } : undefined}
      className={clsx(
        'rounded-2xl p-5 flex flex-col justify-between gap-4 transition-shadow min-w-0 h-full',
        treatmentClasses[treatment],
        href && 'cursor-pointer'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={clsx(
            'text-[11px] font-semibold uppercase tracking-widest truncate',
            isBrutal ? 'text-[#10111B]/80' : 'text-[var(--text-muted)]'
          )}
        >
          {title}
        </span>
        <div
          className={clsx(
            'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
            isBrutal
              ? 'bg-[#10111B] text-[#C5F36A]'
              : 'bg-[#7657FF]/15 text-[#7657FF] border border-[#7657FF]/30'
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-4xl font-extrabold tracking-tight tabular-nums leading-none">
            {display.toLocaleString()}
          </span>
          {href && (
            <ArrowUpRight
              className={clsx(
                'h-4 w-4 shrink-0',
                isBrutal ? 'text-[#10111B]' : 'text-[var(--text-muted)]'
              )}
            />
          )}
        </div>
        {subtitle && (
          <p
            className={clsx(
              'text-xs mt-2 truncate',
              isBrutal ? 'text-[#10111B]/80 font-medium' : 'text-[var(--text-secondary)]'
            )}
          >
            {subtitle}
          </p>
        )}
      </div>
    </motion.div>
  );

  if (href) {
    return (
      <Link href={href} className="block min-w-0 h-full">
        {card}
      </Link>
    );
  }
  return card;
}
