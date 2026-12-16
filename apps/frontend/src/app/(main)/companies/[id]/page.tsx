'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Building2,
  Briefcase,
  Users,
  Sparkles,
  BarChart3,
  Globe,
  ExternalLink,
  MapPin,
  Send,
  UserPlus,
  Loader2,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { companiesApi, CompanyDetailResponse } from '@/lib/api/companies';
import { networkApi, EmployeeContact } from '@/lib/api/network';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { ReferralComposerModal } from '@/components/network/ReferralComposerModal';

type TabKey = 'overview' | 'positions' | 'employees' | 'referrals' | 'insights';

export default function CompanyProfilePage() {
  const params = useParams();
  const slug = String(params?.id || '');
  const { toast } = useToast();

  const [detail, setDetail] = useState<CompanyDetailResponse | null>(null);
  const [employees, setEmployees] = useState<EmployeeContact[]>([]);
  const [tab, setTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);

  // Add user-provided contact form
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactTitle, setContactTitle] = useState('');
  const [contactDept, setContactDept] = useState('Engineering');
  const [contactUrl, setContactUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  // Composer Modal state
  const [composerEmployee, setComposerEmployee] = useState<EmployeeContact | null>(null);
  const [composerJobId, setComposerJobId] = useState<string | undefined>(undefined);

  const loadAll = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const data = await companiesApi.getDetail(slug);
      setDetail(data);
      const empRes = await networkApi.searchEmployees({ company: data.company.name, limit: 50 });
      setEmployees(empRes.employees || []);
    } catch (e: any) {
      toast({ title: 'Failed to load company intelligence', description: e?.response?.data?.detail || e?.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [slug, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleDiscoverGithub = async () => {
    if (!detail) return;
    setDiscovering(true);
    try {
      const res = await networkApi.discoverCompanyEmployees(detail.company.id, 12);
      toast({
        title: `Public directory check (${res.discovered || 0} new)`,
        description: res.note || res.reason || 'Completed public GitHub org lookup.',
        type: res.discovered > 0 ? 'success' : 'info',
      });
      await loadAll();
      setTab('employees');
    } catch (e: any) {
      toast({ title: 'Discovery failed', description: e?.response?.data?.detail || e?.message, type: 'error' });
    } finally {
      setDiscovering(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !contactName.trim()) return;
    try {
      await networkApi.addEmployee({
        company_name: detail.company.name,
        company_id: detail.company.id,
        full_name: contactName.trim(),
        job_title: contactTitle.trim() || undefined,
        department: contactDept,
        profile_url: contactUrl.trim() || undefined,
        public_contact_email: contactEmail.trim() || undefined,
      });
      toast({ title: 'Professional contact added', description: `${contactName} added to your private NetworkPilot directory.`, type: 'success' });
      setShowAddContact(false);
      setContactName('');
      setContactTitle('');
      setContactUrl('');
      setContactEmail('');
      loadAll();
    } catch (err: any) {
      toast({ title: 'Failed to add contact', description: err?.response?.data?.detail || err?.message, type: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-[var(--text-muted)] gap-2 text-sm">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-violet)]" />
        Loading Company Intelligence...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-[var(--text-secondary)]">Company not found.</p>
        <Link href="/companies" className="text-[var(--accent-violet)] text-sm font-semibold hover:underline">
          Back to Company Registry
        </Link>
      </div>
    );
  }

  const { company, open_jobs, insights } = detail;

  const tabs: Array<{ key: TabKey; label: string; icon: React.ElementType; badge?: number }> = [
    { key: 'overview', label: 'Company Overview', icon: Building2 },
    { key: 'positions', label: 'Open Positions', icon: Briefcase, badge: open_jobs.length },
    { key: 'employees', label: 'Employees', icon: Users, badge: employees.length },
    { key: 'referrals', label: 'Referral Opportunities', icon: Sparkles, badge: employees.filter((e) => e.relevance_score >= 55).length },
    { key: 'insights', label: 'Company Insights', icon: BarChart3 },
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
        <Link href="/companies" className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-3.5 w-3.5" />
          All Companies
        </Link>
        <span>/</span>
        <span className="text-[var(--text-primary)] font-medium">{company.name}</span>
      </div>

      {/* Company Hero Header */}
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold text-[var(--text-primary)]">{company.name}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-[var(--accent-violet)]/15 text-[var(--accent-violet)] border border-[var(--accent-violet)]/30">
              {company.sector}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                company.integration_status === 'ACTIVE'
                  ? 'bg-[var(--accent-lime)]/15 text-[var(--accent-lime)] border-[var(--accent-lime)]/40'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {company.ats_provider || company.integration_status}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)] flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1"><Globe className="h-3.5 w-3.5" /> {company.hq_country || 'Global'}</span>
            {company.domain && <span>{company.domain}</span>}
            {company.github_org && <span>GitHub: @{company.github_org}</span>}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href={company.career_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-blue)]"
          >
            Official Careers Page
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {company.github_org && (
            <Button variant="outline" onClick={handleDiscoverGithub} loading={discovering} icon={<Users className="h-4 w-4" />}>
              Discover Public Org Members
            </Button>
          )}
          <Button onClick={() => { setTab('employees'); setShowAddContact(true); }} icon={<UserPlus className="h-4 w-4" />}>
            Add Contact
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all border ${
                active
                  ? 'bg-[var(--accent-violet)] text-white border-[var(--accent-violet)] shadow-sm'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
              {typeof t.badge === 'number' && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${active ? 'bg-white/20' : 'bg-[var(--bg-elevated)]'}`}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
            <span className="text-xs text-[var(--text-muted)]">Open Positions</span>
            <p className="text-3xl font-bold text-[var(--text-primary)] mt-1">{insights.total_open_positions}</p>
          </div>
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
            <span className="text-xs text-[var(--text-muted)]">Internships</span>
            <p className="text-3xl font-bold text-[var(--accent-lime)] mt-1">{insights.internship_count}</p>
          </div>
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
            <span className="text-xs text-[var(--text-muted)]">Remote Roles</span>
            <p className="text-3xl font-bold text-[var(--accent-blue)] mt-1">{insights.remote_count}</p>
          </div>
          <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
            <span className="text-xs text-[var(--text-muted)]">Discovered Contacts</span>
            <p className="text-3xl font-bold text-[var(--accent-violet)] mt-1">{employees.length}</p>
          </div>
          <div className="md:col-span-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 text-sm text-[var(--text-secondary)] space-y-2">
            <h3 className="font-semibold text-[var(--text-primary)]">Integration &amp; Application Provenance</h3>
            <p>
              Careers Portal: <a href={company.career_url} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-blue)] underline break-all">{company.career_url}</a>
            </p>
            {company.feed_url && (
              <p>
                Verified Feed Endpoint: <code className="text-xs bg-[var(--bg-elevated)] px-2 py-0.5 rounded break-all">{company.feed_url}</code>
              </p>
            )}
            <p className="text-xs text-[var(--text-muted)]">
              JobPilot respects provider terms and robots.txt: public employee discovery uses documented GitHub public org APIs or your own manually entered professional contacts — never private scraping or email guessing.
            </p>
          </div>
        </div>
      )}

      {tab === 'positions' && (
        <div className="space-y-3">
          {open_jobs.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-10 text-center space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">No ingested jobs cached for {company.name} yet.</p>
              <a
                href={company.career_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-violet)] text-white text-xs font-semibold"
              >
                View Open Roles on {company.name} Website <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            open_jobs.map((job) => (
              <div
                key={job.id}
                className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <Link href={`/jobs/${job.id}`} className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-violet)]">
                    {job.title}
                  </Link>
                  <p className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-3 mt-1">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {job.location || 'Unspecified'}</span>
                    <span>{job.source}</span>
                    {job.work_mode && <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">{job.work_mode}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {employees.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setComposerJobId(job.id);
                        setComposerEmployee(employees[0]);
                      }}
                      icon={<Send className="h-3.5 w-3.5" />}
                    >
                      Request Referral
                    </Button>
                  )}
                  <a
                    href={job.apply_url || job.url || company.career_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-violet)] text-white text-xs font-semibold hover:opacity-90"
                  >
                    Apply on Company Site <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {(tab === 'employees' || tab === 'referrals') && (
        <div className="space-y-4">
          {showAddContact && (
            <form onSubmit={handleAddContact} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--accent-violet)]/40 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Add Verified / Known Professional Contact</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Full Name *"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  placeholder="Job Title (e.g. Staff AI Engineer)"
                  value={contactTitle}
                  onChange={(e) => setContactTitle(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                />
                <select
                  value={contactDept}
                  onChange={(e) => setContactDept(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  {['Engineering', 'AI / ML', 'Data Science', 'Product', 'Talent Acquisition', 'Recruiting', 'Research', 'Management'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input
                  type="url"
                  placeholder="Public LinkedIn / GitHub URL"
                  value={contactUrl}
                  onChange={(e) => setContactUrl(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                />
                <input
                  type="email"
                  placeholder="Authorized Work Email (optional)"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                />
                <div className="flex gap-2 justify-end">
                  <Button type="button" variant="ghost" onClick={() => setShowAddContact(false)}>Cancel</Button>
                  <Button type="submit">Save Contact</Button>
                </div>
              </div>
            </form>
          )}

          {employees.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-10 text-center space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                No publicly listed contacts cached for {company.name} yet.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {company.github_org && (
                  <Button onClick={handleDiscoverGithub} loading={discovering}>
                    Fetch Public GitHub Org Members
                  </Button>
                )}
                <Button variant="outline" onClick={() => setShowAddContact(true)}>
                  Add Professional Contact Manually
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(tab === 'referrals' ? employees.filter((e) => e.relevance_score >= 45) : employees).map((emp) => (
                <div key={emp.id} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {emp.photo_url ? (
                        <img src={emp.photo_url} alt={emp.full_name} className="h-11 w-11 rounded-full object-cover border border-[var(--border-subtle)]" />
                      ) : (
                        <div className="h-11 w-11 rounded-full bg-[var(--accent-violet)]/20 flex items-center justify-center font-bold text-[var(--accent-violet)]">
                          {emp.full_name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h4 className="font-bold text-[var(--text-primary)] truncate">{emp.full_name}</h4>
                        <p className="text-xs text-[var(--text-secondary)] truncate">{emp.job_title || emp.department}</p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {emp.department} · {emp.data_source.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--accent-lime)]/15 text-[var(--accent-lime)] border border-[var(--accent-lime)]/30">
                        {emp.relevance_score}% Fit
                      </span>
                      <span className="block text-[10px] text-[var(--text-muted)] mt-1">
                        {emp.profile_status === 'VERIFIED_CURRENT' ? (
                          <span className="inline-flex items-center gap-0.5 text-[var(--accent-lime)]"><CheckCircle2 className="h-3 w-3" /> Verified Current</span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5"><AlertCircle className="h-3 w-3" /> Status Unconfirmed</span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)] space-y-1">
                    {emp.relevance_reasons.map((r, i) => (
                      <p key={i}>• {r}</p>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    {emp.profile_url ? (
                      <a
                        href={emp.profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[var(--accent-blue)] hover:underline"
                      >
                        Public Profile <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">No profile URL</span>
                    )}
                    <Button
                      size="sm"
                      onClick={() => {
                        setComposerJobId(open_jobs[0]?.id);
                        setComposerEmployee(emp);
                      }}
                      icon={<Send className="h-3.5 w-3.5" />}
                    >
                      Request Referral
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'insights' && (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4">
          <h3 className="text-lg font-bold text-[var(--text-primary)]">Company Hiring &amp; Outreach Insights</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)]">
              <p className="text-xs text-[var(--text-muted)]">India Locations</p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{insights.india_count} roles</p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)]">
              <p className="text-xs text-[var(--text-muted)]">ATS Infrastructure</p>
              <p className="text-2xl font-bold text-[var(--accent-violet)] mt-1">{company.ats_provider || 'Direct Portal'}</p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)]">
              <p className="text-xs text-[var(--text-muted)]">Last Discovery Sync</p>
              <p className="text-sm font-semibold text-[var(--text-primary)] mt-2">
                {company.last_scan_at ? new Date(company.last_scan_at).toLocaleString() : 'Scheduled / Career Portal'}
              </p>
            </div>
          </div>
        </div>
      )}

      {composerEmployee && (
        <ReferralComposerModal
          employee={composerEmployee}
          jobs={open_jobs}
          initialJobId={composerJobId}
          onClose={() => setComposerEmployee(null)}
          onSaved={() => {
            setComposerEmployee(null);
            toast({ title: 'Saved to NetworkPilot CRM', description: 'Track outreach status and follow-ups in NetworkPilot.', type: 'success' });
          }}
        />
      )}
    </div>
  );
}
