'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Building2,
  Search,
  Globe,
  CheckCircle2,
  Sparkles,
  Plus,
  ExternalLink,
  Briefcase,
  Users,
  Loader2,
  Radar,
  ArrowRight,
  Link2,
} from 'lucide-react';
import { companiesApi, CompanyItem } from '@/lib/api/companies';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

const SECTORS = [
  'ALL',
  'AI',
  'SOFTWARE',
  'CLOUD',
  'FINTECH',
  'SEMICONDUCTOR',
  'STARTUP',
  'INDIA_TECH',
  'ENTERPRISE',
  'RESEARCH',
];

export default function CompaniesPage() {
  const { toast } = useToast();
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<{ total_companies: number; active_feeds: number; career_link_only: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [sector, setSector] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showOnboard, setShowOnboard] = useState(false);

  // Admin Company Onboarding & ATS Auto-Detection state
  const [onboardName, setOnboardName] = useState('');
  const [onboardUrl, setOnboardUrl] = useState('');
  const [onboardSector, setOnboardSector] = useState('AI');
  const [onboardCountry, setOnboardCountry] = useState('Global');
  const [onboardGithub, setOnboardGithub] = useState('');
  const [detectResult, setDetectResult] = useState<any>(null);
  const [detecting, setDetecting] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        companiesApi.list({
          q: q.trim() || undefined,
          sector: sector !== 'ALL' ? sector : undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          limit: 60,
        }),
        companiesApi.getStats(),
      ]);
      setCompanies(listRes.companies || []);
      setTotal(listRes.total || 0);
      setStats(statsRes);
    } catch (e: any) {
      toast({ title: 'Failed to load company registry', description: e?.message || 'Unknown error', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [q, sector, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(loadCompanies, 200);
    return () => clearTimeout(t);
  }, [loadCompanies]);

  const handleDetectAts = async () => {
    if (!onboardUrl.trim()) return;
    setDetecting(true);
    setDetectResult(null);
    try {
      const res = await companiesApi.detectAts(onboardUrl.trim());
      setDetectResult(res);
      toast({
        title: `Detected: ${res.detected_provider || 'CUSTOM'}`,
        description: res.supports_automated_ingestion
          ? `Automated ${res.recommended_method} feed ready (${res.detected_slug || 'URL'}).`
          : 'No public ATS API detected — official career link preserved cleanly.',
        type: 'info',
      });
    } catch (e: any) {
      toast({ title: 'ATS Inspection Failed', description: e?.response?.data?.detail || e?.message, type: 'error' });
    } finally {
      setDetecting(false);
    }
  };

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardName.trim() || !onboardUrl.trim()) return;
    setSaving(true);
    try {
      await companiesApi.onboard({
        name: onboardName.trim(),
        career_url: onboardUrl.trim(),
        sector: onboardSector,
        hq_country: onboardCountry,
        ats_provider: detectResult?.detected_provider !== 'CUSTOM' ? detectResult?.detected_provider : undefined,
        ats_slug: detectResult?.detected_slug || undefined,
        github_org: onboardGithub.trim() || undefined,
        create_source: true,
      });
      toast({ title: 'Company onboarded', description: `${onboardName} registered in global intelligence index.`, type: 'success' });
      setShowOnboard(false);
      setOnboardName('');
      setOnboardUrl('');
      setOnboardGithub('');
      setDetectResult(null);
      loadCompanies();
    } catch (err: any) {
      toast({ title: 'Onboarding failed', description: err?.response?.data?.detail || err?.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Editorial Hero */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-violet)]/15 border border-[var(--accent-violet)]/30 text-[11px] font-semibold uppercase tracking-widest text-[var(--accent-violet)] mb-3">
            <Building2 className="h-3.5 w-3.5" />
            Global Career Intelligence Registry
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            {stats ? stats.total_companies : total} Target Companies
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl">
            Official career pages, verified ATS feeds, open positions, and NetworkPilot public employee intelligence across AI, Cloud, Fintech, Semiconductors, and Research.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {stats && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs">
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase">Live ATS Feeds</span>
                <span className="font-bold text-[var(--accent-lime)] text-base">{stats.active_feeds}</span>
              </div>
              <div className="h-7 w-px bg-[var(--border-subtle)]" />
              <div>
                <span className="text-[var(--text-muted)] block text-[10px] uppercase">Career Portals</span>
                <span className="font-bold text-[var(--accent-blue)] text-base">{stats.career_link_only}</span>
              </div>
            </div>
          )}
          <Button onClick={() => setShowOnboard((v) => !v)} icon={<Plus className="h-4 w-4" />}>
            Onboard Company URL
          </Button>
        </div>
      </div>

      {/* Admin ATS Auto-Detector & Onboarding Panel */}
      {showOnboard && (
        <motion.form
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleOnboard}
          className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-violet)]/40 p-5 space-y-4 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Radar className="h-4 w-4 text-[var(--accent-violet)]" />
              Automatic ATS Investigation &amp; Company Onboarding
            </div>
            <button type="button" onClick={() => setShowOnboard(false)} className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Company Name (e.g. Mistral AI)"
              value={onboardName}
              onChange={(e) => setOnboardName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-violet)]"
            />
            <div className="lg:col-span-2 flex gap-2">
              <input
                type="url"
                required
                placeholder="Official Career Page URL (https://...)"
                value={onboardUrl}
                onChange={(e) => setOnboardUrl(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-violet)]"
              />
              <Button type="button" variant="outline" onClick={handleDetectAts} loading={detecting} icon={<Sparkles className="h-4 w-4" />}>
                Detect ATS
              </Button>
            </div>
            <input
              type="text"
              placeholder="GitHub Org (optional, e.g. mistralai)"
              value={onboardGithub}
              onChange={(e) => setOnboardGithub(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-violet)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <select
              value={onboardSector}
              onChange={(e) => setOnboardSector(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            >
              {SECTORS.filter((s) => s !== 'ALL').map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="HQ Country (e.g. USA, India, France)"
              value={onboardCountry}
              onChange={(e) => setOnboardCountry(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
            <div className="flex justify-end">
              <Button type="submit" loading={saving} icon={<CheckCircle2 className="h-4 w-4" />}>
                Verify &amp; Register Company
              </Button>
            </div>
          </div>

          {detectResult && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs flex flex-wrap items-center gap-4">
              <span>Provider: <strong className="text-[var(--accent-lime)]">{detectResult.detected_provider}</strong></span>
              {detectResult.detected_slug && <span>Slug: <code className="text-[var(--accent-blue)]">{detectResult.detected_slug}</code></span>}
              <span>Method: <strong>{detectResult.recommended_method}</strong></span>
              {detectResult.recommended_feed_url && (
                <span className="truncate max-w-md text-[var(--text-muted)]">Feed: {detectResult.recommended_feed_url}</span>
              )}
            </div>
          )}
        </motion.form>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search companies by name, domain, or sector (e.g. NVIDIA, Stripe, Razorpay, Anthropic)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-violet)]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
        >
          <option value="ALL">All Integrations</option>
          <option value="ACTIVE">Live ATS Feeds Only</option>
          <option value="CAREER_LINK_ONLY">Official Career Links</option>
        </select>
      </div>

      {/* Sector Pills */}
      <div className="flex flex-wrap gap-2">
        {SECTORS.map((s) => (
          <button
            key={s}
            onClick={() => setSector(s)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              sector === s
                ? 'bg-[var(--accent-violet)]/20 border-[var(--accent-violet)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-[var(--text-muted)] gap-2 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-violet)]" />
          Loading company intelligence...
        </div>
      ) : companies.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-12 text-center text-sm text-[var(--text-muted)]">
          No matching companies in registry. Try clearing filters or onboarding this company above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {companies.map((c) => (
            <motion.div
              key={c.id}
              whileHover={{ y: -2 }}
              className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-violet)]/50 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/companies/${c.slug}`}
                      className="text-base font-bold text-[var(--text-primary)] hover:text-[var(--accent-violet)] transition-colors truncate block"
                    >
                      {c.name}
                    </Link>
                    <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 mt-0.5">
                      <Globe className="h-3 w-3 shrink-0" />
                      {c.hq_country || 'Global'} · {c.sector || 'TECH'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      c.integration_status === 'ACTIVE'
                        ? 'bg-[var(--accent-lime)]/15 border-[var(--accent-lime)]/40 text-[var(--accent-lime)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {c.integration_status === 'ACTIVE' ? `${c.ats_provider || 'LIVE'} FEED` : 'CAREER PORTAL'}
                  </span>
                </div>

                <div className="flex items-center gap-4 pt-1 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5 text-[var(--accent-blue)]" />
                    <strong>{c.open_jobs_count || 0}</strong> open jobs
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-[var(--accent-violet)]" />
                    <strong>{c.employees_count || 0}</strong> contacts
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <a
                  href={c.career_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Careers Page
                  <ExternalLink className="h-3 w-3" />
                </a>
                <Link
                  href={`/companies/${c.slug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent-violet)]/15 text-[var(--accent-violet)] hover:bg-[var(--accent-violet)]/25 text-xs font-semibold transition-colors"
                >
                  Open Intelligence
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
