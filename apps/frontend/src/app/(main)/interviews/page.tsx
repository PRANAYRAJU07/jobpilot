'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { gmailApi } from '@/lib/api/sources';
import StatusBadge from '@/components/StatusBadge';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { CalendarCheck, ExternalLink, CheckCircle2, Mail, ArrowRight } from 'lucide-react';
import { format } from 'date-fns';

export default function InterviewsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: connection } = useQuery({ queryKey: ['gmail-connection'], queryFn: gmailApi.getConnection });
  const { data: interviews = [], isLoading } = useQuery({
    queryKey: ['gmail-interviews'],
    queryFn: gmailApi.getInterviews,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => gmailApi.updateInterviewStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gmail-interviews'] });
      toast({ title: 'Interview updated', type: 'success' });
    },
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Schedule</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Interviews</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Email-derived interview invitations, meeting links, and preparation status.
          </p>
        </div>
        {!connection && (
          <Link href="/gmail">
            <Button size="sm" icon={<Mail className="h-3.5 w-3.5" />}>
              Connect Gmail
            </Button>
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : interviews.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="h-6 w-6" />}
          title={connection ? 'No interviews detected yet' : 'Connect Gmail to detect interviews'}
          description={
            connection
              ? 'When recruiters send interview invitations to your synced inbox, they will appear here automatically.'
              : 'Connect your Gmail account so JobPilot can parse interview schedules and meeting URLs from recruiter emails.'
          }
          action={
            <Link href={connection ? '/emails' : '/gmail'}>
              <Button icon={<ArrowRight className="h-4 w-4" />}>
                {connection ? 'Check Tracked Emails' : 'Connect Gmail'}
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {interviews.map((iv) => (
            <Card key={iv.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{iv.title}</h3>
                  <StatusBadge status={iv.status} />
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {iv.company || 'Company'} {iv.job_title ? `· ${iv.job_title}` : ''} {iv.platform ? `· ${iv.platform}` : ''}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {iv.scheduled_at
                    ? `Scheduled: ${format(new Date(iv.scheduled_at), 'MMM d, yyyy h:mm a')} ${iv.timezone || ''}`
                    : `Detected ${format(new Date(iv.created_at), 'MMM d, yyyy')}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {iv.meeting_url && (
                  <a href={iv.meeting_url} target="_blank" rel="noopener noreferrer">
                    <Button size="xs" icon={<ExternalLink className="h-3.5 w-3.5" />}>
                      Join Meeting
                    </Button>
                  </a>
                )}
                {iv.status !== 'COMPLETED' && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => updateMutation.mutate({ id: iv.id, status: 'COMPLETED' })}
                    icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Mark Completed
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
