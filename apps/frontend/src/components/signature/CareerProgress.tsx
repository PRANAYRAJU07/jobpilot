'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Circle } from 'lucide-react';
import { clsx } from 'clsx';

export interface CareerMilestone {
  id: string;
  label: string;
  detail: string;
  done: boolean;
  active?: boolean;
}

export function CareerProgress({ milestones }: { milestones: CareerMilestone[] }) {
  return (
    <div className="space-y-3">
      {milestones.map((m, idx) => (
        <motion.div
          key={m.id}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: idx * 0.06 }}
          className="flex items-start gap-3"
        >
          <div className="flex flex-col items-center">
            <div
              className={clsx(
                'w-6 h-6 rounded-full flex items-center justify-center border transition-colors',
                m.done
                  ? 'bg-[#C5F36A] text-[#10111B] border-[#10111B]'
                  : m.active
                  ? 'bg-[#7657FF]/20 text-[#7657FF] border-[#7657FF] animate-pulse'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]'
              )}
            >
              {m.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3 w-3" />}
            </div>
            {idx < milestones.length - 1 && (
              <div className={clsx('w-0.5 h-5 mt-1', m.done ? 'bg-[#C5F36A]/60' : 'bg-[var(--border-subtle)]')} />
            )}
          </div>
          <div className="min-w-0 pb-1">
            <p className={clsx('text-xs font-semibold', m.done ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]')}>
              {m.label}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">{m.detail}</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
