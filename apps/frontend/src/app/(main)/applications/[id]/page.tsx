'use client';

import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { applicationsApi } from '@/lib/api/applications';
import StatusBadge from '@/components/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select, Textarea, Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { format } from 'date-fns';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  Play,
  Pause,
  RotateCcw,
  ExternalLink,
  Save,
  ShieldCheck,
} from 'lucide-react';

const STAGES = ['PREPARING', 'APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'REJECTED'];

export default function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [stage, setStage] = useState('PREPARING');
  const [notes, setNotes] = useState('');
  const [reminderAt, setReminderAt] = useState('');
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [confirmStart, setConfirmStart] = useState(false);

  const { data: app, isLoading } = useQuery({
    queryKey: ['application', id],
    queryFn: () => applicationsApi.getApplication(id),
  });

  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['application-events', id],
    queryFn: () => applicationsApi.getEvents(id),
    enabled: !!app,
  });

  useEffect(() => {
    if (app) {
      setStage((app.stage || 'PREPARING').toUpperCase());
      setNotes(app.notes || '');
      setReminderAt(app.reminder_at ? new Date(app.reminder_at).toISOString().slice(0, 16) : '');
    }
  }, [app]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['application', id] });
    queryClient.invalidateQueries({ queryKey: ['application-events', id] });
    queryClient.invalidateQueries({ queryKey: ['applications'] });
  };

  const approveMutation = useMutation({
    mutationFn: () => applicationsApi.approve(id),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Application approved', type: 'success' });
    },
    onError: (e: any) => toast({ title: 'Approve failed', description: e.response?.data?.detail, type: 'error' }),
  });

  const startMutation = useMutation({
    mutationFn: () => applicationsApi.start(id, confirmStart),
    onSuccess: () => {
      invalidate();
      setStartModalOpen(false);
      setConfirmStart(false);
      toast({ title: 'Automated submission started', type: 'success' });
    },
    onError: (e: any) => toast({ title: 'Could not start submission', description: e.response?.data?.detail, type: 'error' }),
  });

  const pauseMutation = useMutation({
    mutationFn: () => applicationsApi.pause(id),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Application paused', type: 'info' });
    },
  });

  const resumeMutation = useMutation({
    mutationFn: () => applicationsApi.resume(id),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Application resumed', type: 'success' });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => applicationsApi.cancel(id),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Application cancelled', type: 'info' });
    },
  });

  const patchMutation = useMutation({
    mutationFn: () =>
      applicationsApi.updateApplication(id, {
        stage,
        notes,
        reminder_at: reminderAt ? new Date(reminderAt).toISOString() : null,
      }),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Details saved', type: 'success' });
    },
    onError: () => toast({ title: 'Failed to save changes', type: 'error' }),
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!app) {
    return (
      <div className="text-center py-20 space-y-3">
        <p className="text-[var(--text-secondary)]">Application not found.</p>
        <Link href="/applications">
          <Button variant="secondary">Back to Applications</Button>
        </Link>
      </div>
    );
  }

  const canApprove = ['REVIEW_REQUIRED', 'PREPARING', 'PAUSED'].includes(app.status);
  const canStart = !['SUBMITTED', 'CONFIRMED', 'CANCELLED', 'APPLICATION_STARTED'].includes(app.status);
  const canPause = !['PAUSED', 'CANCELLED', 'CONFIRMED', 'SUBMITTED'].includes(app.status);
  const canResume = app.status === 'PAUSED';
  const canCancel = !['CONFIRMED', 'CANCELLED', 'SUBMITTED'].includes(app.status);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Link href="/applications" className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back to Applications
      </Link>

      {/* Header */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={app.status} />
                <StatusBadge status={app.stage} />
              </div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                {app.job?.title || 'Application Detail'}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {app.job?.company || 'Company'} · {app.job?.location || 'Remote'}
              </p>
              <p className="text-xs font-mono text-[var(--text-muted)]">ID: {app.id}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canApprove && (
                <Button size="sm" variant="success" onClick={() => approveMutation.mutate()} loading={approveMutation.isPending} icon={<CheckCircle className="h-3.5 w-3.5" />}>
                  Approve
                </Button>
              )}
              {canStart && (
                <Button size="sm" onClick={() => setStartModalOpen(true)} icon={<Play className="h-3.5 w-3.5" />}>
                  Start Auto-Apply
                </Button>
              )}
              {canPause && (
                <Button size="sm" variant="secondary" onClick={() => pauseMutation.mutate()} loading={pauseMutation.isPending} icon={<Pause className="h-3.5 w-3.5" />}>
                  Pause
                </Button>
              )}
              {canResume && (
                <Button size="sm" variant="secondary" onClick={() => resumeMutation.mutate()} loading={resumeMutation.isPending} icon={<RotateCcw className="h-3.5 w-3.5" />}>
                  Resume
                </Button>
              )}
              {canCancel && (
                <Button size="sm" variant="danger" onClick={() => cancelMutation.mutate()} loading={cancelMutation.isPending} icon={<XCircle className="h-3.5 w-3.5" />}>
                  Cancel
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
            <div>
              <p className="text-[var(--text-muted)]">Created</p>
              <p className="font-medium mt-0.5">{format(new Date(app.created_at), 'MMM d, yyyy h:mm a')}</p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Updated</p>
              <p className="font-medium mt-0.5">{format(new Date(app.updated_at), 'MMM d, yyyy h:mm a')}</p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Match Score</p>
              <p className="font-semibold text-emerald-400 mt-0.5">{app.match_score != null ? `${app.match_score}%` : '—'}</p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Job Posting</p>
              <Link href={`/jobs/${app.job_id}`} className="text-indigo-400 hover:underline inline-flex items-center gap-1 mt-0.5">
                View Job <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stage, Notes & Reminder */}
      <Card>
        <CardHeader>
          <CardTitle>Pipeline Stage, Notes &amp; Reminder</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select label="Pipeline Stage" value={stage} onChange={(e) => setStage(e.target.value)}>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Input
              label="Follow-up Reminder"
              type="datetime-local"
              value={reminderAt}
              onChange={(e) => setReminderAt(e.target.value)}
            />
          </div>
          <Textarea
            label="Notes"
            placeholder="Track recruiter name, interview topics, or referral context..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button size="sm" onClick={() => patchMutation.mutate()} loading={patchMutation.isPending} icon={<Save className="h-3.5 w-3.5" />}>
            Save Notes &amp; Stage
          </Button>
        </CardContent>
      </Card>

      {/* Submission Evidence */}
      {app.evidence && app.evidence.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Submission Evidence</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {app.evidence.map((ev) => (
              <div key={ev.id} className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs space-y-1">
                <p className="font-semibold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" /> Confirmed at {format(new Date(ev.timestamp), 'MMM d, yyyy h:mm a')}
                </p>
                <p className="font-mono break-all text-[var(--text-secondary)]">{ev.url}</p>
                {ev.confirmation_text && <p className="text-[var(--text-primary)]">{ev.confirmation_text}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Application Timeline ({events.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {eventsLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : events.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No events recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {events.map((ev, i) => (
                <div key={ev.id} className="flex items-start gap-3">
                  <div className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${i === 0 ? 'bg-indigo-400' : 'bg-zinc-500'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        {ev.previous_state ? `${ev.previous_state} → ` : ''}
                        <span className="text-indigo-400">{ev.new_state}</span>
                      </p>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                        {format(new Date(ev.timestamp), 'MMM d, h:mm a')}
                      </span>
                    </div>
                    {ev.reason && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ev.reason}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Start Confirmation Modal */}
      <Modal
        open={startModalOpen}
        onClose={() => {
          setStartModalOpen(false);
          setConfirmStart(false);
        }}
        title="Authorize Automated External Submission"
        description={app.job ? `${app.job.title} at ${app.job.company}` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setStartModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!confirmStart}
              loading={startMutation.isPending}
              onClick={() => startMutation.mutate()}
            >
              Confirm &amp; Launch Worker
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            This will dispatch the application to the Playwright browser worker (`browser.application` queue).
          </p>
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmStart}
              onChange={(e) => setConfirmStart(e.target.checked)}
              className="mt-0.5 accent-indigo-600"
            />
            <span>I authorize submitting this application externally with my profile and resume.</span>
          </label>
        </div>
      </Modal>
    </div>
  );
}
