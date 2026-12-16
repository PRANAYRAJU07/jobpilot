'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jobsApi } from '@/lib/api/jobs';
import { applicationsApi } from '@/lib/api/applications';
import { CareerScore } from '@/components/signature/CareerScore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { format } from 'date-fns';
import {
  ArrowLeft,
  ExternalLink,
  CheckCircle2,
  XCircle,
  MapPin,
  Calendar,
  Tag,
  ShieldCheck,
  Send,
  MessageSquare,
  Bell,
  Bookmark,
  BookmarkCheck,
  AlertTriangle,
} from 'lucide-react';
import { useState } from 'react';

function sanitizeHtml(html: string) {
  const decoded = html
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
  return decoded.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [alertStatus, setAlertStatus] = useState<any | null>(null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [confirmAutoSubmit, setConfirmAutoSubmit] = useState(false);

  const { data: job, isLoading: jobLoading } = useQuery({
    queryKey: ['job', id],
    queryFn: () => jobsApi.getJob(id),
  });

  const { data: why } = useQuery({
    queryKey: ['job-why', id],
    queryFn: () => jobsApi.getWhyJob(id),
    enabled: !!job,
  });

  const { data: savedData } = useQuery({
    queryKey: ['saved-jobs'],
    queryFn: jobsApi.getSaved,
  });
  const isSaved = (savedData?.saved_ids || []).includes(id);

  const saveMutation = useMutation({
    mutationFn: () => (isSaved ? jobsApi.unsaveJob(id) : jobsApi.saveJob(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-jobs'] });
      toast({ title: isSaved ? 'Bookmark removed' : 'Job saved', type: 'info' });
    },
  });

  const notifyMutation = useMutation({
    mutationFn: () => jobsApi.notifyJob(id),
    onSuccess: (data) => {
      setAlertStatus(data.dispatch_result);
      toast({ title: 'Alert processed', description: 'Check delivery status below.', type: 'success' });
    },
    onError: () => toast({ title: 'Failed to dispatch alert', type: 'error' }),
  });

  const createAppMutation = useMutation({
    mutationFn: (autoSubmit: boolean) =>
      applicationsApi.createApplication({
        job_id: id,
        auto_submit: autoSubmit,
        confirm_submission: autoSubmit,
        stage: autoSubmit ? 'APPLIED' : 'PREPARING',
      }),
    onSuccess: (app) => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      setApplyModalOpen(false);
      toast({ title: 'Application tracked', type: 'success' });
      router.push(`/applications/${app.id}`);
    },
    onError: (err: any) => {
      toast({
        title: 'Application creation failed',
        description: err.response?.data?.detail || 'Check authorization or automation settings.',
        type: 'error',
      });
    },
  });

  if (jobLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="text-center py-20 space-y-3">
        <p className="text-[var(--text-secondary)]">Job not found.</p>
        <Link href="/jobs">
          <Button variant="secondary">Back to Jobs</Button>
        </Link>
      </div>
    );
  }

  const company = (job.company || '').replace(/\s*Actively\s+hiring\s*$/i, '').trim() || job.company;
  const matchAnalysis = job.raw_jd?.match_analysis || {};
  const score = why?.relevance_score ?? matchAnalysis?.relevance_score;
  const matchedReqs: Array<{ skill: string; evidence: string[] }> =
    why?.matched_requirements || matchAnalysis?.matched_requirements || [];
  const missingReqs: string[] = why?.missing_requirements || matchAnalysis?.missing_requirements || [];
  const applyUrl = why?.apply_url || job.apply_url || job.url;
  const genuinenessReasons = why?.genuineness_reasons || matchAnalysis?.genuineness_reasons || [];
  const domainCategory = why?.domain_category || job.domain_category || matchAnalysis?.domain_category;
  const descriptionText = job.description ? sanitizeHtml(job.description) : null;

  const waShareText = encodeURIComponent(
    `🎯 *${job.title}* at *${company}* (${score ?? 0}% Skill Match)\n📍 ${job.location || 'India / Remote'}\n🔗 Apply Directly: ${applyUrl}`
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/jobs" className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Jobs
        </Link>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => saveMutation.mutate()}
          icon={isSaved ? <BookmarkCheck className="h-4 w-4 text-indigo-400" /> : <Bookmark className="h-4 w-4" />}
        >
          {isSaved ? 'Saved' : 'Save Job'}
        </Button>
      </div>

      {/* Header Card */}
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/25 to-blue-600/25 border border-indigo-500/30 flex items-center justify-center text-indigo-300 font-bold text-xl shrink-0">
                {company?.charAt(0) || 'J'}
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">
                    <ShieldCheck className="h-3 w-3" />
                    Verified Genuine ({why?.genuineness_score ?? job.genuineness_score ?? 100}%)
                  </Badge>
                  {domainCategory && <Badge variant="purple">{domainCategory.replace(/_/g, ' ')}</Badge>}
                  <Badge variant="info">{job.source}</Badge>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">{job.title}</h1>
                <p className="text-base text-[var(--text-secondary)]">{company}</p>
                <div className="flex flex-wrap gap-4 text-xs text-[var(--text-muted)] pt-1">
                  {job.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {job.location}
                    </span>
                  )}
                  {job.employment_type && job.employment_type !== 'None' && (
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3.5 w-3.5" /> {job.employment_type}
                    </span>
                  )}
                  {job.posted_at && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" /> Posted {format(new Date(job.posted_at), 'MMM d, yyyy')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {score != null && (
              <div className="shrink-0">
                <CareerScore score={score} label="Resume Match" size={112} />
              </div>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
            <Button variant="brutal" onClick={() => setApplyModalOpen(true)} icon={<Send className="h-4 w-4" />}>
              Track / Auto-Apply
            </Button>
            {applyUrl && (
              <a href={applyUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="secondary" icon={<ExternalLink className="h-4 w-4" />}>
                  Apply on Original Page
                </Button>
              </a>
            )}
            <Button
              variant="secondary"
              loading={notifyMutation.isPending}
              onClick={() => notifyMutation.mutate()}
              icon={<Bell className="h-4 w-4" />}
            >
              Send Link to Email &amp; WhatsApp
            </Button>
            {applyUrl && (
              <a href={`https://wa.me/?text=${waShareText}`} target="_blank" rel="noopener noreferrer">
                <Button variant="ghost" icon={<MessageSquare className="h-4 w-4 text-emerald-400" />}>
                  Share WhatsApp
                </Button>
              </a>
            )}
          </div>

          {alertStatus && (
            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs space-y-1.5">
              <p className="font-semibold text-[var(--text-primary)]">Alert Dispatch Results</p>
              <div className="flex flex-wrap gap-3">
                <span>
                  Email: <strong className="text-emerald-400">{alertStatus.channels?.email?.status || 'SKIPPED'}</strong>
                </span>
                <span>
                  WhatsApp:{' '}
                  <strong className={alertStatus.channels?.whatsapp?.status === 'SENT' ? 'text-emerald-400' : 'text-amber-400'}>
                    {alertStatus.channels?.whatsapp?.status || 'SKIPPED'}
                  </strong>
                </span>
              </div>
              {alertStatus.channels?.whatsapp?.action_required && (
                <p className="text-amber-300 flex items-start gap-1.5 pt-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{alertStatus.channels.whatsapp.action_required}</span>
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Skill Cross-Validation */}
      <Card>
        <CardHeader>
          <CardTitle>Resume vs. Job Requirement Cross-Validation</CardTitle>
          <Badge variant={why?.cross_validation_passed ? 'success' : 'warning'}>
            {why?.cross_validation_passed ? 'Passed' : 'Partial Match'}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Matched Skills ({matchedReqs.length})
            </p>
            {matchedReqs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No overlapping skills detected yet. Upload your resume in Resume Hub.</p>
            ) : (
              matchedReqs.map((r) => (
                <div key={r.skill} className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {r.skill}
                  </div>
                  {r.evidence?.length > 0 && (
                    <p className="text-[var(--text-secondary)] mt-0.5 pl-5">{r.evidence.join(' · ')}</p>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Missing / Unverified Skills ({missingReqs.length})
            </p>
            {missingReqs.length === 0 ? (
              <p className="text-xs text-emerald-400">All detected requirements are backed by your resume!</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {missingReqs.map((sk) => (
                  <span key={sk} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300">
                    <XCircle className="h-3 w-3" /> {sk}
                  </span>
                ))}
              </div>
            )}

            {genuinenessReasons.length > 0 && (
              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-1">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Verification Signals</p>
                {genuinenessReasons.map((gr: string, i: number) => (
                  <p key={i} className="text-xs text-[var(--text-muted)]">
                    • {gr}
                  </p>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Description */}
      <Card>
        <CardHeader>
          <CardTitle>Job Description</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
            {descriptionText || 'Full job description is hosted on the original career page.'}
          </p>
        </CardContent>
      </Card>

      {/* Authorization Modal */}
      <Modal
        open={applyModalOpen}
        onClose={() => {
          setApplyModalOpen(false);
          setConfirmAutoSubmit(false);
        }}
        title="Track or Auto-Apply"
        description={`${job.title} at ${company}`}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={createAppMutation.isPending}
              onClick={() => createAppMutation.mutate(false)}
            >
              Track in Pipeline (Manual Review)
            </Button>
            <Button
              size="sm"
              disabled={!confirmAutoSubmit}
              loading={createAppMutation.isPending}
              onClick={() => createAppMutation.mutate(true)}
            >
              Authorize &amp; Auto-Apply
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <p className="text-[var(--text-muted)]">Submission URL</p>
            <p className="font-mono text-[var(--text-primary)] break-all mt-1">{applyUrl || 'N/A'}</p>
          </div>
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmAutoSubmit}
              onChange={(e) => setConfirmAutoSubmit(e.target.checked)}
              className="mt-0.5 accent-indigo-600"
            />
            <span>
              I confirm and authorize JobPilot&apos;s browser worker to open this URL and submit my application using my uploaded resume and profile details.
            </span>
          </label>
        </div>
      </Modal>
    </div>
  );
}
