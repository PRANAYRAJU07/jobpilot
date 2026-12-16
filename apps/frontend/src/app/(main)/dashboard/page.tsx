'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { jobsApi } from '@/lib/api/jobs';
import { applicationsApi } from '@/lib/api/applications';
import { profileApi, documentsApi } from '@/lib/api/profile';
import { authApi } from '@/lib/api/auth';
import { notificationsApi, gmailApi, activityApi } from '@/lib/api/sources';
import { AnimatedStat } from '@/components/signature/AnimatedStat';
import { CareerScore } from '@/components/signature/CareerScore';
import { AIOrbit } from '@/components/signature/AIOrbit';
import { CareerProgress } from '@/components/signature/CareerProgress';
import { ActivityTimeline } from '@/components/signature/ActivityTimeline';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SkeletonCard, Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import StatusBadge from '@/components/StatusBadge';
import {
  Search,
  TrendingUp,
  FileText,
  Zap,
  CalendarCheck,
  ClipboardList,
  Bell,
  ArrowRight,
  RefreshCw,
  Mail,
  Briefcase,
} from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: me } = useQuery({ queryKey: ['auth-me'], queryFn: authApi.getMe });
  const { data: prefs } = useQuery({ queryKey: ['notification-preferences'], queryFn: notificationsApi.getPreferences });
  const { data: stats, isLoading: statsLoading } = useQuery({ queryKey: ['job-stats'], queryFn: jobsApi.getStats });
  const { data: analytics } = useQuery({ queryKey: ['job-analytics'], queryFn: jobsApi.getAnalytics });
  const { data: jobsData, isLoading: jobsLoading } = useQuery({
    queryKey: ['jobs', { limit: 6 }],
    queryFn: () => jobsApi.getJobs({ limit: 6, genuine_only: true }),
  });
  const { data: apps = [] } = useQuery({ queryKey: ['applications'], queryFn: applicationsApi.getApplications });
  const { data: notifications = [] } = useQuery({ queryKey: ['notifications'], queryFn: notificationsApi.getNotifications });
  const { data: skills = [] } = useQuery({ queryKey: ['profile-skills'], queryFn: profileApi.getSkills });
  const { data: documents = [] } = useQuery({ queryKey: ['documents'], queryFn: documentsApi.getDocuments });
  const { data: interviews = [] } = useQuery({ queryKey: ['gmail-interviews'], queryFn: gmailApi.getInterviews });
  const { data: assessments = [] } = useQuery({ queryKey: ['gmail-assessments'], queryFn: gmailApi.getAssessments });
  const { data: activity = [] } = useQuery({ queryKey: ['activity-feed'], queryFn: () => activityApi.getActivity(5) });

  const rematchMutation = useMutation({
    mutationFn: () => profileApi.triggerRematch(false),
    onSuccess: (res) => {
      toast({
        title: 'Cross-validation complete',
        description: `Evaluated ${res.summary?.total_jobs_evaluated ?? 0} fresh openings.`,
        type: 'success',
      });
      queryClient.invalidateQueries({ queryKey: ['job-stats'] });
      queryClient.invalidateQueries({ queryKey: ['job-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
    onError: () => toast({ title: 'Re-match failed', type: 'error' }),
  });

  const recentJobs = jobsData?.jobs || [];
  const unreadNotifs = notifications.filter((n) => !n.read);
  const actionRequired = apps.filter((a) =>
    ['OTP_REQUIRED', 'CAPTCHA_REQUIRED', 'REVIEW_REQUIRED'].includes(a.status)
  ).length;

  const careerIndex = (() => {
    const scores = recentJobs
      .map((j) => j.raw_jd?.match_analysis?.relevance_score)
      .filter((s): s is number => typeof s === 'number');
    if (scores.length) return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    if (stats?.matched_jobs && stats?.total_jobs) return Math.round((stats.matched_jobs / stats.total_jobs) * 100);
    return documents.length ? 65 : 25;
  })();

  const aiInsights = [
    `${(stats?.high_match_jobs ?? 0).toLocaleString()} roles cross-validated at ≥70% against your ${skills.length} verified skills.`,
    `${stats?.india_jobs ?? 0} India openings & ${stats?.hyderabad_jobs ?? 0} Hyderabad listings currently active.`,
    `Email alerts for this account route to ${prefs?.alert_email || me?.email || 'your configured address'}.`,
    apps.length > 0
      ? `Tracking ${apps.length} active application${apps.length > 1 ? 's' : ''} across your career pipeline.`
      : 'Pick any high-match role in Jobs to track or authorize automated submission.',
  ];

  const milestones = [
    { id: 'doc', label: 'Master Resume Parsed', detail: documents[0]?.filename || 'Upload PDF/DOCX in Resume Hub', done: documents.length > 0, active: documents.length === 0 },
    { id: 'skills', label: 'Skill Graph Calibrated', detail: `${skills.length} verified skills indexed`, done: skills.length >= 3, active: documents.length > 0 && skills.length < 3 },
    { id: 'alerts', label: 'Personal Email Alert Routed', detail: prefs?.alert_email || me?.email || 'Set Gmail in Notifications', done: Boolean(prefs?.alert_email || me?.email) },
    { id: 'apply', label: 'Pipeline Active', detail: apps.length ? `${apps.length} tracked` : 'Launch first application', done: apps.length > 0, active: skills.length >= 3 && apps.length === 0 },
  ];

  const maxSourceCount = Math.max(1, ...(analytics?.by_source || []).map((s) => s.count));
  const maxBucketCount = Math.max(1, ...(analytics?.score_distribution || []).map((b) => b.count));

  return (
    <div className="space-y-7 max-w-7xl mx-auto">
      {/* Asymmetric Editorial Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Editorial Column */}
        <div className="lg:col-span-7 surface-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 relative overflow-hidden">
          <div className="pointer-events-none absolute -right-16 -top-16 w-56 h-56 rounded-full bg-[#7657FF]/15 blur-3xl" />

          <div className="space-y-4 relative z-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-widest bg-[#C5F36A] text-[#10111B] font-bold">
                Career OS
              </span>
              <Link
                href="/settings/notifications"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[#7657FF] transition-colors"
              >
                <Mail className="h-3 w-3 text-[#4C8DFF]" />
                Alerts → <strong className="text-[var(--text-primary)]">{prefs?.alert_email || me?.email || 'Configure'}</strong>
              </Link>
            </div>

            <h1 className="editorial-heading text-3xl sm:text-4xl lg:text-[42px] text-[var(--text-primary)]">
              Ready to ship your next role{me?.full_name ? `, ${me.full_name.split(' ')[0]}` : ''}.
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Cross-validating {(stats?.total_jobs ?? 0).toLocaleString()} live openings across Greenhouse, Ashby, Lever, Internshala &amp; direct career endpoints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 relative z-10">
            <Link href="/jobs">
              <Button variant="brutal" size="lg" icon={<Briefcase className="h-4 w-4" />}>
                Explore Verified Roles
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="lg"
              loading={rematchMutation.isPending}
              onClick={() => rematchMutation.mutate()}
              icon={<RefreshCw className="h-4 w-4" />}
            >
              Re-Match Profile
            </Button>
            {unreadNotifs.length > 0 && (
              <Link href="/notifications">
                <Button variant="ghost" size="lg" icon={<Bell className="h-4 w-4 text-[#C5F36A]" />}>
                  {unreadNotifs.length} Unread
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Right AI Orbit + Career Score Column */}
        <div className="lg:col-span-5 glass-float rounded-3xl p-6 flex flex-col justify-between gap-5">
          <AIOrbit insights={aiInsights} />

          <div className="pt-4 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <CareerScore
              score={careerIndex}
              label="Match Readiness"
              sublabel={`${skills.length} skills · ${documents.length} resume(s)`}
              size={132}
            />
            <CareerProgress milestones={milestones} />
          </div>
        </div>
      </div>

      {/* 4 Distinct Card Treatments */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statsLoading ? (
          Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)
        ) : (
          <>
            <AnimatedStat
              title="Jobs Discovered"
              value={stats?.total_jobs ?? 0}
              subtitle={`${stats?.india_jobs ?? 0} India · ${stats?.internship_jobs ?? 0} Internships`}
              icon={Search}
              treatment="flat"
              href="/jobs"
              delay={0.02}
            />
            <AnimatedStat
              title="High Match (≥70%)"
              value={stats?.high_match_jobs ?? 0}
              subtitle={`${stats?.matched_jobs ?? 0} matched roles`}
              icon={TrendingUp}
              treatment="brutal"
              href="/jobs?min_score=70"
              delay={0.06}
            />
            <AnimatedStat
              title="Pipeline Tracked"
              value={apps.length}
              subtitle={`${apps.filter((a) => ['SUBMITTED', 'CONFIRMED'].includes(a.status)).length} submitted · ${actionRequired} action req.`}
              icon={FileText}
              treatment="outlined"
              href="/applications"
              delay={0.1}
            />
            <AnimatedStat
              title="Fresh (Last 72h)"
              value={stats?.fresh_jobs ?? 0}
              subtitle={`${stats?.hyderabad_jobs ?? 0} in Hyderabad`}
              icon={Zap}
              treatment="glass"
              href="/jobs?fresh_only=true"
              delay={0.14}
            />
          </>
        )}
      </div>

      {/* Asymmetric Data & Discovery Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Analytics */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Discovery Telemetry</CardTitle>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Platform spread &amp; resume compatibility buckets</p>
            </div>
            <Link href="/settings/job-sources" className="text-xs text-[#4C8DFF] hover:underline inline-flex items-center gap-1">
              Sources <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2.5">
              {(analytics?.by_source || []).slice(0, 6).map((item, idx) => {
                const pct = Math.max(6, Math.round((item.count / maxSourceCount) * 100));
                return (
                  <div key={item.source} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-[var(--text-primary)]">{item.source}</span>
                      <span className="text-[var(--text-secondary)] tabular-nums">{item.count.toLocaleString()}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.7, delay: idx * 0.05 }}
                        className="h-full rounded-full bg-gradient-to-r from-[#7657FF] via-[#4C8DFF] to-[#C5F36A]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Match Score Distribution</p>
              <div className="grid grid-cols-4 gap-2 items-end h-28">
                {(analytics?.score_distribution || []).map((b) => {
                  const hPct = Math.max(12, Math.round((b.count / maxBucketCount) * 100));
                  return (
                    <div key={b.label} className="flex flex-col items-center justify-end gap-1.5 h-full">
                      <span className="text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">{b.count}</span>
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${hPct}%` }}
                        transition={{ duration: 0.65 }}
                        className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-[#7657FF] to-[#4C8DFF] border border-white/10"
                      />
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">{b.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Recommended Jobs */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>High-Signal Job Recommendations</CardTitle>
            <Link href="/jobs" className="text-xs font-medium text-[#C5F36A] hover:underline inline-flex items-center gap-1">
              All openings <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <div className="divide-y divide-[var(--border-subtle)]">
            {jobsLoading ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : recentJobs.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
                No jobs discovered yet. Visit <Link href="/settings/job-sources" className="text-[#4C8DFF] hover:underline">Job Sources</Link> to scan.
              </div>
            ) : (
              recentJobs.map((job) => {
                const matchScore = job.raw_jd?.match_analysis?.relevance_score;
                const cleanComp = (job.company || 'J').replace(/\s*Actively\s+hiring\s*$/i, '').trim();
                return (
                  <Link
                    key={job.id}
                    href={`/jobs/${job.id}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--bg-hover)] transition-colors group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl clay-badge flex items-center justify-center text-[#F6F5F0] font-bold text-sm shrink-0">
                        {cleanComp.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[#7657FF] transition-colors truncate">
                          {job.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                          {cleanComp} · {job.location || 'Remote'} · <span className="font-mono">{job.source}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {matchScore != null && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                            matchScore >= 70
                              ? 'bg-[#C5F36A] text-[#10111B]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          {matchScore}%
                        </span>
                      )}
                      <span className="text-xs text-[var(--text-muted)] hidden sm:inline font-mono">
                        {job.created_at ? format(new Date(job.created_at), 'MMM d') : ''}
                      </span>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Pipeline & Upcoming + Live Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Pipeline &amp; Upcoming</CardTitle>
            <Link href="/applications" className="text-xs text-[#4C8DFF] hover:underline">
              Kanban →
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Link href="/interviews" className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#7657FF]/50 transition-colors">
                <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <CalendarCheck className="h-3.5 w-3.5 text-[#C5F36A]" />
                  Interviews
                </div>
                <p className="text-2xl font-extrabold mt-1 tabular-nums">{interviews.length}</p>
              </Link>
              <Link href="/assessments" className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#7657FF]/50 transition-colors">
                <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <ClipboardList className="h-3.5 w-3.5 text-[#4C8DFF]" />
                  Assessments
                </div>
                <p className="text-2xl font-extrabold mt-1 tabular-nums">{assessments.length}</p>
              </Link>
            </div>

            {apps.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                No applications tracked yet. Open any job to add it to your pipeline.
              </div>
            ) : (
              <div className="space-y-2">
                {apps.slice(0, 4).map((a) => (
                  <Link
                    key={a.id}
                    href={`/applications/${a.id}`}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {a.job?.title || `Application ${a.id.slice(0, 8)}`}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{a.job?.company || a.stage}</p>
                    </div>
                    <StatusBadge status={a.stage || a.status} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">Recent System Activity</h2>
            <Link href="/activity" className="text-xs text-[#C5F36A] hover:underline">
              Live Stream →
            </Link>
          </div>
          {activity.length === 0 ? (
            <Card className="p-8 text-center text-xs text-[var(--text-muted)]">No recent events recorded yet.</Card>
          ) : (
            <ActivityTimeline
              items={activity.slice(0, 4).map((a) => ({
                id: a.id,
                type: a.type,
                title: a.title,
                summary: a.summary,
                timestamp: a.timestamp || new Date().toISOString(),
              }))}
            />
          )}
        </div>
      </div>
    </div>
  );
}
