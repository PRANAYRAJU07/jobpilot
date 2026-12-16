'use client';

import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sourcesApi } from '@/lib/api/sources';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { ArrowLeft, ShieldAlert, Play, Pause, AlertOctagon } from 'lucide-react';

export default function AutomationSettingsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: status, isLoading } = useQuery({
    queryKey: ['automation-status'],
    queryFn: sourcesApi.getAutomationStatus,
  });

  const controlMutation = useMutation({
    mutationFn: (action: string) => sourcesApi.controlAutomation(action),
    onSuccess: (next, action) => {
      queryClient.setQueryData(['automation-status'], next);
      toast({
        title: 'Automation state updated',
        description: `Executed ${action.replace(/_/g, ' ')}.`,
        type: action === 'emergency_reset' ? 'info' : 'success',
      });
    },
    onError: (err: any) => toast({ title: 'Command failed', description: err.response?.data?.detail, type: 'error' }),
  });

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <Link href="/settings" className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back to Settings
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Automation &amp; Safety Controls</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Live Redis-backed circuit breakers for background discovery and Playwright browser submissions.
        </p>
      </div>

      <Card className="border-indigo-500/30 bg-indigo-500/[0.06]">
        <CardContent className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--text-secondary)] space-y-1">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Explicit Authorization Enforced</p>
            <p>
              JobPilot never submits external job applications silently. Every automated Playwright run requires explicit user confirmation in the Apply modal or Approval workflow.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Live System Status */}
      <Card>
        <CardHeader>
          <CardTitle>Live Subsystem Status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <span className="text-sm font-medium">Scheduled Job Discovery (Celery Beat)</span>
            <Badge variant={status?.discovery_paused ? 'warning' : 'success'} dot>
              {status?.discovery_paused ? 'Paused' : 'Running'}
            </Badge>
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <span className="text-sm font-medium">Playwright Submission Queue (`browser.application`)</span>
            <Badge variant={status?.applications_paused ? 'danger' : 'success'} dot>
              {status?.applications_paused ? 'Halted' : 'Armed (Confirmation Required)'}
            </Badge>
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <span className="text-sm font-medium">User Daily Application Limit</span>
            <Badge variant="info">{status?.daily_application_limit ?? 10} / day</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Working Kill Switches */}
      <Card>
        <CardHeader>
          <CardTitle>Kill Switches</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {status?.discovery_paused ? 'Resume Job Discovery' : 'Pause All Discovery'}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Pause or resume Celery Beat scheduled source scans across all connectors.
              </p>
            </div>
            <Button
              size="sm"
              variant={status?.discovery_paused ? 'success' : 'secondary'}
              loading={controlMutation.isPending}
              onClick={() => controlMutation.mutate(status?.discovery_paused ? 'resume_discovery' : 'stop_discovery')}
              icon={status?.discovery_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            >
              {status?.discovery_paused ? 'Resume Discovery' : 'Pause Discovery'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {status?.applications_paused ? 'Arm Application Worker' : 'Halt Automated Applications'}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Blocks any new automated external submissions from entering the browser worker queue.
              </p>
            </div>
            <Button
              size="sm"
              variant={status?.applications_paused ? 'success' : 'danger'}
              loading={controlMutation.isPending}
              onClick={() => controlMutation.mutate(status?.applications_paused ? 'resume_applications' : 'stop_applications')}
              icon={status?.applications_paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            >
              {status?.applications_paused ? 'Arm Worker' : 'Halt Submissions'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/25">
            <div>
              <p className="text-sm font-medium text-red-300">Emergency Reset</p>
              <p className="text-xs text-red-200/80">
                Immediately pauses discovery + submissions and moves all in-flight applications to PAUSED.
              </p>
            </div>
            <Button
              size="sm"
              variant="danger"
              loading={controlMutation.isPending}
              onClick={() => controlMutation.mutate('emergency_reset')}
              icon={<AlertOctagon className="h-3.5 w-3.5" />}
            >
              Emergency Reset
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
