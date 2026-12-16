'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

export function AIOrbit({
  insights,
  statusLabel = 'AI Career OS Active',
}: {
  insights: string[];
  statusLabel?: string;
}) {
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState('');

  const currentInsight = insights[idx % Math.max(1, insights.length)] || 'Analyzing live openings against your evidence graph.';

  useEffect(() => {
    setTyped('');
    let pos = 0;
    const interval = setInterval(() => {
      pos += 2;
      setTyped(currentInsight.slice(0, pos));
      if (pos >= currentInsight.length) {
        clearInterval(interval);
      }
    }, 24);

    const rotate = setTimeout(() => {
      setIdx((i) => (i + 1) % Math.max(1, insights.length));
    }, 6500);

    return () => {
      clearInterval(interval);
      clearTimeout(rotate);
    };
  }, [currentInsight, insights.length]);

  return (
    <div className="relative flex flex-col sm:flex-row items-center gap-5">
      {/* Clay + Orbital Visualizer */}
      <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
        {/* Outer orbit ring */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0 rounded-full border border-dashed border-[#7657FF]/45"
        >
          <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#C5F36A] shadow-[0_0_12px_#C5F36A]" />
        </motion.div>

        {/* Middle orbit ring */}
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-3.5 rounded-full border border-[#4C8DFF]/40"
        >
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#4C8DFF] shadow-[0_0_10px_#4C8DFF]" />
        </motion.div>

        {/* Claymorphic AI Core */}
        <motion.div
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          className="w-16 h-16 rounded-2xl clay-badge flex items-center justify-center relative z-10"
        >
          <Sparkles className="h-7 w-7 text-[#C5F36A]" />
        </motion.div>
      </div>

      {/* Live AI Insight Stream */}
      <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#7657FF]/15 border border-[#7657FF]/35 text-[11px] font-semibold text-[#C5F36A]">
          <span className="w-2 h-2 rounded-full bg-[#C5F36A] animate-pulse" />
          {statusLabel}
        </div>
        <p className="text-sm text-[var(--text-primary)] leading-relaxed min-h-[44px]">
          {typed}
          <span className="inline-block w-1.5 h-4 ml-1 bg-[#C5F36A] align-middle animate-pulse" />
        </p>
      </div>
    </div>
  );
}
