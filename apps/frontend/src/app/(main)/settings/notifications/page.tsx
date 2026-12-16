'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationsApi } from '@/lib/api/sources';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { ArrowLeft, Save, Send, Mail, MessageSquare, AlertTriangle, CheckCircle2, ExternalLink } from 'lucide-react';

export default function NotificationsSettingsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [testResult, setTestResult] = useState<any | null>(null);

  const { data: prefs, isLoading } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: notificationsApi.getPreferences,
  });

  const [form, setForm] = useState({
    alert_email: '',
    whatsapp_number: '',
    email_enabled: true,
    whatsapp_enabled: true,
    in_app_enabled: true,
    job_match_enabled: true,
    fresh_only_alerts: true,
    min_match_score_threshold: 60,
    application_updates_enabled: true,
    interview_enabled: true,
    assessment_enabled: true,
    action_required_enabled: true,
    daily_summary_enabled: false,
  });

  useEffect(() => {
    if (!prefs) return;
    setForm({
      alert_email: prefs.alert_email || prefs.user_login_email || '',
      whatsapp_number: prefs.whatsapp_number || '',
      email_enabled: prefs.email_enabled ?? true,
      whatsapp_enabled: prefs.whatsapp_enabled ?? true,
      in_app_enabled: prefs.in_app_enabled ?? true,
      job_match_enabled: prefs.job_match_enabled ?? true,
      fresh_only_alerts: prefs.fresh_only_alerts ?? true,
      min_match_score_threshold: prefs.min_match_score_threshold ?? 60,
      application_updates_enabled: prefs.application_updates_enabled ?? true,
      interview_enabled: prefs.interview_enabled ?? true,
      assessment_enabled: prefs.assessment_enabled ?? true,
      action_required_enabled: prefs.action_required_enabled ?? true,
      daily_summary_enabled: prefs.daily_summary_enabled ?? false,
    });
  }, [prefs]);

  const updateMutation = useMutation({
    mutationFn: () => notificationsApi.updatePreferences(form),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      toast({
        title: 'Notification preferences saved',
        description: `Email alerts for this account go to ${updated.alert_email}.`,
        type: 'success',
      });
    },
    onError: (err: any) =>
      toast({ title: 'Failed to save preferences', description: err.response?.data?.detail, type: 'error' }),
  });

  const testAlertMutation = useMutation({
    mutationFn: async () => {
      await notificationsApi.updatePreferences(form);
      return notificationsApi.sendTestAlert();
    },
    onSuccess: (data) => {
      setTestResult(data.result);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
      const waStatus = data.result?.channels?.whatsapp?.status;
      if (waStatus === 'FAILED') {
        toast({
          title: 'Email dispatched · WhatsApp failed',
          description: `Sent to ${data.result?.channels?.email?.recipient}. Check WhatsApp error details below.`,
          type: 'info',
        });
      } else {
        toast({ title: 'Test alert sent', type: 'success' });
      }
    },
    onError: (err: any) => toast({ title: 'Test alert failed', description: err.response?.data?.detail, type: 'error' }),
  });

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const emailChan = testResult?.channels?.email;
  const waChan = testResult?.channels?.whatsapp;
  const waDeepLink = waChan?.whatsapp_url;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <Link href="/settings" className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back to Settings
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Per-Account Alert Routing</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Notification Preferences</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Each account configures its own Gmail / email recipient and WhatsApp number independently.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" loading={testAlertMutation.isPending} onClick={() => testAlertMutation.mutate()} icon={<Send className="h-4 w-4" />}>
            Save &amp; Send Test Alert
          </Button>
          <Button variant="brutal" loading={updateMutation.isPending} onClick={() => updateMutation.mutate()} icon={<Save className="h-4 w-4" />}>
            Save Changes
          </Button>
        </div>
      </div>

      {testResult && (
        <Card className={waChan?.status === 'FAILED' ? 'border-amber-500/40 bg-amber-500/10' : 'border-[#C5F36A]/50 bg-[#C5F36A]/10'}>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm">
              {waChan?.status === 'FAILED' ? <AlertTriangle className="h-4 w-4 text-amber-400" /> : <CheckCircle2 className="h-4 w-4 text-[#C5F36A]" />}
              Test Alert Channel Report
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)]">In-App</p>
                <Badge variant={testResult.channels?.in_app ? 'success' : 'neutral'} className="mt-1">
                  {testResult.channels?.in_app ? 'DELIVERED' : 'SKIPPED'}
                </Badge>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)] truncate">Email ({emailChan?.recipient || 'Not set'})</p>
                <Badge variant={emailChan?.status === 'SENT' ? 'success' : emailChan?.status === 'FAILED' ? 'danger' : 'warning'} className="mt-1">
                  {emailChan?.status || 'SKIPPED'}
                </Badge>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)] truncate">WhatsApp ({waChan?.recipient || 'Not set'})</p>
                <Badge variant={waChan?.status === 'SENT' ? 'success' : waChan?.status === 'FAILED' ? 'danger' : 'warning'} className="mt-1">
                  {waChan?.status || 'SKIPPED'}
                </Badge>
              </div>
            </div>

            {waChan?.status === 'FAILED' && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 space-y-1">
                <p className="font-semibold">WhatsApp delivery failed ({waChan.provider || 'Provider'} {waChan.error_code ? `Error ${waChan.error_code}` : ''})</p>
                <p>{waChan.error}</p>
                {waChan.action_required && <p className="text-amber-300 pt-1">{waChan.action_required}</p>}
              </div>
            )}

            {waDeepLink && (
              <a href={waDeepLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#C5F36A] hover:underline">
                <ExternalLink className="h-3.5 w-3.5" /> Open formatted alert in WhatsApp Web
              </a>
            )}
          </CardContent>
        </Card>
      )}

      {/* Channels */}
      <Card>
        <CardHeader>
          <CardTitle>Direct Delivery Channels (Account-Specific)</CardTitle>
          <Badge variant="purple">Logged in: {prefs?.user_login_email || 'Active user'}</Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold"><Mail className="h-4 w-4 text-[#4C8DFF]" /> Email Job Alerts</span>
              <input type="checkbox" checked={form.email_enabled} onChange={(e) => setForm((f) => ({ ...f, email_enabled: e.target.checked }))} className="accent-[#7657FF] h-4 w-4" />
            </div>
            <Input
              label="Notification Gmail / Email ID"
              type="email"
              placeholder="your.friend@gmail.com"
              value={form.alert_email}
              onChange={(e) => setForm((f) => ({ ...f, alert_email: e.target.value }))}
              hint="Works for any Gmail or email address without needing OAuth whitelist."
            />
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold"><MessageSquare className="h-4 w-4 text-[#C5F36A]" /> WhatsApp Alerts</span>
              <input type="checkbox" checked={form.whatsapp_enabled} onChange={(e) => setForm((f) => ({ ...f, whatsapp_enabled: e.target.checked }))} className="accent-[#7657FF] h-4 w-4" />
            </div>
            <Input
              label="WhatsApp Number (E.164 format)"
              placeholder="+919876543210"
              value={form.whatsapp_number}
              onChange={(e) => setForm((f) => ({ ...f, whatsapp_number: e.target.value }))}
              hint="Requires active Twilio, Meta Cloud API, or CallMeBot credentials in .env."
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Trigger Rules &amp; Categories</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-[var(--text-secondary)]">Minimum Resume Match Threshold</span>
              <span className="font-bold text-[#C5F36A] tabular-nums">{form.min_match_score_threshold}%</span>
            </div>
            <input type="range" min={0} max={100} step={5} value={form.min_match_score_threshold} onChange={(e) => setForm((f) => ({ ...f, min_match_score_threshold: parseInt(e.target.value, 10) }))} className="w-full accent-[#7657FF] cursor-pointer" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {[
              { key: 'job_match_enabled', label: 'New High-Match Job Alerts' },
              { key: 'fresh_only_alerts', label: 'Fresh Jobs Only (≤72 hours)' },
              { key: 'application_updates_enabled', label: 'Application Status Updates' },
              { key: 'interview_enabled', label: 'Interview Invitations' },
              { key: 'assessment_enabled', label: 'Coding Assessment Deadlines' },
              { key: 'action_required_enabled', label: 'OTP / Captcha / Review Required' },
              { key: 'in_app_enabled', label: 'In-App Notification Center' },
              { key: 'daily_summary_enabled', label: 'Daily Summary Digest' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] cursor-pointer">
                <span className="text-xs font-medium text-[var(--text-primary)]">{item.label}</span>
                <input type="checkbox" checked={Boolean((form as any)[item.key])} onChange={(e) => setForm((f) => ({ ...f, [item.key]: e.target.checked }))} className="accent-[#7657FF] h-4 w-4" />
              </label>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
