'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jobsApi, type Job } from '@/lib/api/jobs';
import { applicationsApi } from '@/lib/api/applications';
import { JobMatchCard, sanitizeJobText } from '@/components/signature/JobMatchCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { format } from 'date-fns';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Briefcase,
  GitCompare,
  ExternalLink,
  CheckCircle2,
  SlidersHorizontal,
  X,
  Sparkles,
  BookmarkPlus,
  History,
  Trash2,
} from 'lucide-react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';

const SOURCES = [
  'GREENHOUSE', 'LEVER', 'ASHBY', 'SMARTRECRUITERS', 'WORKABLE', 'RECRUITEE', 'WORKDAY',
  'REMOTIVE', 'REMOTEOK', 'HIMALAYAS', 'ARBEITNOW', 'HACKER_NEWS', 'WE_WORK_REMOTELY',
  'DIRECT_CAREER', 'INTERNSHALA', 'LINKEDIN', 'NAUKRI',
];
const NL_SUGGESTIONS = [
  'AI/ML internships in Hyderabad for 2027 graduates',
  'Python backend developer fresher jobs in India',
  'Remote LLM engineering internships',
  'Software engineering internships with stipend',
];
const DOMAINS = [
  { value: 'AI_ML', label: 'AI / Machine Learning' },
  { value: 'DATA_SCIENCE', label: 'Data Science & Analytics' },
  { value: 'BACKEND_ENGINEERING', label: 'Backend & APIs' },
  { value: 'FULL_STACK', label: 'Full-Stack / Web' },
  { value: 'SOFTWARE_ENGINEERING', label: 'Software Engineering' },
  { value: 'DEVOPS_CLOUD', label: 'Cloud / DevOps / MLOps' },
];

function cleanCompany(name?: string | null): string {
  return (name || 'Company').replace(/\s*Actively\s+hiring\s*$/i, '').trim() || 'Company';
}

function JobsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') || '');
  const [source, setSource] = useState(searchParams.get('source') || '');
  const [domain, setDomain] = useState(searchParams.get('domain') || '');
  const [country, setCountry] = useState(searchParams.get('country') || '');
  const [freshOnly, setFreshOnly] = useState(searchParams.get('fresh_only') === 'true');
  const [internshipsOnly, setInternshipsOnly] = useState(searchParams.get('is_internship') === 'true');
  const [savedOnly, setSavedOnly] = useState(false);
  const [minScore, setMinScore] = useState(searchParams.get('min_score') || '');
  const [workMode, setWorkMode] = useState(searchParams.get('work_mode') || '');
  const [roleLevel, setRoleLevel] = useState(searchParams.get('role_level') || '');
  const [gradYear, setGradYear] = useState(searchParams.get('grad_year') || '');
  const [skillsInput, setSkillsInput] = useState(searchParams.get('skills') || '');
  const [sortBy, setSortBy] = useState(searchParams.get('sort_by') || 'latest');
  const [excludeApplied, setExcludeApplied] = useState(false);
  const [page, setPage] = useState(0);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [applyModalJob, setApplyModalJob] = useState<Job | null>(null);
  const [confirmAutoSubmit, setConfirmAutoSubmit] = useState(false);

  const limit = 18;

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (source) params.set('source', source);
    if (domain) params.set('domain', domain);
    if (country) params.set('country', country);
    if (minScore) params.set('min_score', minScore);
    if (internshipsOnly) params.set('is_internship', 'true');
    if (freshOnly) params.set('fresh_only', 'true');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [debouncedSearch, source, domain, country, minScore, internshipsOnly, freshOnly, pathname, router]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: [
      'jobs',
      { q: debouncedSearch, source, domain, country, freshOnly, internshipsOnly, minScore, workMode, roleLevel, gradYear, skillsInput, sortBy, excludeApplied, skip: page * limit, limit },
    ],
    queryFn: () =>
      jobsApi.getJobs({
        q: debouncedSearch || undefined,
        nl: true,
        source: source || undefined,
        domain: domain || undefined,
        country: country || undefined,
        fresh_only: freshOnly || undefined,
        is_internship: internshipsOnly ? true : undefined,
        min_score: minScore ? parseInt(minScore, 10) : undefined,
        work_mode: workMode || undefined,
        role_level: roleLevel || undefined,
        grad_year: gradYear ? parseInt(gradYear, 10) : undefined,
        skills: skillsInput.trim() || undefined,
        sort_by: sortBy,
        exclude_applied: excludeApplied || undefined,
        record_history: Boolean(debouncedSearch && page === 0),
        genuine_only: true,
        skip: page * limit,
        limit,
      }),
    placeholderData: (prev) => prev,
  });

  const { data: savedSearches = [] } = useQuery({ queryKey: ['saved-searches'], queryFn: jobsApi.getSavedSearches });
  const { data: searchHistory = [] } = useQuery({ queryKey: ['search-history'], queryFn: jobsApi.getSearchHistory });

  const saveSearchMutation = useMutation({
    mutationFn: () =>
      jobsApi.createSavedSearch({
        name: debouncedSearch || `${country || 'Global'} ${domain || 'All'} Jobs`,
        query: debouncedSearch || undefined,
        filters: { source, domain, country, workMode, roleLevel, gradYear, skillsInput, internshipsOnly, freshOnly },
        alert_enabled: false,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-searches'] });
      toast({ title: 'Search saved', description: 'Access it anytime from Saved Searches.', type: 'success' });
    },
  });

  const deleteSavedSearchMutation = useMutation({
    mutationFn: (id: string) => jobsApi.deleteSavedSearch(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['saved-searches'] }),
  });

  const { data: savedData } = useQuery({ queryKey: ['saved-jobs'], queryFn: jobsApi.getSaved });
  const savedSet = useMemo(() => new Set(savedData?.saved_ids || []), [savedData]);

  const saveMutation = useMutation({
    mutationFn: ({ id, isSaved }: { id: string; isSaved: boolean }) =>
      isSaved ? jobsApi.unsaveJob(id) : jobsApi.saveJob(id),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['saved-jobs'] });
      toast({ title: vars.isSaved ? 'Removed bookmark' : 'Job saved', type: 'info' });
    },
  });

  const scanMutation = useMutation({
    mutationFn: () => jobsApi.triggerSearch(),
    onSuccess: () => {
      toast({ title: 'Discovery scan queued', description: 'Scanning active sources in background.', type: 'success' });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['jobs'] }), 2500);
    },
  });

  const createAppMutation = useMutation({
    mutationFn: ({ jobId, autoSubmit }: { jobId: string; autoSubmit: boolean }) =>
      applicationsApi.createApplication({
        job_id: jobId,
        auto_submit: autoSubmit,
        confirm_submission: autoSubmit,
        stage: autoSubmit ? 'APPLIED' : 'PREPARING',
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['job-stats'] });
      setApplyModalJob(null);
      setConfirmAutoSubmit(false);
      toast({
        title: res.already_exists ? 'Already tracked' : res.auto_submit ? 'Automated submission queued' : 'Added to Pipeline',
        description: res.job ? `${res.job.title} at ${cleanCompany(res.job.company)}` : undefined,
        type: 'success',
      });
    },
    onError: (err: any) =>
      toast({ title: 'Application failed', description: err.response?.data?.detail || 'Check automation settings.', type: 'error' }),
  });

  const rawJobs: Job[] = savedOnly ? savedData?.jobs || [] : data?.jobs || [];
  const total = savedOnly ? rawJobs.length : data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const compareJobs = useMemo(() => rawJobs.filter((j) => compareIds.includes(j.id)), [rawJobs, compareIds]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        toast({ title: 'Compare limit reached', description: 'Select up to 3 jobs.', type: 'info' });
        return prev;
      }
      return [...prev, id];
    });
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSource('');
    setDomain('');
    setCountry('');
    setFreshOnly(false);
    setInternshipsOnly(false);
    setSavedOnly(false);
    setMinScore('');
    setWorkMode('');
    setRoleLevel('');
    setGradYear('');
    setSkillsInput('');
    setSortBy('latest');
    setExcludeApplied(false);
    setPage(0);
  };

  const filterPanel = (
    <Card className="p-4 space-y-4 glass-float">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#C5F36A]">Filter Matrix</span>
        <button onClick={resetFilters} className="text-xs text-[#4C8DFF] hover:underline cursor-pointer">
          Reset
        </button>
      </div>

      <Input
        label="Natural Language / Keyword Search"
        placeholder="e.g. AI/ML internships in Hyderabad for 2027..."
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
        leftIcon={<Search className="h-3.5 w-3.5" />}
      />

      <Select label="Sort Order" value={sortBy} onChange={(e) => { setSortBy(e.target.value); setPage(0); }}>
        <option value="latest">Latest Posted</option>
        <option value="match">Best AI Resume Match</option>
        <option value="relevance">Search Relevance (FTS)</option>
      </Select>

      <Select label="Work Mode" value={workMode} onChange={(e) => { setWorkMode(e.target.value); setPage(0); }}>
        <option value="">All Work Modes</option>
        <option value="REMOTE">Remote</option>
        <option value="HYBRID">Hybrid</option>
        <option value="ONSITE">On-Site</option>
      </Select>

      <Select label="Experience / Batch" value={roleLevel} onChange={(e) => { setRoleLevel(e.target.value); setPage(0); }}>
        <option value="">All Experience Levels</option>
        <option value="FRESHER">Fresher / Entry Level</option>
        <option value="MID">Mid-Level</option>
        <option value="SENIOR">Senior</option>
      </Select>

      <Input
        label="Skills (comma-separated)"
        placeholder="Python, FastAPI, React"
        value={skillsInput}
        onChange={(e) => { setSkillsInput(e.target.value); setPage(0); }}
      />

      <Select label="Graduation Year" value={gradYear} onChange={(e) => { setGradYear(e.target.value); setPage(0); }}>
        <option value="">Any Batch</option>
        <option value="2025">2025 Graduate</option>
        <option value="2026">2026 Graduate</option>
        <option value="2027">2027 Graduate</option>
        <option value="2028">2028 Graduate</option>
      </Select>

      <Select label="Platform" value={source} onChange={(e) => { setSource(e.target.value); setPage(0); }}>
        <option value="">All Platforms</option>
        {SOURCES.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </Select>

      <Select label="Domain" value={domain} onChange={(e) => { setDomain(e.target.value); setPage(0); }}>
        <option value="">All Domains</option>
        {DOMAINS.map((d) => (
          <option key={d.value} value={d.value}>{d.label}</option>
        ))}
      </Select>

      <Select label="Region / Country" value={country} onChange={(e) => { setCountry(e.target.value); setPage(0); }}>
        <option value="">Global (All)</option>
        <option value="India">India (All Cities)</option>
        <option value="Hyderabad">Hyderabad</option>
        <option value="Remote">Remote</option>
        <option value="United States">United States</option>
      </Select>

      <Select label="Minimum Match" value={minScore} onChange={(e) => { setMinScore(e.target.value); setPage(0); }}>
        <option value="">Any Match Score</option>
        <option value="80">80%+ (Excellent)</option>
        <option value="70">70%+ (High Match)</option>
        <option value="50">50%+ (Moderate)</option>
      </Select>

      <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)] text-xs">
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input type="checkbox" checked={internshipsOnly} onChange={(e) => { setInternshipsOnly(e.target.checked); setPage(0); }} className="accent-[#7657FF]" />
          Internships Only
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input type="checkbox" checked={freshOnly} onChange={(e) => { setFreshOnly(e.target.checked); setPage(0); }} className="accent-[#7657FF]" />
          Fresh (Last 72h)
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input type="checkbox" checked={savedOnly} onChange={(e) => { setSavedOnly(e.target.checked); setPage(0); }} className="accent-[#7657FF]" />
          Saved Bookmarks ({savedSet.size})
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input type="checkbox" checked={excludeApplied} onChange={(e) => { setExcludeApplied(e.target.checked); setPage(0); }} className="accent-[#7657FF]" />
          Hide Already Applied
        </label>
      </div>

      {savedSearches.length > 0 && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">Saved Searches</span>
          <div className="space-y-1.5">
            {savedSearches.slice(0, 5).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-1 text-xs">
                <button
                  onClick={() => {
                    if (s.query) setSearchInput(s.query);
                    const f = s.filters || {};
                    if (f.country) setCountry(f.country);
                    if (f.workMode) setWorkMode(f.workMode);
                    setPage(0);
                  }}
                  className="truncate text-left text-[#4C8DFF] hover:underline"
                >
                  {s.name}
                </button>
                <button onClick={() => deleteSavedSearchMutation.mutate(s.id)} className="text-[var(--text-muted)] hover:text-red-400">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Discovery Index</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">
            Verified Jobs &amp; Internships
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {total.toLocaleString()} genuine openings scored against your personal resume
            {isFetching && !isLoading ? ' · Updating...' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setMobileFilters((v) => !v)} icon={<SlidersHorizontal className="h-3.5 w-3.5" />}>
            Filters
          </Button>
          <Button variant="secondary" size="sm" loading={saveSearchMutation.isPending} onClick={() => saveSearchMutation.mutate()} icon={<BookmarkPlus className="h-3.5 w-3.5" />}>
            Save Search
          </Button>
          {compareIds.length >= 2 && (
            <Button variant="secondary" size="sm" onClick={() => setCompareOpen(true)} icon={<GitCompare className="h-3.5 w-3.5 text-[#C5F36A]" />}>
              Compare ({compareIds.length})
            </Button>
          )}
          <Button variant="brutal" size="sm" loading={scanMutation.isPending} onClick={() => scanMutation.mutate()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Discover Fresh Jobs
          </Button>
        </div>
      </div>

      {/* Natural Language Quick Prompts + Parsed Intent Banner */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[#7657FF]" /> Try NL Search:
        </span>
        {NL_SUGGESTIONS.map((nlq) => (
          <button
            key={nlq}
            type="button"
            onClick={() => setSearchInput(nlq)}
            className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#7657FF]/50 transition-colors"
          >
            {nlq}
          </button>
        ))}
        {searchHistory.slice(0, 3).map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => setSearchInput(h.query)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <History className="h-3 w-3" /> {h.query}
          </button>
        ))}
      </div>

      {data?.parsed_filters && debouncedSearch && (
        <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-[#7657FF]/10 border border-[#7657FF]/25 text-xs">
          <span className="font-semibold text-[#C5F36A]">AI Query Understanding:</span>
          {data.parsed_filters.location_city && <Badge variant="info">City: {data.parsed_filters.location_city}</Badge>}
          {data.parsed_filters.country && <Badge variant="info">Country: {data.parsed_filters.country}</Badge>}
          {data.parsed_filters.work_mode && <Badge variant="purple">Mode: {data.parsed_filters.work_mode}</Badge>}
          {data.parsed_filters.is_internship && <Badge variant="purple">Internship</Badge>}
          {data.parsed_filters.role_level && <Badge variant="warning">Level: {data.parsed_filters.role_level}</Badge>}
          {data.parsed_filters.grad_year && <Badge variant="success">Batch: {data.parsed_filters.grad_year}</Badge>}
          {(data.parsed_filters.skills || []).map((sk) => (
            <Badge key={sk} variant="neutral">Skill: {sk}</Badge>
          ))}
        </div>
      )}

      {mobileFilters && <div className="lg:hidden">{filterPanel}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="hidden lg:block lg:col-span-3 sticky top-20">{filterPanel}</aside>

        <div className="lg:col-span-9 space-y-5 min-w-0">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i} className="p-5 space-y-3">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-14 w-full" />
                </Card>
              ))}
            </div>
          ) : rawJobs.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-6 w-6" />}
              title="No matching jobs found"
              description="Broaden your keywords, domain, or match score threshold."
              action={<Button variant="secondary" onClick={resetFilters}>Clear Filters</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rawJobs.map((job) => (
                <JobMatchCard
                  key={job.id}
                  job={job}
                  isSaved={savedSet.has(job.id)}
                  isCompared={compareIds.includes(job.id)}
                  onToggleSave={() => saveMutation.mutate({ id: job.id, isSaved: savedSet.has(job.id) })}
                  onToggleCompare={() => toggleCompare(job.id)}
                  onQuickView={() => setSelectedJob(job)}
                  onApply={() => {
                    setApplyModalJob(job);
                    setConfirmAutoSubmit(false);
                  }}
                />
              ))}
            </div>
          )}

          {!savedOnly && totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs font-mono text-[var(--text-secondary)]">
                Page {page + 1} / {totalPages} · {total.toLocaleString()} jobs
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} icon={<ChevronLeft className="h-4 w-4" />}>
                  Prev
                </Button>
                <Button size="sm" variant="secondary" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick View Modal */}
      <Modal
        open={!!selectedJob}
        onClose={() => setSelectedJob(null)}
        title={selectedJob?.title || ''}
        description={selectedJob ? `${cleanCompany(selectedJob.company)} · ${selectedJob.location || 'Remote'}` : ''}
        maxWidth="max-w-2xl"
        footer={
          selectedJob && (
            <>
              <Link href={`/jobs/${selectedJob.id}`}>
                <Button variant="secondary" size="sm">Full Cross-Validation View</Button>
              </Link>
              <Button
                variant="brutal"
                size="sm"
                onClick={() => {
                  const j = selectedJob;
                  setSelectedJob(null);
                  setApplyModalJob(j);
                }}
              >
                Apply / Track
              </Button>
            </>
          )
        }
      >
        {selectedJob && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge variant="info">{selectedJob.source}</Badge>
              {selectedJob.posted_at && <Badge variant="neutral">Posted {format(new Date(selectedJob.posted_at), 'MMM d, yyyy')}</Badge>}
              {selectedJob.apply_url && (
                <a href={selectedJob.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[#4C8DFF] hover:underline">
                  Original posting <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
              {sanitizeJobText(selectedJob.description)}
            </p>
          </div>
        )}
      </Modal>

      {/* Apply Authorization Modal */}
      <Modal
        open={!!applyModalJob}
        onClose={() => { setApplyModalJob(null); setConfirmAutoSubmit(false); }}
        title="Create Application & Authorization"
        description={applyModalJob ? `${applyModalJob.title} at ${cleanCompany(applyModalJob.company)}` : ''}
        footer={
          applyModalJob && (
            <>
              <Button variant="secondary" size="sm" onClick={() => createAppMutation.mutate({ jobId: applyModalJob.id, autoSubmit: false })} loading={createAppMutation.isPending}>
                Save to Pipeline (Manual Review)
              </Button>
              <Button variant="brutal" size="sm" disabled={!confirmAutoSubmit} loading={createAppMutation.isPending} onClick={() => createAppMutation.mutate({ jobId: applyModalJob.id, autoSubmit: true })} icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                Authorize &amp; Start Auto-Apply
              </Button>
            </>
          )
        }
      >
        {applyModalJob && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1">
              <p className="text-[var(--text-muted)]">Target Application URL</p>
              <p className="font-mono text-[var(--text-primary)] break-all">{applyModalJob.apply_url || applyModalJob.url || 'N/A'}</p>
            </div>
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 cursor-pointer">
              <input type="checkbox" checked={confirmAutoSubmit} onChange={(e) => setConfirmAutoSubmit(e.target.checked)} className="mt-0.5 accent-[#7657FF]" />
              <span>I explicitly authorize the Playwright browser worker to fill and submit an application on my behalf using my verified profile and resume.</span>
            </label>
          </div>
        )}
      </Modal>

      {/* Compare Modal */}
      <Modal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        title={`Compare ${compareJobs.length} Roles`}
        maxWidth="max-w-4xl"
        footer={<Button variant="secondary" size="sm" onClick={() => setCompareIds([])}>Clear Selection</Button>}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="py-2 pr-4 text-[var(--text-muted)]">Attribute</th>
                {compareJobs.map((j) => (
                  <th key={j.id} className="py-2 px-3 text-[var(--text-primary)] font-semibold min-w-[180px]">
                    <div className="flex items-start justify-between gap-2">
                      <span>{j.title}</span>
                      <button onClick={() => toggleCompare(j.id)} className="text-[var(--text-muted)] hover:text-red-400">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr><td className="py-2.5 pr-4 text-[var(--text-muted)]">Company</td>{compareJobs.map((j) => <td key={j.id} className="py-2.5 px-3">{cleanCompany(j.company)}</td>)}</tr>
              <tr><td className="py-2.5 pr-4 text-[var(--text-muted)]">Match Score</td>{compareJobs.map((j) => <td key={j.id} className="py-2.5 px-3 font-bold text-[#C5F36A]">{j.raw_jd?.match_analysis?.relevance_score ?? '—'}%</td>)}</tr>
              <tr><td className="py-2.5 pr-4 text-[var(--text-muted)]">Location</td>{compareJobs.map((j) => <td key={j.id} className="py-2.5 px-3">{j.location || 'Remote'}</td>)}</tr>
              <tr><td className="py-2.5 pr-4 text-[var(--text-muted)]">Matched Skills</td>{compareJobs.map((j) => <td key={j.id} className="py-2.5 px-3 text-emerald-300">{(j.raw_jd?.match_analysis?.matched_skills || []).join(', ') || 'None'}</td>)}</tr>
              <tr><td className="py-2.5 pr-4 text-[var(--text-muted)]">Missing Skills</td>{compareJobs.map((j) => <td key={j.id} className="py-2.5 px-3 text-amber-300">{(j.raw_jd?.match_analysis?.missing_skills || []).join(', ') || 'None'}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto p-6 text-sm text-[var(--text-secondary)]">Loading verified jobs...</div>}>
      <JobsPageInner />
    </Suspense>
  );
}
