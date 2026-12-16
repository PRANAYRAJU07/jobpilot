'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Sparkles,
  Copy,
  Check,
  Send,
  BookmarkPlus,
  ExternalLink,
  RefreshCw,
  Scissors,
  Wand2,
  Mail,
  AlertTriangle,
} from 'lucide-react';
import { networkApi, EmployeeContact } from '@/lib/api/network';
import type { Job } from '@/lib/api/jobs';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

const FORMAT_LABELS: Record<string, string> = {
  FORMAL_REFERRAL_EMAIL: '1. Formal Referral Email',
  FRIENDLY_REFERRAL_EMAIL: '2. Friendly Referral Email',
  LINKEDIN_CONNECTION_REQUEST: '3. LinkedIn Connection Request (<=300 chars)',
  SHORT_LINKEDIN_MESSAGE: '4. Short LinkedIn Message',
  TECHNICAL_NETWORKING_MESSAGE: '5. Technical Networking Message',
  RECRUITER_OUTREACH: '6. Recruiter Outreach',
  HIRING_MANAGER_OUTREACH: '7. Hiring Manager Outreach',
  FOLLOW_UP_MESSAGE: '8. Follow-up Message',
};

const TONES = ['PROFESSIONAL', 'FRIENDLY', 'CONCISE', 'CONFIDENT', 'CONVERSATIONAL'];

