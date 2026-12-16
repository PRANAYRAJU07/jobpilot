'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { clsx } from 'clsx';
import { Bookmark, BookmarkCheck, GitCompare, MapPin, ShieldCheck, Send, Clock, ExternalLink, Layers } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { Job } from '@/lib/api/jobs';

function cleanCompany(name?: string | null): string {
  return (name || 'Company').replace(/\s*Actively\s+hiring\s*$/i, '').trim() || 'Company';
}

export function sanitizeJobText(text?: string | null): string {
  if (!text) return 'No description preview available.';
  const decoded = text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
  return decoded.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractComp(job: Job): string | null {
  if (job.salary_text && job.salary_text.trim()) return job.salary_text.trim();
  const raw = job.raw_jd || {};
  for (const key of ['stipend', 'salary', 'compensation'] as const) {
    const val = raw[key];
    if (typeof val === 'string' && val.trim()) {
      const clean = sanitizeJobText(val);
      if (clean && clean.length <= 60) return clean;
      const m = clean.match(/([₹$€£]\s?[\d,]+(?:\.\d+)?(?:\s?[kKmM])?(?:\s*[-–to]+\s*[₹$€£]?\s?[\d,]+(?:\.\d+)?(?:\s?[kKmM])?)?(?:\s*(?:LPA|\/yr|\/year|\/mo|\/month|per\s+month|per\s+year))?)/i);
      if (m) return m[1].trim();
    }
  }
  return null;
}

export function JobMatchCard({
  job,
  isSaved,
  isCompared,
  onToggleSave,
  onToggleCompare,
  onQuickView,
  onApply,
}: {
  job: Job;
  isSaved: boolean;
  isCompared: boolean;
  onToggleSave: () => void;
  onToggleCompare: () => void;
  onQuickView: () => void;
  onApply: () => void;
}) {
  const ma = job.raw_jd?.match_analysis || {};
  const score = typeof ma.relevance_score === 'number' ? ma.relevance_score : null;
  const matchedSkills: string[] = Array.isArray(ma.matched_skills) ? ma.matched_skills : [];
  const company = cleanCompany(job.company);
  const comp = extractComp(job);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.22 }}
      className={clsx(
        'surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors min-w-0 relative overflow-hidden',
        score != null && score >= 70
          ? 'border-[#7657FF]/35 hover:border-[#C5F36A]/65'
          : 'hover:border-[#7657FF]/50'
      )}
    >
      {/* Top accent match bar */}
      {score != null && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-[var(--bg-subtle)]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(8, score)}%` }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className={clsx(
              'h-full',
              score >= 70
                ? 'bg-gradient-to-r from-[#7657FF] via-[#4C8DFF] to-[#C5F36A]'
                : 'bg-gradient-to-r from-[#7657FF] to-[#4C8DFF]'
            )}
          />
        </div>
      )}

      <div className="space-y-3 pt-1">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl clay-badge flex items-center justify-center text-[#F6F5F0] font-bold text-sm shrink-0">
              {company.charAt(0)}
            </div>
            <div className="min-w-0">
              <Link
                href={`/jobs/${job.id}`}
                className="text-sm font-bold text-[var(--text-primary)] hover:text-[#7657FF] transition-colors line-clamp-1"
              >
                {job.title}
              </Link>
              <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{company}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <motion.button
              whileTap={{ scale: 0.85 }}
              type="button"
              onClick={onToggleSave}
              aria-label={isSaved ? 'Remove bookmark' : 'Save job'}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#C5F36A] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {isSaved ? <BookmarkCheck className="h-4 w-4 text-[#C5F36A]" /> : <Bookmark className="h-4 w-4" />}
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.85 }}
              type="button"
              onClick={onToggleCompare}
              aria-label="Compare job"
              className={clsx(
                'p-1.5 rounded-lg transition-colors cursor-pointer',
                isCompared
                  ? 'text-[#C5F36A] bg-[#7657FF]/25'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              )}
            >
              <GitCompare className="h-4 w-4" />
            </motion.button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {score != null && (
            <span
              className={clsx(
                'px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums border',
                score >= 70
                  ? 'bg-[#C5F36A] text-[#10111B] border-[#10111B]'
                  : score >= 50
                  ? 'bg-[#7657FF]/20 text-[#C5F36A] border-[#7657FF]/35'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              )}
            >
              {score}% match
            </span>
          )}
          <Badge variant="info">{job.source}</Badge>
          {job.work_mode && <Badge variant="neutral">{job.work_mode}</Badge>}
          {job.is_internship && <Badge variant="purple">Internship</Badge>}
          {job.eligibility_badge === 'ELIGIBLE' && <Badge variant="success">Eligible</Badge>}
          {job.eligibility_badge === 'POTENTIALLY_ELIGIBLE' && <Badge variant="warning">Potential Fit</Badge>}
          {job.is_applied && <Badge variant="info">Applied</Badge>}
          {Array.isArray(job.provenance) && job.provenance.length > 1 && (
            <Badge variant="neutral">
              <Layers className="h-3 w-3" /> +{job.provenance.length - 1} src
            </Badge>
          )}
          {job.is_fresh && (
            <Badge variant="success">
              <Clock className="h-3 w-3" /> Fresh
            </Badge>
          )}
          {job.is_genuine !== false && (
            <Badge variant="neutral">
              <ShieldCheck className="h-3 w-3 text-emerald-400" /> Verified
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1 truncate max-w-full">
            <MapPin className="h-3.5 w-3.5 text-[#4C8DFF] shrink-0" />
            <span className="truncate">{job.location || 'Remote / Global'}</span>
          </span>
          {comp && <span className="text-[#C5F36A] font-semibold">{comp}</span>}
        </div>

        <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
          {sanitizeJobText(job.description)}
        </p>

        {matchedSkills.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {matchedSkills.slice(0, 4).map((sk) => (
              <span
                key={sk}
                className="px-2 py-0.5 rounded-md text-[11px] bg-[#7657FF]/12 text-[var(--text-primary)] border border-[#7657FF]/25"
              >
                {sk}
              </span>
            ))}
            {matchedSkills.length > 4 && (
              <span className="text-[11px] text-[var(--text-muted)] px-1">+{matchedSkills.length - 4}</span>
            )}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="xs" variant="secondary" onClick={onQuickView}>
            Quick View
          </Button>
          <Link href={`/jobs/${job.id}`}>
            <Button size="xs" variant="ghost">
              Inspect
            </Button>
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(job.direct_apply_url || job.apply_url || job.url) && (
            <a
              href={job.direct_apply_url || job.apply_url || job.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[#4C8DFF] hover:border-[#4C8DFF]"
            >
              Company Site <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <Button size="xs" variant="brutal" onClick={onApply} icon={<Send className="h-3 w-3" />}>
            {job.is_applied ? 'Tracked' : 'Track / Apply'}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
