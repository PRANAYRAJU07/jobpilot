'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  Search,
  Send,
  Sparkles,
  CheckCircle2,
  Clock,
  MessageSquare,
  ExternalLink,
  Trash2,
  Loader2,
  Kanban,
  UserPlus,
  Copy,
} from 'lucide-react';
import { networkApi, EmployeeContact, OutreachItem } from '@/lib/api/network';
import { companiesApi, CompanyItem } from '@/lib/api/companies';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { ReferralComposerModal } from '@/components/network/ReferralComposerModal';

const STAGES = [
  'DISCOVERED',
  'SAVED',
  'DRAFTED',
  'READY_TO_SEND',
  'SENT',
  'REPLIED',
  'REFERRAL_RECEIVED',
  'FOLLOW_UP_DUE',
  'CLOSED',
];

const DEPARTMENTS = [
  'ALL',
  'Engineering',
  'AI / ML',
  'Data Science',
  'Product',
  'Talent Acquisition',
  'Human Resources',
  'Recruiting',
  'Research',
  'Management',
];

export default function NetworkPilotPage() {
  const { toast } = useToast();
  const [view, setView] = useState<'discover' | 'crm'>('discover');
  const [stats, setStats] = useState<any>(null);
  const [employees, setEmployees] = useState<EmployeeContact[]>([]);
  const [outreaches, setOutreaches] = useState<OutreachItem[]>([]);
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [composerEmp, setComposerEmp] = useState<EmployeeContact | null>(null);

  // Add manual contact modal/form
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('Stripe');
  const [newTitle, setNewTitle] = useState('');
  const [newDept, setNewDept] = useState('Engineering');
  const [newProfileUrl, setNewProfileUrl] = useState('');
  const [newEmail, setNewEmail] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, empRes, outRes, compRes] = await Promise.all([
        networkApi.getDashboard(),
        networkApi.searchEmployees({
          q: q.trim() || undefined,
          company: companyFilter.trim() || undefined,
          department: deptFilter !== 'ALL' ? deptFilter : undefined,
          limit: 40,
        }),
        networkApi.listOutreach(),
        companiesApi.list({ status: 'ACTIVE', limit: 30 }),
      ]);
      setStats(dash.stats);
      setEmployees(empRes.employees || []);
      setOutreaches(outRes.outreaches || []);
      setCompanies(compRes.companies || []);
    } catch (e: any) {
      toast({ title: 'NetworkPilot load error', description: e?.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [q, companyFilter, deptFilter, toast]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleStageChange = async (id: string, nextStatus: string) => {
    try {
      await networkApi.updateOutreach(id, { status: nextStatus });
      toast({ title: `Moved to ${nextStatus.replace(/_/g, ' ')}`, type: 'success' });
      loadData();
    } catch (e: any) {
      toast({ title: 'Stage update failed', description: e?.response?.data?.detail || e?.message, type: 'error' });
    }
  };

  const handleDeleteOutreach = async (id: string) => {
    try {
      await networkApi.deleteOutreach(id);
      toast({ title: 'Outreach removed', type: 'info' });
      loadData();
    } catch (e: any) {
      toast({ title: 'Delete failed', description: e?.message, type: 'error' });
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCompany.trim()) return;
    try {
      await networkApi.addEmployee({
        company_name: newCompany.trim(),
        full_name: newName.trim(),
        job_title: newTitle.trim() || undefined,
        department: newDept,
        profile_url: newProfileUrl.trim() || undefined,
        public_contact_email: newEmail.trim() || undefined,
      });
      toast({ title: 'Contact saved to NetworkPilot', type: 'success' });
      setShowAdd(false);
      setNewName('');
      setNewTitle('');
      setNewProfileUrl('');
      setNewEmail('');
      loadData();
    } catch (err: any) {
      toast({ title: 'Failed to save contact', description: err?.response?.data?.detail || err?.message, type: 'error' });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-lime)]/15 border border-[var(--accent-lime)]/30 text-[11px] font-bold uppercase tracking-widest text-[var(--accent-lime)] mb-3">
            <Sparkles className="h-3.5 w-3.5" />
            NetworkPilot · Referral Intelligence &amp; Outreach CRM
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            NetworkPilot
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl">
            Discover publicly listed engineers, recruiters &amp; hiring managers, see why they match your target roles, compose tailored outreach, and track every referral stage.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={view === 'discover' ? 'primary' : 'outline'}
            onClick={() => setView('discover')}
            icon={<Users className="h-4 w-4" />}
          >
            Employee Discovery ({employees.length})
          </Button>
          <Button
            variant={view === 'crm' ? 'primary' : 'outline'}
            onClick={() => setView('crm')}
            icon={<Kanban className="h-4 w-4" />}
          >
            Referral Pipeline ({outreaches.length})
          </Button>
          <Button variant="outline" onClick={() => setShowAdd((v) => !v)} icon={<UserPlus className="h-4 w-4" />}>
            Add Contact
          </Button>
        </div>
      </div>

      {/* Metrics Strip */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Tracked Contacts', val: stats.saved_employees, color: 'text-[var(--text-primary)]' },
            { label: 'Relevant Matches', val: stats.relevant_contacts, color: 'text-[var(--accent-violet)]' },
            { label: 'Drafts Saved', val: stats.drafted_messages, color: 'text-[var(--accent-blue)]' },
            { label: 'Messages Sent', val: stats.messages_sent, color: 'text-[var(--accent-lime)]' },
            { label: 'Replies', val: stats.responses_received, color: 'text-emerald-400' },
            { label: 'Referrals Got', val: stats.referrals_received, color: 'text-[var(--accent-lime)]' },
            { label: 'Follow-ups Due', val: stats.follow_ups_due, color: 'text-amber-400' },
          ].map((m) => (
            <div key={m.label} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4">
              <span className="text-[11px] text-[var(--text-muted)] block">{m.label}</span>
              <span className={`text-2xl font-bold mt-1 block ${m.color}`}>{m.val}</span>
            </div>
          ))}
        </div>
      )}

      {/* Manual Contact Drawer */}
      {showAdd && (
        <form onSubmit={handleAddContact} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-violet)]/40 p-5 space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Add Personal / Professional Contact</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input type="text" required placeholder="Full Name *" value={newName} onChange={(e) => setNewName(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]" />
            <input type="text" required placeholder="Company Name *" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]" />
            <input type="text" placeholder="Job Title (e.g. ML Engineer)" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]" />
            <select value={newDept} onChange={(e) => setNewDept(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]">
              {DEPARTMENTS.filter((d) => d !== 'ALL').map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input type="url" placeholder="Public LinkedIn / GitHub URL" value={newProfileUrl} onChange={(e) => setNewProfileUrl(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]" />
            <input type="email" placeholder="Verified Email (optional)" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit">Save Contact</Button>
          </div>
        </form>
      )}

      {view === 'discover' ? (
        <div className="space-y-4">
          {/* Search & Department Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search employees by name, role, title, or team..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <input
              type="text"
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              placeholder="Filter company (e.g. Stripe)"
              className="md:w-56 px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="md:w-52 px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            >
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d === 'ALL' ? 'All Departments' : d}</option>)}
            </select>
          </div>

          {companies.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Explore Companies:</span>
              {companies.slice(0, 8).map((c) => (
                <Link
                  key={c.id}
                  href={`/companies/${c.slug}`}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16 text-[var(--text-muted)] gap-2 text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-violet)]" />
              Searching contacts &amp; scoring relevance...
            </div>
          ) : employees.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-12 text-center space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">No matching employees discovered yet.</p>
              <Link href="/companies" className="text-xs font-semibold text-[var(--accent-violet)] underline">
                Open a company profile to import public GitHub org members or add contacts
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {employees.map((emp) => (
                <div key={emp.id} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {emp.photo_url ? (
                          <img src={emp.photo_url} alt={emp.full_name} className="h-10 w-10 rounded-full object-cover" />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-[var(--accent-violet)]/20 flex items-center justify-center font-bold text-xs text-[var(--accent-violet)]">
                            {emp.full_name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-[var(--text-primary)] truncate">{emp.full_name}</h4>
                          <p className="text-xs text-[var(--accent-blue)] font-medium truncate">{emp.company_name}</p>
                        </div>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-lime)]/15 text-[var(--accent-lime)]">
                        {emp.relevance_score}%
                      </span>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{emp.job_title || emp.department}</p>

                    <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] text-[11px] text-[var(--text-secondary)] space-y-1">
                      {emp.relevance_reasons.slice(0, 2).map((r, i) => <p key={i}>• {r}</p>)}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px] text-[var(--text-muted)]">
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)]">{emp.department || 'Engineering'}</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)]">{emp.profile_status.replace(/_/g, ' ')}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                    {emp.profile_url ? (
                      <a href={emp.profile_url} target="_blank" rel="noopener noreferrer" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1">
                        Profile <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : <span />}
                    <Button size="sm" onClick={() => setComposerEmp(emp)} icon={<Send className="h-3.5 w-3.5" />}>
                      Request Referral
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* 9-Stage Referral Kanban & Activity CRM */
        <div className="space-y-4">
          {outreaches.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-12 text-center space-y-2">
              <p className="text-sm text-[var(--text-secondary)]">Your Referral Outreach CRM is empty.</p>
              <p className="text-xs text-[var(--text-muted)]">Select any discovered employee and click &ldquo;Request Referral&rdquo; to save drafts or send outreach.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {outreaches.map((o) => (
                <div key={o.id} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-base text-[var(--text-primary)]">
                        {o.employee?.full_name || 'Contact'} · {o.employee?.company_name}
                      </h4>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {o.job ? `Target: ${o.job.title}` : o.subject || 'Networking Outreach'}
                      </p>
                    </div>
                    <select
                      value={o.status}
                      onChange={(e) => handleStageChange(o.id, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--accent-lime)]"
                    >
                      {STAGES.map((st) => <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>)}
                    </select>
                  </div>

                  {o.message_body && (
                    <div className="p-3 rounded-xl bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] whitespace-pre-wrap max-h-28 overflow-y-auto">
                      {o.message_body}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      {o.sent_at ? <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-lime)]" /> : <Clock className="h-3.5 w-3.5" />}
                      Channel: {o.channel} {o.delivery_status ? `· ${o.delivery_status}` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      {o.message_body && (
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(o.message_body || '');
                            toast({ title: 'Message copied', type: 'success' });
                          }}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteOutreach(o.id)}
                        className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>

                  {o.events && o.events.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                      {o.events.slice(0, 3).map((ev) => (
                        <p key={ev.id} className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                          <MessageSquare className="h-3 w-3 shrink-0" />
                          <span>{ev.new_status.replace(/_/g, ' ')}: {ev.note}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {composerEmp && (
        <ReferralComposerModal
          employee={composerEmp}
          onClose={() => setComposerEmp(null)}
          onSaved={() => {
            setComposerEmp(null);
            loadData();
          }}
        />
      )}
    </div>
  );
}