export function ReferralComposerModal({
  employee,
  jobs = [],
  initialJobId,
  onClose,
  onSaved,
}: {
  employee: EmployeeContact;
  jobs?: Job[];
  initialJobId?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { toast } = useToast();
  const [jobId, setJobId] = useState<string>(initialJobId || jobs[0]?.id || '');
  const [formatType, setFormatType] = useState<string>('FORMAL_REFERRAL_EMAIL');
  const [tone, setTone] = useState<string>('PROFESSIONAL');
  const [includeJobUrl, setIncludeJobUrl] = useState<boolean>(true);
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [recipientEmail, setRecipientEmail] = useState<string>(employee.public_contact_email || '');
  const [confirmSend, setConfirmSend] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const runCompose = async (action = 'generate') => {
    setLoading(true);
    try {
      const res = await networkApi.composeMessage({
        employee_id: employee.id,
        job_id: jobId || undefined,
        format_type: formatType,
        tone,
        include_job_url: includeJobUrl,
        action,
        existing_body: action === 'shorten' || action === 'improve' ? body : undefined,
      });
      setSubject(res.subject || '');
      setBody(res.body || '');
    } catch (e: any) {
      toast({ title: 'Composer error', description: e?.response?.data?.detail || e?.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runCompose('generate');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee.id, formatType, tone, jobId, includeJobUrl]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(subject ? `${subject}\n\n${body}` : body);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    toast({ title: 'Copied to clipboard', type: 'success' });
  };

  const handleSaveToTracker = async (status = 'DRAFTED', channel = 'LINKEDIN_COPY') => {
    setSending(true);
    try {
      const draft = await networkApi.saveDraft({
        employee_id: employee.id,
        job_id: jobId || undefined,
        format_type: formatType,
        tone,
        subject,
        body,
        include_job_url: includeJobUrl,
      });
      const outreach = await networkApi.createOutreach({
        employee_id: employee.id,
        job_id: jobId || undefined,
        draft_id: draft.id,
        status,
        channel,
        recipient_email: recipientEmail.trim() || undefined,
        subject,
        message_body: body,
      });
      onSaved?.();
      return outreach;
    } catch (e: any) {
      toast({
        title: e?.response?.status === 409 ? 'Already in CRM Tracker' : 'Failed to save outreach',
        description: e?.response?.data?.detail || e?.message,
        type: 'error',
      });
      return null;
    } finally {
      setSending(false);
    }
  };

  const handleSendEmail = async () => {
    if (!confirmSend) {
      toast({ title: 'Confirm Before Sending', description: 'Check the confirmation box before sending an email.', type: 'error' });
      return;
    }
    if (!recipientEmail.trim()) {
      toast({ title: 'Email Required', description: 'Enter a verified recipient email or copy the draft for LinkedIn.', type: 'error' });
      return;
    }
    setSending(true);
    try {
      const created = await handleSaveToTracker('READY_TO_SEND', 'SMTP');
      if (!created) return;
      const res = await networkApi.sendOutreach(created.id, {
        confirm_send: true,
        recipient_email: recipientEmail.trim(),
        subject,
        body,
      });
      toast({
        title: res.sent ? 'Outreach email sent!' : `Saved (${res.delivery_status})`,
        description: res.detail || 'Delivery recorded cleanly in NetworkPilot CRM.',
        type: res.sent ? 'success' : 'info',
      });
      onSaved?.();
    } catch (e: any) {
      toast({ title: 'Send error', description: e?.response?.data?.detail || e?.message, type: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-violet)]">
              <Sparkles className="h-3.5 w-3.5" />
              NetworkPilot AI Referral Composer
            </div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              Outreach to {employee.full_name} · {employee.company_name}
            </h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Message Format</label>
              <select
                value={formatType}
                onChange={(e) => setFormatType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              >
                {Object.entries(FORMAT_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              >
                {TONES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          {jobs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Target Vacancy</label>
                <select
                  value={jobId}
                  onChange={(e) => setJobId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <option value="">General Networking / Referral Inquiry</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>{j.title}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] pt-4 cursor-pointer">
                <input type="checkbox" checked={includeJobUrl} onChange={(e) => setIncludeJobUrl(e.target.checked)} />
                Include Direct Job URL
              </label>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[var(--text-muted)] block mb-1">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[var(--text-muted)]">Message (Grounded strictly in your profile &amp; resume)</label>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => runCompose('regenerate')} loading={loading} icon={<RefreshCw className="h-3 w-3" />}>
                  Regenerate
                </Button>
                <Button size="sm" variant="ghost" onClick={() => runCompose('shorten')} icon={<Scissors className="h-3 w-3" />}>
                  Shorten
                </Button>
                <Button size="sm" variant="ghost" onClick={() => runCompose('improve')} icon={<Wand2 className="h-3 w-3" />}>
                  Polish
                </Button>
              </div>
            </div>
            <textarea
              rows={7}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] leading-relaxed"
            />
            {formatType === 'LINKEDIN_CONNECTION_REQUEST' && (
              <p className="text-[11px] text-[var(--text-muted)] mt-1">{body.length} / 300 characters</p>
            )}
          </div>

          {/* Authorized Email or LinkedIn Fallback */}
          <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[var(--accent-blue)]" />
                Authorized Email Delivery (Optional — never guessed automatically)
              </span>
              {employee.profile_url && (
                <a
                  href={employee.profile_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[var(--accent-blue)] hover:underline"
                >
                  Open Public Profile <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder={employee.has_verified_email ? '' : 'No verified public email — enter user-verified email or copy draft for LinkedIn'}
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            />
            <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input type="checkbox" checked={confirmSend} onChange={(e) => setConfirmSend(e.target.checked)} className="mt-0.5" />
              <span>I explicitly confirm sending this message to the recipient above and verify my resume/profile details are accurate.</span>
            </label>
            {!employee.has_verified_email && (
              <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                Email addresses are never fabricated from name patterns. Use Copy Draft + LinkedIn Profile if no verified email exists.
              </p>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy} icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}>
              {copied ? 'Copied' : 'Copy Message'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleSaveToTracker('DRAFTED', 'LINKEDIN_COPY')} loading={sending} icon={<BookmarkPlus className="h-3.5 w-3.5" />}>
              Save to CRM
            </Button>
          </div>
          <Button onClick={handleSendEmail} loading={sending} icon={<Send className="h-4 w-4" />}>
            Confirm &amp; Send Email
          </Button>
        </div>
      </div>
    </div>
  );
}
