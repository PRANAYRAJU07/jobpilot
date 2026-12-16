'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { authApi } from '@/lib/api/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { AIOrbit } from '@/components/signature/AIOrbit';
import { Mail, Lock, Sparkles, ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setLoading(true);
    try {
      const data = await authApi.login({ email: email.trim(), password });
      localStorage.setItem('token', data.access_token);
      toast({ title: 'Welcome back', description: 'Signed in to JobPilot Career OS.', type: 'success' });
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center px-4 py-12 relative overflow-hidden">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(118,87,255,0.2),transparent_48%),radial-gradient(ellipse_at_bottom_right,rgba(197,243,106,0.08),transparent_45%)]" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C5F36A] text-[#10111B] text-xs font-bold border-2 border-[#10111B]">
            <Sparkles className="h-3.5 w-3.5" /> JOBPILOT AI · CAREER OS
          </div>
          <h1 className="editorial-heading text-4xl sm:text-5xl text-[var(--text-primary)]">
            Autonomous discovery for builders who ship.
          </h1>
          <div className="glass-float rounded-3xl p-5">
            <AIOrbit
              statusLabel="Multi-Account Ready"
              insights={[
                'Every account maintains its own resume graph, match scores, and personal Gmail alert routing.',
                'Live Greenhouse, Ashby, Lever, Internshala & Direct Career connectors.',
              ]}
            />
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-6 glass-float rounded-3xl p-6 sm:p-8 space-y-6"
        >
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Sign in</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">Access your personal Career OS workspace</p>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/35 px-3.5 py-2.5 text-sm text-red-400">
                {error}
              </div>
            )}

            <Input
              label="Email Address"
              type="email"
              required
              autoComplete="email"
              placeholder="you@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="h-4 w-4" />}
            />

            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="h-4 w-4" />}
            />

            <Button type="submit" variant="brutal" loading={loading} className="w-full" size="lg">
              Enter Career OS
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>JWT-secured session</span>
            <div>
              New here?{' '}
              <Link href="/register" className="font-semibold text-[#C5F36A] hover:underline">
                Create account
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
