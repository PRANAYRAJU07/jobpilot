'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { gmailApi, notificationsApi } from '@/lib/api/sources';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { Mail, CheckCircle2, AlertCircle, ExternalLink, RefreshCw, LogOut, Inbox, ShieldCheck, ArrowRight } from 'lucide-react';
import { format } from 'date-fns';
import { useSearchParams } from 'next/navigation';
import { useEffect, Suspense } from 'react';

function GmailPageInner() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const connected = searchParams.get('connected');
  const error = searchParams.get('error');

  useEffect(() => {
    if (connected === 'true') {
      queryClient.invalidateQueries({ queryKey: ['gmail-connection'] });
      queryClient.invalidateQueries({ queryKey: ['gmail-emails'] });
    }
  }, [connected, queryClient]);

  const { data: connection, isLoading } = useQuery({ queryKey: ['gmail-connection'], queryFn: gmailApi.getConnection });
  const { data: prefs } = useQuery({ queryKey: ['notification-preferences'], queryFn: notificationsApi.getPreferences });
  const { data: authUrlData, isLoading: authLoading } = useQuery({
    queryKey: ['gmail-auth-url'],
    queryFn: gmailApi.getAuthUrl,
    enabled: !connection,
    retry: false,
  });
  const { data: emails = [] } = useQuery({
    queryKey: ['gmail-emails'],
    queryFn: () => gmailApi.getEmails(),
    enabled: !!connection,
  });

  const syncMutation = useMutation({
    mutationFn: gmailApi.syncNow,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['gmail-connection'] });
      queryClient.invalidateQueries({ queryKey: ['gmail-emails'] });
      queryClient.invalidateQueries({ queryKey: ['gmail-interviews'] });
      queryClient.invalidateQueries({ queryKey: ['gmail-assessments'] });
      toast({ title: 'Gmail synchronized', description: `Processed ${res.synced_count ?? 0} email(s).`, type: 'success' });
    },
    onError: (err: any) => toast({ title: 'Sync failed', description: err.response?.data?.detail, type: 'error' }),
  });

  const disconnectMutation = useMutation({
    mutationFn: gmailApi.disconnect,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gmail-connection'] });
      queryClient.invalidateQueries({ queryKey: ['gmail-emails'] });
      toast({ title: 'Gmail disconnected', type: 'info' });
    },
  });

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Inbox Intelligence</span>
        <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Gmail Integration</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Two independent features: receive job alerts at any Gmail ID, or link your Gmail inbox (`gmail.readonly`) to track recruiter replies.
        </p>
      </div>

      {/* Per-account outbound notification email notice */}
      <Card className="glass-float p-5 flex flex-wrap items-center justify-between gap-4 border border-[#7657FF]/35">
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-bold text-[var(--text-primary)]">Outbound Notification Email: {prefs?.alert_email || prefs?.user_login_email || 'Not configured'}</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Receiving job alerts does <strong>not</strong> require Google OAuth approval — any user/friend can set their own Gmail ID in Notification Settings.
          </p>
        </div>
        <Link href="/settings/notifications">
          <Button variant="brutal" size="sm" icon={<ArrowRight className="h-3.5 w-3.5" />}>Change Alert Email</Button>
        </Link>
      </Card>

      {error && (
        <Card className="p-4 border-red-500/35 bg-red-500/10 text-sm text-red-300">
          <strong>Authorization error:</strong> {decodeURIComponent(error)}
        </Card>
      )}

      {connected === 'true' && (
        <Card className="p-4 border-[#C5F36A]/50 bg-[#C5F36A]/10 text-sm text-[#C5F36A]">
          Gmail connected successfully! Initial email sync has been queued.
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#7657FF]" /> Gmail Read-Sync (OAuth 2.0)
          </CardTitle>
          <Badge variant={connection ? 'success' : 'warning'} dot>{connection ? 'Connected' : 'Disconnected'}</Badge>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4 w-3/4" /></div>
          ) : connection ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-6 w-6 text-[#C5F36A] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">{connection.email}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {connection.last_sync_at ? `Last synced ${format(new Date(connection.last_sync_at), 'MMM d, yyyy h:mm a')}` : 'Ready for initial sync'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" loading={syncMutation.isPending} onClick={() => syncMutation.mutate()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
                    Sync Now
                  </Button>
                  <Button size="sm" variant="danger" loading={disconnectMutation.isPending} onClick={() => disconnectMutation.mutate()} icon={<LogOut className="h-3.5 w-3.5" />}>
                    Disconnect
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <p className="text-xs text-[var(--text-muted)]">Tracked Emails</p>
                  <p className="text-xl font-bold mt-1 tabular-nums">{emails.length}</p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <p className="text-xs text-[var(--text-muted)]">History Cursor</p>
                  <p className="text-sm font-mono mt-1.5 truncate">{connection.history_id || 'Pending'}</p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between col-span-2 sm:col-span-1">
                  <Link href="/emails" className="text-xs font-medium text-[#4C8DFF] hover:underline inline-flex items-center gap-1.5">
                    <Inbox className="h-3.5 w-3.5" /> Open Inbox
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">Gmail inbox sync not connected</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Authorize read-only access (`gmail.readonly`) to auto-detect interview invites and assessment deadlines. (Note: if your Google Cloud OAuth app is in Testing mode, add your friend&apos;s Gmail under Google Cloud Console → Test Users.)
                  </p>
                </div>
              </div>

              {authLoading ? (
                <Skeleton className="h-10 w-44" />
              ) : authUrlData?.url ? (
                <a href={authUrlData.url}>
                  <Button icon={<Mail className="h-4 w-4" />}>
                    Connect Gmail Inbox <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </a>
              ) : (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  Gmail OAuth is not configured on the backend (`GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET`).
                </div>
              )}

              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C5F36A]" />
                OAuth tokens are encrypted at rest with Fernet (`ENCRYPTION_KEY`).
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function GmailPage() {
  return (
    <Suspense fallback={<div className="max-w-3xl mx-auto p-6 text-sm text-[var(--text-secondary)]">Loading Gmail integration...</div>}>
      <GmailPageInner />
    </Suspense>
  );
}
