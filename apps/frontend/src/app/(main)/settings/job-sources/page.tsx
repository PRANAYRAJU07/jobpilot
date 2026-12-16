'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sourcesApi, type JobSource } from '@/lib/api/sources';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import StatusBadge from '@/components/StatusBadge';
import { format } from 'date-fns';
import { RefreshCw, CheckCircle2, XCircle, Clock, ToggleLeft, ToggleRight, Plus, Trash2, Activity, ShieldAlert } from 'lucide-react';

export default function JobSourcesPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [inspectSourceId, setInspectSourceId] = useState<string | null>(null);
  const [inspectData, setInspectData] = useState<any>(null);
  const [newSource, setNewSource] = useState({
    company: '',
    source_type: 'GREENHOUSE',
    external_company_id: '',
    career_url: '',
    country_focus: 'INDIA',
    scan_interval_minutes: 30,
  });

  const { data: sources = [], isLoading } = useQuery({
    queryKey: ['sources'],
    queryFn: sourcesApi.getSources,
    refetchInterval: 30000,
  });

  const scanAllMutation = useMutation({
    mutationFn: sourcesApi.scanAll,
    onSuccess: (res) => {
      toast({ title: 'Discovery queued', description: `Scanning ${res.queued_count ?? 0} active sources.`, type: 'success' });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['sources'] }), 2500);
    },
  });

  const scanOneMutation = useMutation({
    mutationFn: (id: string) => sourcesApi.triggerScan(id),
    onSuccess: () => {
      toast({ title: 'Source scan queued', type: 'info' });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['sources'] }), 2500);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => sourcesApi.toggleSource(id, enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sources'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => sourcesApi.deleteSource(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sources'] });
      toast({ title: 'Source deleted', type: 'info' });
    },
  });

  const createMutation = useMutation({
    mutationFn: () => sourcesApi.createSource(newSource),
    onSuccess: () => {
      setShowAdd(false);
      setNewSource({ company: '', source_type: 'GREENHOUSE', external_company_id: '', career_url: '', country_focus: 'INDIA', scan_interval_minutes: 30 });
      queryClient.invalidateQueries({ queryKey: ['sources'] });
      toast({ title: 'Job source added', type: 'success' });
    },
    onError: (err: any) => toast({ title: 'Failed to add source', description: err.response?.data?.detail, type: 'error' }),
  });

  const summary = useMemo(() => {
    const counts = { ACTIVE: 0, DEGRADED: 0, RATE_LIMITED: 0, AUTH_REQUIRED: 0, UNAVAILABLE: 0, PAUSED: 0 };
    let totalJobs = 0;
    for (const s of sources) {
      totalJobs += s.jobs_found ?? 0;
      const eff = !s.enabled ? 'PAUSED' : (s.status || 'ACTIVE').toUpperCase();
      if (eff === 'ACTIVE') counts.ACTIVE++;
      else if (eff === 'RATE_LIMITED') counts.RATE_LIMITED++;
      else if (eff === 'AUTH_REQUIRED') counts.AUTH_REQUIRED++;
      else if (eff === 'UNAVAILABLE' || eff === 'UNSUPPORTED') counts.UNAVAILABLE++;
      else if (eff === 'PAUSED' || eff === 'DISABLED') counts.PAUSED++;
      else counts.DEGRADED++;
    }
    return { counts, totalJobs };
  }, [sources]);

  const filtered = useMemo(() => {
    return sources.filter((s) => {
      if (statusFilter === 'ALL') return true;
      const eff = !s.enabled ? 'PAUSED' : (s.status || 'ACTIVE').toUpperCase();
      if (statusFilter === 'UNAVAILABLE') return eff === 'UNAVAILABLE' || eff === 'UNSUPPORTED';
      if (statusFilter === 'PAUSED') return eff === 'PAUSED' || eff === 'DISABLED';
      if (statusFilter === 'DEGRADED') return eff === 'DEGRADED' || eff === 'ERROR';
      return eff === statusFilter;
    });
  }, [sources, statusFilter]);

  const openHealthLogs = async (sourceId: string) => {
    setInspectSourceId(sourceId);
    setInspectData(null);
    try {
      const logs = await sourcesApi.getHealthLogs(sourceId);
      setInspectData(logs);
    } catch (e: any) {
      toast({ title: 'Failed to load health telemetry', description: e?.message, type: 'error' });
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Job Source Health &amp; Registry</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {sources.length} configured connectors · {summary.counts.ACTIVE} active · {summary.totalJobs.toLocaleString()} indexed postings
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowAdd(true)} icon={<Plus className="h-3.5 w-3.5" />}>
            Add Source
          </Button>
          <Button size="sm" loading={scanAllMutation.isPending} onClick={() => scanAllMutation.mutate()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Scan Active Sources
          </Button>
        </div>
      </div>

      {/* Health Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'ALL', label: `All (${sources.length})` },
          { key: 'ACTIVE', label: `Active (${summary.counts.ACTIVE})` },
          { key: 'DEGRADED', label: `Degraded (${summary.counts.DEGRADED})` },
          { key: 'RATE_LIMITED', label: `Rate-Limited (${summary.counts.RATE_LIMITED})` },
          { key: 'AUTH_REQUIRED', label: `Auth Required (${summary.counts.AUTH_REQUIRED})` },
          { key: 'UNAVAILABLE', label: `Unavailable (${summary.counts.UNAVAILABLE})` },
          { key: 'PAUSED', label: `Paused / Disabled (${summary.counts.PAUSED})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              statusFilter === tab.key
                ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/35'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((source: JobSource) => (
            <Card key={source.id} className={`p-5 flex flex-col justify-between gap-4 ${!source.enabled ? 'opacity-75' : ''}`}>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">{source.company}</h3>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {source.source_type} · {source.external_company_id}
                    </p>
                  </div>
                  <StatusBadge status={source.status === 'UNAVAILABLE' || source.status === 'UNSUPPORTED' ? source.status : !source.enabled ? 'PAUSED' : source.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-[var(--text-muted)] text-[10px]">Jobs</p>
                    <p className="text-base font-bold tabular-nums mt-0.5">{source.jobs_found ?? 0}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-[var(--text-muted)] text-[10px]">Avg Latency</p>
                    <p className="text-base font-bold tabular-nums mt-0.5">{source.avg_duration_ms ? `${source.avg_duration_ms}ms` : '—'}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-[var(--text-muted)] text-[10px]">Interval</p>
                    <p className="text-base font-bold tabular-nums mt-0.5">{source.scan_interval_minutes}m</p>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Method: <strong>{source.integration_method || 'REST_JSON'}</strong> · HTTP: <strong>{source.last_http_status || '—'}</strong>
                    {source.auth_required && <span className="ml-2 text-amber-400">(Auth Required)</span>}
                  </p>
                  {source.access_restrictions && (
                    <p className="flex items-start gap-1 text-[11px] text-amber-300">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{source.access_restrictions}</span>
                    </p>
                  )}
                  {source.last_scan_at && (
                    <p className="flex items-center gap-1.5 text-[var(--text-muted)]">
                      <Clock className="h-3 w-3 shrink-0" /> Last scan: {format(new Date(source.last_scan_at), 'MMM d, h:mm a')}
                    </p>
                  )}
                  {source.last_success_at && (
                    <p className="flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="h-3 w-3 shrink-0" /> Last success: {format(new Date(source.last_success_at), 'MMM d, h:mm a')}
                    </p>
                  )}
                  {source.last_error && (
                    <p className="flex items-start gap-1.5 text-red-400 break-words [overflow-wrap:anywhere]">
                      <XCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{source.last_error}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {source.enabled && (
                    <Button
                      size="xs"
                      variant="secondary"
                      loading={scanOneMutation.isPending}
                      onClick={() => scanOneMutation.mutate(source.id)}
                      icon={<RefreshCw className="h-3 w-3" />}
                    >
                      Scan
                    </Button>
                  )}
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => openHealthLogs(source.id)}
                    icon={<Activity className="h-3.5 w-3.5 text-[#4C8DFF]" />}
                  >
                    Logs
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => toggleMutation.mutate({ id: source.id, enabled: !source.enabled })}
                    icon={source.enabled ? <ToggleRight className="h-3.5 w-3.5 text-emerald-400" /> : <ToggleLeft className="h-3.5 w-3.5" />}
                  >
                    {source.enabled ? 'Disable' : 'Enable'}
                  </Button>
                </div>
                <Button size="xs" variant="ghost" aria-label="Delete source" onClick={() => deleteMutation.mutate(source.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-red-400" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add Source Modal */}
      <Modal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title="Add Job Source"
        description="Connect a Greenhouse, Lever, Ashby, Direct Career, or Internshala feed."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowAdd(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
              disabled={!newSource.company.trim() || !newSource.external_company_id.trim()}
            >
              Add Source
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label="Company Name" placeholder="e.g. Linear" value={newSource.company} onChange={(e) => setNewSource((s) => ({ ...s, company: e.target.value }))} />
          <Select label="Connector Type" value={newSource.source_type} onChange={(e) => setNewSource((s) => ({ ...s, source_type: e.target.value }))}>
            <option value="GREENHOUSE">GREENHOUSE</option>
            <option value="LEVER">LEVER</option>
            <option value="ASHBY">ASHBY</option>
            <option value="SMARTRECRUITERS">SMARTRECRUITERS</option>
            <option value="WORKABLE">WORKABLE</option>
            <option value="RECRUITEE">RECRUITEE</option>
            <option value="WORKDAY">WORKDAY</option>
            <option value="PINPOINT">PINPOINT</option>
            <option value="BAMBOOHR">BAMBOOHR</option>
            <option value="REMOTIVE">REMOTIVE</option>
            <option value="HIMALAYAS">HIMALAYAS</option>
            <option value="ARBEITNOW">ARBEITNOW</option>
            <option value="DIRECT_CAREER">DIRECT_CAREER</option>
            <option value="INTERNSHALA">INTERNSHALA</option>
            <option value="LINKEDIN">LINKEDIN</option>
          </Select>
          <Input
            label="Board Slug / Query ID"
            placeholder="e.g. linear or AI Machine Learning Intern|India"
            value={newSource.external_company_id}
            onChange={(e) => setNewSource((s) => ({ ...s, external_company_id: e.target.value }))}
          />
          <Input
            label="Career Page URL"
            placeholder="https://boards.greenhouse.io/..."
            value={newSource.career_url}
            onChange={(e) => setNewSource((s) => ({ ...s, career_url: e.target.value }))}
          />
        </div>
      </Modal>

      {/* Health Telemetry Modal */}
      <Modal
        open={!!inspectSourceId}
        onClose={() => { setInspectSourceId(null); setInspectData(null); }}
        title={inspectData ? `Source Telemetry: ${inspectData.company}` : 'Loading Source Telemetry...'}
        maxWidth="max-w-2xl"
        footer={<Button variant="secondary" size="sm" onClick={() => setInspectSourceId(null)}>Close</Button>}
      >
        {inspectData && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-4 gap-2">
              <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)]"><span className="text-[var(--text-muted)] block">Total Scans</span><strong>{inspectData.total_scans}</strong></div>
              <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)]"><span className="text-[var(--text-muted)] block">Errors</span><strong>{inspectData.error_count}</strong></div>
              <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)]"><span className="text-[var(--text-muted)] block">Error Rate</span><strong>{inspectData.error_rate_pct}%</strong></div>
              <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)]"><span className="text-[var(--text-muted)] block">Avg Latency</span><strong>{inspectData.avg_duration_ms || '—'} ms</strong></div>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(inspectData.logs || []).length === 0 ? (
                <p className="text-[var(--text-muted)]">No scan telemetry logs recorded yet.</p>
              ) : (
                inspectData.logs.map((lg: any) => (
                  <div key={lg.id} className="p-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">{lg.status}</span>
                      <span className="text-[var(--text-muted)] ml-2">HTTP {lg.http_status || '—'} · {lg.duration_ms}ms · +{lg.new_jobs} new ({lg.jobs_found} found)</span>
                      {lg.error_detail && <p className="text-red-400 mt-0.5 break-all">{lg.error_detail}</p>}
                    </div>
                    <span className="text-[10px] text-[var(--text-muted)] shrink-0">{new Date(lg.scanned_at).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
