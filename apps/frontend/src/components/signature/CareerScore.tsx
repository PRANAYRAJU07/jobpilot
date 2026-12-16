'use client';

import React from 'react';
import { motion } from 'framer-motion';

export function CareerScore({
  score,
  label = 'Career Compatibility',
  sublabel,
  size = 152,
}: {
  score: number;
  label?: string;
  sublabel?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center justify-center gap-2 select-none">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        {/* Calibrated skeuomorphic outer dial */}
        <svg width={size} height={size} className="-rotate-90">
          <defs>
            <linearGradient id="careerScoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7657FF" />
              <stop offset="55%" stopColor="#4C8DFF" />
              <stop offset="100%" stopColor="#C5F36A" />
            </linearGradient>
          </defs>
          {/* Tick ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius + 6}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="1"
            strokeDasharray="2 6"
          />
          {/* Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth={strokeWidth}
          />
          {/* Progress arc */}
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="url(#careerScoreGrad)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)]">
            {clamped}%
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Index
          </span>
        </div>
      </div>

      <div className="text-center">
        <p className="text-xs font-semibold text-[var(--text-primary)]">{label}</p>
        {sublabel && <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{sublabel}</p>}
      </div>
    </div>
  );
}
