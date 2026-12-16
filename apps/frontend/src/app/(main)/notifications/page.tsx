'use client';

import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '@/lib/api/sources';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { Bell, CheckCheck, Check, Trash2, ExternalLink, Settings, Mail, Send, Sparkles } from 'lucide-react';
import { format } from 'date-fns';

const CATEGORIES = ['ALL', 'JOB_MATCH', 'INTERVIEW', 'ASSESSMENT', 'APPLICATION', 'SYSTEM'];

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [category, setCategory] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [alertEmailInput, setAlertEmailInput] = useState('');

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.getNotifications,
    refetchInterval: 30000,
  });

  const { data: prefs } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: notificationsApi.getPreferences,
  });

  useEffect(() => {
    if (prefs) {
      setAlertEmailInput(prefs.alert_email || prefs.user_login_email || '');
    }
  }, [prefs]);

  const saveEmailAndTestMutation = useMutation({
    mutationFn: async (sendTest: boolean) => {
      const clean = alertEmailInput.trim();
      const updated = await notificationsApi.updatePreferences({
        alert_email: clean,
        email_enabled: true,
      });
      if (sendTest) {
        const res = await notificationsApi.sendTestAlert();
        return { updated, res };
      }
      return { updated, res: null };
    },
    onSuccess: ({ updated, res }) => {
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      const emailStatus = res?.result?.channels?.email?.status;
      toast({
        title: res ? `Saved & Test Email: ${emailStatus || 'Processed'}` : 'Notification Gmail saved',
        description: `Job alerts for this account now route to ${updated.alert_email}.`,
        type: emailStatus === 'FAILED' ? 'error' : 'success',
      });
    },
    onError: (err: any) =>
      toast({
        title: 'Could not update notification email',
        description: err.response?.data?.detail || 'Enter a valid email address.',
        type: 'error',
      }),
  });

  const markAllMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({ title: 'All notifications marked as read', type: 'success' });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.deleteNotification(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast({ title: 'Notification removed', type: 'info' });
    },
  });

  const unread = useMemo(() => notifications.filter((n) => !n.read), [notifications]);
  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (unreadOnly && n.read) return false;
      if (category !== 'ALL' && !(n.category || '').toUpperCase().includes(category)) return false;
      return true;
    });
  }, [notifications, unreadOnly, category]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Alert Stream</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Notification Center</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {unread.length} unread of {notifications.length} total alerts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/settings/notifications">
            <Button variant="secondary" size="sm" icon={<Settings className="h-3.5 w-3.5" />}>
              Full Preferences
            </Button>
          </Link>
          {unread.length > 0 && (
            <Button
              size="sm"
              variant="brutal"
              loading={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
              icon={<CheckCheck className="h-3.5 w-3.5" />}
            >
              Mark all read
            </Button>
          )}
        </div>
      </div>

      {/* Per-Account Notification Email Routing Card */}
      <Card className="glass-float p-5 space-y-3 border border-[#7657FF]/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl clay-badge flex items-center justify-center text-[#C5F36A]">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Personal Notification Email (Multi-Account)</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Every logged-in account routes its own matched job alerts here. Friends can enter their own Gmail ID independently.
              </p>
            </div>
          </div>
          <Badge variant={prefs?.smtp_configured ? 'success' : 'warning'}>
            <Sparkles className="h-3 w-3" /> {prefs?.smtp_configured ? 'SMTP Ready' : 'SMTP Pending'}
          </Badge>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveEmailAndTestMutation.mutate(false);
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-6">
            <Input
              label="Receive Job Alerts At (Gmail / Email)"
              type="email"
              placeholder="friend@gmail.com"
              value={alertEmailInput}
              onChange={(e) => setAlertEmailInput(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" variant="secondary" className="w-full" loading={saveEmailAndTestMutation.isPending}>
              Save Email
            </Button>
          </div>
          <div className="sm:col-span-3">
            <Button
              type="button"
              variant="brutal"
              className="w-full"
              loading={saveEmailAndTestMutation.isPending}
              onClick={() => saveEmailAndTestMutation.mutate(true)}
              icon={<Send className="h-3.5 w-3.5" />}
            >
              Save &amp; Test
            </Button>
          </div>
        </form>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                category === cat
                  ? 'bg-[#7657FF] text-white border-[#7657FF]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} className="accent-[#7657FF]" />
          Unread only
        </label>
      </div>

      {/* Notifications List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={unreadOnly ? 'No unread notifications' : 'You are all caught up!'}
          description="Real-time job matches, interview detections, and application updates appear here."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => {
            const applyUrl = n.payload?.apply_url as string | undefined;
            const priorityVariant = n.priority === 'CRITICAL' ? 'danger' : n.priority === 'HIGH' ? 'warning' : 'info';

            return (
              <Card
                key={n.id}
                className={`p-4 transition-opacity overflow-hidden ${n.read ? 'opacity-70' : 'border-l-4 border-l-[#C5F36A]'}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {!n.read && <span className="w-2 h-2 rounded-full bg-[#C5F36A] shrink-0" />}
                      <h3 className="text-sm font-bold text-[var(--text-primary)] break-words">{n.title}</h3>
                      <Badge variant={priorityVariant}>{n.priority}</Badge>
                      <Badge variant="neutral">{n.category}</Badge>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line break-words [overflow-wrap:anywhere]">
                      {n.body}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[var(--text-muted)]">
                      <span className="font-mono">{n.created_at ? format(new Date(n.created_at), 'MMM d, yyyy h:mm a') : ''}</span>
                      {n.job_id && (
                        <Link href={`/jobs/${n.job_id}`} className="text-[#4C8DFF] hover:underline">
                          View Job
                        </Link>
                      )}
                      {applyUrl && (
                        <a href={applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#C5F36A] hover:underline break-all">
                          Apply Link <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    {!n.read && (
                      <Button size="xs" variant="secondary" onClick={() => markReadMutation.mutate(n.id)} loading={markReadMutation.isPending} icon={<Check className="h-3.5 w-3.5" />}>
                        Mark read
                      </Button>
                    )}
                    <Button size="xs" variant="ghost" aria-label="Delete notification" onClick={() => deleteMutation.mutate(n.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-red-400" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
