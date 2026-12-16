'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { applicationsApi, type Application } from '@/lib/api/applications';
import { jobsApi } from '@/lib/api/jobs';
import { ApplicationPipeline, PIPELINE_STAGES } from '@/components/signature/ApplicationPipeline';
import StatusBadge from '@/components/StatusBadge';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';
import { format } from 'date-fns';
import { FileText, Clock, LayoutGrid, List, BellRing, Briefcase, ArrowRight } from 'lucide-react';

export default function ApplicationsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [editingApp, setEditingApp] = useState<Application | null>(null);
  const [notesInput, setNotesInput] = useState('');
  const [reminderInput, setReminderInput] = useState('');
  const [stageInput, setStageInput] = useState('APPLIED');

  const { data: apps = [], isLoading, error } = useQuery({ queryKey: ['applications'], queryFn: applicationsApi.getApplications });
  const { data: stats } = useQuery({ queryKey: ['job-stats'], queryFn: jobsApi.getStats });

  const patchMutation = useMutation({
    mutationFn: ({ id, stage, notes, reminder_at }: { id: string; stage?: string; notes?: string; reminder_at?: string | null }) =>
      applicationsApi.updateApplication(id, { stage, notes, reminder_at }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      setEditingApp(null);
      toast({ title: 'Application updated', type: 'success' });
    },
    onError: () => toast({ title: 'Update failed', type: 'error' }),
  });

  const appsByStage = useMemo(() => {
    const grouped: Record<string, Application[]> = {};
    for (const s of PIPELINE_STAGES) grouped[s.key] = [];
    for (const app of apps) {
      const st = (app.stage || 'PREPARING').toUpperCase();
      if (grouped[st]) grouped[st].push(app);
      else grouped.PREPARING.push(app);
    }
    return grouped;
  }, [apps]);

  const openNotesModal = (app: Application) => {
    setEditingApp(app);
    setNotesInput(app.notes || '');
    setStageInput((app.stage || 'PREPARING').toUpperCase());
    setReminderInput(app.reminder_at ? new Date(app.reminder_at).toISOString().slice(0, 16) : '');
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44 w-full" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return <Card className="max-w-3xl mx-auto p-6 border-red-500/35 text-red-400">Failed to load applications.</Card>;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Execution Tracker</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Application Pipeline</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {apps.length} application{apps.length !== 1 ? 's' : ''} tracked across stages
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="neu-inset inline-flex rounded-xl border border-[var(--border-subtle)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'kanban' ? 'bg-[#7657FF] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'list' ? 'bg-[#7657FF] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          <Link href="/jobs">
            <Button variant="brutal" size="sm" icon={<Briefcase className="h-3.5 w-3.5" />}>Browse Jobs</Button>
          </Link>
        </div>
      </div>

      {apps.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No applications tracked yet"
          description={`You have ${(stats?.total_jobs ?? 0).toLocaleString()} verified jobs discovered (${stats?.high_match_jobs ?? 0} high-match). Open any role and click Apply to track or authorize automated submission.`}
          action={<Link href="/jobs"><Button variant="brutal" icon={<ArrowRight className="h-4 w-4" />}>View Discovered Jobs</Button></Link>}
        />
      ) : viewMode === 'kanban' ? (
        <ApplicationPipeline
          appsByStage={appsByStage}
          onMoveStage={(id, stage) => patchMutation.mutate({ id, stage })}
          onEditNotes={openNotesModal}
        />
      ) : (
        <div className="space-y-3">
          {apps.map((app) => (
            <Card key={app.id} hover className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <Link href={`/applications/${app.id}`} className="text-sm font-bold text-[var(--text-primary)] hover:text-[#7657FF]">
                  {app.job?.title || `Application ${app.id.slice(0, 8)}`}
                </Link>
                <p className="text-xs text-[var(--text-secondary)]">{app.job?.company || 'Company'} · {app.job?.location || 'Remote'}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{app.created_at ? format(new Date(app.created_at), 'MMM d, yyyy h:mm a') : '-'}</span>
                  {app.reminder_at && <span className="inline-flex items-center gap-1 text-[#C5F36A]"><BellRing className="h-3 w-3" />Reminder: {format(new Date(app.reminder_at), 'MMM d, h:mm a')}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={app.stage || app.status} />
                <StatusBadge status={app.status} />
                <Button size="xs" variant="secondary" onClick={() => openNotesModal(app)}>Notes</Button>
                <Link href={`/applications/${app.id}`}><Button size="xs" variant="brutal">Manage</Button></Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!editingApp}
        onClose={() => setEditingApp(null)}
        title="Update Application"
        description={editingApp?.job ? `${editingApp.job.title} at ${editingApp.job.company}` : undefined}
        footer={
          editingApp && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditingApp(null)}>Cancel</Button>
              <Button variant="brutal" size="sm" loading={patchMutation.isPending} onClick={() => patchMutation.mutate({ id: editingApp.id, stage: stageInput, notes: notesInput, reminder_at: reminderInput ? new Date(reminderInput).toISOString() : null })}>
                Save Changes
              </Button>
            </>
          )
        }
      >
        <div className="space-y-4">
          <Select label="Pipeline Stage" value={stageInput} onChange={(e) => setStageInput(e.target.value)}>
            {PIPELINE_STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
          <Textarea label="Notes" placeholder="Recruiter contact, referral details, interview prep..." value={notesInput} onChange={(e) => setNotesInput(e.target.value)} />
          <Input label="Follow-up Reminder" type="datetime-local" value={reminderInput} onChange={(e) => setReminderInput(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
