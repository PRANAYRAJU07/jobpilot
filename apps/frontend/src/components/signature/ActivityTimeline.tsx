'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/Badge';

export interface TimelineItem {
  id: string;
  type: string;
  title: string;
  summary: string;
  timestamp: string;
  live?: boolean;
}

export function ActivityTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2.5 top-2 bottom-2 w-px bg-gradient-to-b from-[#7657FF] via-[#4C8DFF]/50 to-transparent" />
      {items.map((ev, idx) => (
        <motion.div
          key={ev.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.25) }}
          className="relative surface-card rounded-xl p-4"
        >
          <span
            className={`absolute -left-[21px] top-5 w-3 h-3 rounded-full border-2 border-[var(--bg-canvas)] ${
              ev.live || idx === 0
                ? 'bg-[#C5F36A] shadow-[0_0_10px_#C5F36A]'
                : ev.type === 'SOURCE_SCAN'
                ? 'bg-[#4C8DFF]'
                : 'bg-[#7657FF]'
            }`}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant={ev.type === 'SOURCE_SCAN' ? 'info' : ev.type === 'APPLICATION_EVENT' ? 'purple' : 'warning'}>
                {ev.type.replace(/_/g, ' ')}
              </Badge>
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{ev.title}</p>
            </div>
            <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
              {ev.timestamp ? format(new Date(ev.timestamp), 'MMM d, h:mm:ss a') : ''}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1.5 break-words [overflow-wrap:anywhere]">
            {ev.summary}
          </p>
        </motion.div>
      ))}
    </div>
  );
}
