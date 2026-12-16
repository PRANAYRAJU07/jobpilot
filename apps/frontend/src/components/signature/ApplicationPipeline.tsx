'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { Application } from '@/lib/api/applications';
import StatusBadge from '@/components/StatusBadge';
import { Badge } from '@/components/ui/Badge';
import { StickyNote } from 'lucide-react';

export const PIPELINE_STAGES = [
  { key: 'PREPARING', label: 'Preparing', accent: 'border-t-[#A9ACBF]' },
  { key: 'APPLIED', label: 'Applied', accent: 'border-t-[#4C8DFF]' },
  { key: 'SCREENING', label: 'Screening', accent: 'border-t-[#F59E0B]' },
  { key: 'INTERVIEW', label: 'Interview', accent: 'border-t-[#7657FF]' },
  { key: 'OFFER', label: 'Offer', accent: 'border-t-[#C5F36A]' },
  { key: 'REJECTED', label: 'Rejected', accent: 'border-t-red-500' },
];

export function ApplicationPipeline({
  appsByStage,
  onMoveStage,
  onEditNotes,
}: {
  appsByStage: Record<string, Application[]>;
  onMoveStage: (appId: string, stage: string) => void;
  onEditNotes: (app: Application) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 items-start">
      {PIPELINE_STAGES.map((col) => {
        const list = appsByStage[col.key] || [];
        return (
          <div
            key={col.key}
            className={`surface-card rounded-2xl p-3 border-t-4 ${col.accent} space-y-3 min-h-[240px]`}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">{col.label}</span>
              <Badge variant="neutral">{list.length}</Badge>
            </div>

            <div className="space-y-2.5">
              {list.length === 0 ? (
                <div className="py-10 text-center text-[11px] text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl">
                  Empty stage
                </div>
              ) : (
                list.map((app) => (
                  <motion.div
                    layout
                    key={app.id}
                    whileHover={{ y: -2 }}
                    className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#7657FF]/50 transition-colors space-y-2"
                  >
                    <Link href={`/applications/${app.id}`} className="block group">
                      <p className="text-xs font-bold text-[var(--text-primary)] group-hover:text-[#7657FF] line-clamp-2">
                        {app.job?.title || `Application ${app.id.slice(0, 8)}`}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                        {app.job?.company || 'Company'}
                      </p>
                    </Link>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={app.status} />
                      {app.match_score != null && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#C5F36A] text-[#10111B]">
                          {app.match_score}%
                        </span>
                      )}
                    </div>

                    {app.notes && (
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 bg-[var(--bg-surface)] rounded-lg p-1.5">
                        {app.notes}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => onEditNotes(app)}
                        className="text-[11px] text-[#4C8DFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <StickyNote className="h-3 w-3" /> Note
                      </button>
                      <select
                        aria-label="Move stage"
                        value={(app.stage || 'PREPARING').toUpperCase()}
                        onChange={(e) => onMoveStage(app.id, e.target.value)}
                        className="text-[11px] bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded px-1.5 py-0.5 cursor-pointer"
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st.key} value={st.key}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
