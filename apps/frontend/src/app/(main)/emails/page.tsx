'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { gmailApi } from '@/lib/api/sources';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { Inbox, Mail, RefreshCw, ArrowRight } from 'lucide-react';
import { format } from 'date-fns';

const CLASSIFICATIONS = [
  'ALL',
  'APPLICATION_CONFIRMATION',
  'INTERVIEW',
  'ASSESSMENT',
  'OFFER',
  'ACTION_REQUIRED',
  'REJECTION',
];

export default function EmailsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [filter, setFilter] = useState('ALL');

  const { data: connection } = useQuery({ queryKey: ['gmail-connection'], queryFn: gmailApi.getConnection });
  const { data: emails = [], isLoading } = useQuery({
    queryKey: ['gmail-emails', filter],
    queryFn: () => gmailApi.getEmails(filter),
    enabled: !!connection,
  });

  const syncMutation = useMutation({
    mutationFn: gmailApi.syncNow,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['gmail-emails'] });
      toast({ title: 'Synced inbox', description: `${res.synced_count ?? 0} new email(s) classified.`, type: 'success' });
    },
    onError: () => toast({ title: 'Sync failed', type: 'error' }),
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Classified Inbox</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Tracked Application Emails</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            AI-classified job confirmations, interview invitations, assessments &amp; recruiter updates.
          </p>
        </div>
        {connection ? (
          <Button size="sm" variant="secondary" loading={syncMutation.isPending} onClick={() => syncMutation.mutate()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Sync Inbox
          </Button>
        ) : (
          <Link href="/gmail">
            <Button size="sm" icon={<Mail className="h-3.5 w-3.5" />}>
              Connect Gmail
            </Button>
          </Link>
        )}
      </div>

      {connection && (
        <div className="flex flex-wrap gap-1.5">
          {CLASSIFICATIONS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setFilter(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                filter === c
                  ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/35'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {c.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      )}

      {!connection ? (
        <EmptyState
          icon={<Mail className="h-6 w-6" />}
          title="Connect Gmail to sync application emails"
          description="Once connected, JobPilot fetches and classifies job-related threads without simulating or fabricating messages."
          action={
            <Link href="/gmail">
              <Button icon={<ArrowRight className="h-4 w-4" />}>Connect Gmail</Button>
            </Link>
          }
        />
      ) : isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : emails.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title="No classified emails yet"
          description="Click Sync Inbox above to scan recent messages in your connected Gmail account."
          action={
            <Button variant="secondary" loading={syncMutation.isPending} onClick={() => syncMutation.mutate()}>
              Sync Inbox Now
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {emails.map((em) => (
            <Card key={em.id} className="p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Badge variant={em.classification === 'INTERVIEW' || em.classification === 'OFFER' ? 'success' : em.classification === 'REJECTION' ? 'danger' : 'purple'}>
                    {em.classification.replace(/_/g, ' ')}
                  </Badge>
                  <span className="text-xs text-[var(--text-muted)] truncate">{em.sender}</span>
                </div>
                <span className="text-xs text-[var(--text-muted)]">
                  {em.received_at ? format(new Date(em.received_at), 'MMM d, yyyy h:mm a') : ''}
                </span>
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{em.subject || '(No subject)'}</p>
              {em.snippet && <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{em.snippet}</p>}
              {em.application_id && (
                <div className="pt-1">
                  <Link href={`/applications/${em.application_id}`} className="text-xs text-indigo-400 hover:underline">
                    View Linked Application →
                  </Link>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
