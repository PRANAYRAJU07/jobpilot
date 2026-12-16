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
import { ClipboardList, ExternalLink, CheckCircle2, Mail, ArrowRight } from 'lucide-react';
import { format } from 'date-fns';

export default function AssessmentsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: connection } = useQuery({ queryKey: ['gmail-connection'], queryFn: gmailApi.getConnection });
  const { data: assessments = [], isLoading } = useQuery({
    queryKey: ['gmail-assessments'],
    queryFn: gmailApi.getAssessments,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => gmailApi.updateAssessmentStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gmail-assessments'] });
      toast({ title: 'Assessment updated', type: 'success' });
    },
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Challenges</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Assessments</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Coding challenges, online tests, and submission deadlines extracted from your inbox.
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
      ) : assessments.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title={connection ? 'No assessments detected yet' : 'Connect Gmail to track assessments'}
          description={
            connection
              ? 'Online coding assessments (HackerRank, Codility, etc.) received in your inbox will show up here with deadlines.'
              : 'Connect your Gmail account to track HackerRank, Codility, and take-home assessment invitations automatically.'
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
          {assessments.map((a) => (
            <Card key={a.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {a.platform || 'Online Assessment'} {a.company ? `— ${a.company}` : ''}
                  </h3>
                  <StatusBadge status={a.status} />
                </div>
                {a.job_title && <p className="text-xs text-[var(--text-secondary)]">{a.job_title}</p>}
                {a.instructions_summary && <p className="text-xs text-[var(--text-muted)]">{a.instructions_summary}</p>}
                <p className="text-xs text-amber-400">
                  {a.deadline
                    ? `Deadline: ${format(new Date(a.deadline), 'MMM d, yyyy h:mm a')}`
                    : `Detected ${format(new Date(a.created_at), 'MMM d, yyyy')}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.url && (
                  <a href={a.url} target="_blank" rel="noopener noreferrer">
                    <Button size="xs" icon={<ExternalLink className="h-3.5 w-3.5" />}>
                      Open Test
                    </Button>
                  </a>
                )}
                {a.status !== 'COMPLETED' && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => updateMutation.mutate({ id: a.id, status: 'COMPLETED' })}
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
