'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import type { CandidateSkill } from '@/lib/api/profile';
import { Sparkles } from 'lucide-react';

export function SkillConstellation({
  skills,
  onDeleteSkill,
}: {
  skills: CandidateSkill[];
  onDeleteSkill?: (id: string) => void;
}) {
  const [activeSkill, setActiveSkill] = useState<CandidateSkill | null>(null);

  const grouped = skills.reduce<Record<string, CandidateSkill[]>>((acc, s) => {
    const cat = s.category || 'Core';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(s);
    return acc;
  }, {});

  if (skills.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl border border-dashed border-[var(--border-strong)] text-xs text-[var(--text-muted)]">
        Upload a resume or add skills to generate your interactive Skill Constellation.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative rounded-2xl surface-elevated p-5 overflow-hidden border border-[var(--border-strong)]">
        {/* Subtle constellation SVG filaments */}
        <svg className="pointer-events-none absolute inset-0 w-full h-full opacity-35" preserveAspectRatio="none">
          <line x1="10%" y1="20%" x2="48%" y2="52%" stroke="#7657FF" strokeWidth="1" strokeDasharray="3 4" />
          <line x1="48%" y1="52%" x2="88%" y2="28%" stroke="#4C8DFF" strokeWidth="1" strokeDasharray="3 4" />
          <line x1="48%" y1="52%" x2="72%" y2="82%" stroke="#C5F36A" strokeWidth="1" strokeDasharray="3 4" />
          <circle cx="48%" cy="52%" r="4" fill="#C5F36A" />
        </svg>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(grouped).map(([category, items], gIdx) => (
            <div key={category} className="p-3.5 rounded-xl glass-float space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#C5F36A]">{category}</span>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">{items.length}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {items.map((sk, idx) => {
                  const selected = activeSkill?.id === sk.id;
                  return (
                    <motion.span
                      key={sk.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: Math.min((gIdx * 4 + idx) * 0.02, 0.3) }}
                      whileHover={{ scale: 1.05 }}
                      onMouseEnter={() => setActiveSkill(sk)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border cursor-default transition-colors ${
                        selected
                          ? 'bg-[#7657FF] text-white border-white/25'
                          : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#C5F36A]" />
                      {sk.name}
                      {onDeleteSkill && (
                        <button
                          type="button"
                          onClick={() => onDeleteSkill(sk.id)}
                          aria-label={`Remove ${sk.name}`}
                          className="ml-0.5 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </motion.span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {activeSkill && (
        <div className="px-4 py-2.5 rounded-xl bg-[#7657FF]/10 border border-[#7657FF]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <Sparkles className="h-3.5 w-3.5 text-[#C5F36A]" />
            {activeSkill.name}
          </span>
          <span className="text-[var(--text-secondary)]">
            Evidence: {(activeSkill.evidence || ['Verified Profile Skill']).join(' · ')}
          </span>
        </div>
      )}
    </div>
  );
}
