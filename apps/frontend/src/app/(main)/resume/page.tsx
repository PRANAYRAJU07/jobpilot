'use client';

import { useState, useRef, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { documentsApi, profileApi } from '@/lib/api/profile';
import { jobsApi } from '@/lib/api/jobs';
import { CareerScore } from '@/components/signature/CareerScore';
import { SkillConstellation } from '@/components/signature/SkillConstellation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { FileText, Upload, CheckCircle2, Plus, Trash2, RefreshCw, ShieldCheck, Briefcase, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { clsx } from 'clsx';

export default function ResumePage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('AI/ML & Data Science');
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [uploadResult, setUploadResult] = useState<any | null>(null);

  const { data: documents = [], isLoading: docsLoading } = useQuery({ queryKey: ['documents'], queryFn: documentsApi.getDocuments });
  const { data: skills = [] } = useQuery({ queryKey: ['profile-skills'], queryFn: profileApi.getSkills });
  const { data: projects = [] } = useQuery({ queryKey: ['profile-projects'], queryFn: profileApi.getProjects });
  const { data: stats } = useQuery({ queryKey: ['job-stats'], queryFn: jobsApi.getStats });
  const { data: sampleJobs } = useQuery({ queryKey: ['jobs', { limit: 20 }], queryFn: () => jobsApi.getJobs({ limit: 20, genuine_only: true }) });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      setUploadProgress(25);
      const timer = setInterval(() => setUploadProgress((p) => Math.min(88, p + 12)), 250);
      try {
        const res = await documentsApi.uploadResume(file);
        setUploadProgress(100);
        return res;
      } finally {
        clearInterval(timer);
      }
    },
    onSuccess: (data) => {
      setUploadResult(data);
      toast({ title: 'Resume parsed & verified', description: `Learned ${data.parse_summary?.skills_count ?? 0} skills.`, type: 'success' });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['profile-skills'] });
      queryClient.invalidateQueries({ queryKey: ['profile-projects'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job-stats'] });
    },
    onError: (err: any) => {
      setUploadProgress(0);
      toast({ title: 'Upload failed', description: err.response?.data?.detail || 'Could not parse resume.', type: 'error' });
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (id: string) => documentsApi.deleteDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      toast({ title: 'Document deleted', type: 'info' });
    },
  });

  const addSkillMutation = useMutation({
    mutationFn: () => profileApi.addSkill(newSkillName.trim(), newSkillCategory),
    onSuccess: () => {
      setNewSkillName('');
      queryClient.invalidateQueries({ queryKey: ['profile-skills'] });
      toast({ title: 'Skill added', type: 'success' });
    },
  });

  const deleteSkillMutation = useMutation({
    mutationFn: (id: string) => profileApi.deleteSkill(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile-skills'] }),
  });

  const addProjMutation = useMutation({
    mutationFn: () => profileApi.addProject(newProjTitle.trim(), newProjDesc.trim()),
    onSuccess: () => {
      setNewProjTitle('');
      setNewProjDesc('');
      queryClient.invalidateQueries({ queryKey: ['profile-projects'] });
      toast({ title: 'Project added', type: 'success' });
    },
  });

  const deleteProjMutation = useMutation({
    mutationFn: (id: string) => profileApi.deleteProject(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile-projects'] }),
  });

  const rematchMutation = useMutation({
    mutationFn: () => profileApi.triggerRematch(false),
    onSuccess: (data) => {
      toast({ title: 'Jobs cross-validated', description: `Evaluated ${data.summary?.total_jobs_evaluated ?? 0} openings.`, type: 'success' });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job-stats'] });
    },
  });

  const qualityScore = useMemo(() => {
    let pts = 0;
    if (documents.length > 0) pts += 35;
    pts += Math.min(40, skills.length * 4);
    pts += Math.min(25, projects.length * 10);
    return Math.min(100, pts);
  }, [documents.length, skills.length, projects.length]);

  const compatibilityPct = useMemo(() => {
    if (!stats?.total_jobs) return 0;
    return Math.round(((stats.matched_jobs || 0) / stats.total_jobs) * 100);
  }, [stats]);

  const missingSkillCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const j of sampleJobs?.jobs || []) {
      const miss: string[] = j.raw_jd?.match_analysis?.missing_skills || [];
      for (const m of miss) counts[m] = (counts[m] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [sampleJobs]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C5F36A]">Intelligence Hub</span>
          <h1 className="editorial-heading text-3xl text-[var(--text-primary)] mt-1">Resume &amp; Skill Constellation</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Upload your master resume (PDF, DOCX, TXT) to calibrate your Evidence Graph and score every role.
          </p>
        </div>
        <Button variant="brutal" loading={rematchMutation.isPending} onClick={() => rematchMutation.mutate()} icon={<RefreshCw className="h-4 w-4" />}>
          Cross-Validate All Jobs
        </Button>
      </div>

      {/* Top Asymmetric Row: Upload + Gauges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files?.[0]) uploadMutation.mutate(e.dataTransfer.files[0]); }}
          className={clsx(
            'lg:col-span-7 glass-float rounded-3xl border-2 border-dashed p-8 text-center flex flex-col items-center justify-center transition-all',
            dragging ? 'border-[#C5F36A] bg-[#7657FF]/15' : 'border-[var(--border-strong)] hover:border-[#7657FF]'
          )}
        >
          <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => e.target.files?.[0] && uploadMutation.mutate(e.target.files[0])} className="hidden" />
          <div className="w-14 h-14 rounded-2xl clay-badge flex items-center justify-center mb-4">
            <Upload className="h-6 w-6 text-[#C5F36A]" />
          </div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            {uploadMutation.isPending ? 'Parsing & Cross-Validating Resume...' : 'Drop your master resume here'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-md">
            Extracts verified skills, projects, and domains into your personal Evidence Graph.
          </p>
          {uploadMutation.isPending && (
            <div className="w-full max-w-xs mt-4 space-y-1.5">
              <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div className="h-full bg-gradient-to-r from-[#7657FF] to-[#C5F36A] transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="text-[11px] font-mono text-[#C5F36A]">{uploadProgress}%</p>
            </div>
          )}
          <div className="mt-5">
            <Button onClick={() => fileInputRef.current?.click()} loading={uploadMutation.isPending} icon={<Upload className="h-4 w-4" />}>
              Select Resume File
            </Button>
          </div>
        </div>

        <Card className="lg:col-span-5 p-6 flex flex-col justify-between gap-5">
          <div className="grid grid-cols-2 gap-4 items-center">
            <CareerScore score={qualityScore} label="Resume Quality" sublabel={qualityScore >= 75 ? 'Strong' : 'Add projects/skills'} size={128} />
            <CareerScore score={compatibilityPct} label="Market Fit" sublabel={`${stats?.high_match_jobs ?? 0} high-match`} size={128} />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center pt-3 border-t border-[var(--border-subtle)]">
            <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)]">
              <p className="text-lg font-extrabold tabular-nums">{documents.length}</p>
              <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Docs</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)]">
              <p className="text-lg font-extrabold tabular-nums text-[#C5F36A]">{skills.length}</p>
              <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Skills</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)]">
              <p className="text-lg font-extrabold tabular-nums">{projects.length}</p>
              <p className="text-[10px] font-mono uppercase text-[var(--text-muted)]">Projects</p>
            </div>
          </div>
        </Card>
      </div>

      {uploadResult && (
        <Card className="border-[#C5F36A]/50 bg-[#C5F36A]/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#C5F36A] shrink-0" />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Parsed {uploadResult.filename} — {uploadResult.parse_summary?.skills_count ?? 0} skills learned
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Domains: {(uploadResult.parse_summary?.inferred_domains || []).join(', ') || 'General'}
                </p>
              </div>
            </div>
            <Badge variant="success">Verified</Badge>
          </CardContent>
        </Card>
      )}

      {/* Skill Constellation */}
      <Card>
        <CardHeader>
          <CardTitle>Skill Constellation ({skills.length})</CardTitle>
          <Badge variant="purple">Hover nodes for evidence</Badge>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={(e) => { e.preventDefault(); if (newSkillName.trim()) addSkillMutation.mutate(); }} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <Input label="Add Skill" placeholder="e.g. Kubernetes, PyTorch, TypeScript" value={newSkillName} onChange={(e) => setNewSkillName(e.target.value)} />
            </div>
            <div className="sm:col-span-5">
              <Select label="Category" value={newSkillCategory} onChange={(e) => setNewSkillCategory(e.target.value)}>
                <option>AI/ML &amp; Data Science</option>
                <option>Backend &amp; Systems</option>
                <option>Frontend &amp; Web</option>
                <option>Cloud &amp; DevOps</option>
                <option>Custom</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" className="w-full" loading={addSkillMutation.isPending} icon={<Plus className="h-4 w-4" />}>Add</Button>
            </div>
          </form>

          <SkillConstellation skills={skills} onDeleteSkill={(id) => deleteSkillMutation.mutate(id)} />
        </CardContent>
      </Card>

      {/* Documents + Gap Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Uploaded Documents ({documents.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {docsLoading ? (
              <p className="text-xs text-[var(--text-muted)]">Loading...</p>
            ) : documents.length === 0 ? (
              <EmptyState icon={<FileText className="h-5 w-5" />} title="No resume uploaded yet" description="Upload a resume above to extract skills." />
            ) : (
              documents.map((doc) => (
                <div key={doc.id} className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="h-4 w-4 text-[#4C8DFF] shrink-0" />
                      <p className="text-sm font-medium truncate">{doc.filename}</p>
                      <Badge variant="success"><ShieldCheck className="h-3 w-3" /> {doc.verification_status}</Badge>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      {doc.upload_timestamp ? format(new Date(doc.upload_timestamp), 'MMM d, yyyy h:mm a') : 'recently'} · {doc.parsed_metadata?.skills_count ?? 0} skills
                    </p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => deleteDocMutation.mutate(doc.id)} aria-label="Delete document">
                    <Trash2 className="h-3.5 w-3.5 text-red-400" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top Missing Skills</CardTitle>
            <Badge variant="warning">Gap Analysis</Badge>
          </CardHeader>
          <CardContent>
            {missingSkillCounts.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No skill gaps detected across recent listings.</p>
            ) : (
              <div className="space-y-2">
                {missingSkillCounts.map(([sk, cnt]) => (
                  <div key={sk} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <span className="inline-flex items-center gap-2 text-xs font-medium"><AlertTriangle className="h-3.5 w-3.5 text-amber-400" />{sk}</span>
                    <span className="text-xs font-mono text-[var(--text-muted)]">{cnt} role{cnt > 1 ? 's' : ''}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Projects */}
      <Card>
        <CardHeader><CardTitle>Verified Projects ({projects.length})</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(e) => { e.preventDefault(); if (newProjTitle.trim() && newProjDesc.trim()) addProjMutation.mutate(); }} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4"><Input label="Project Title" placeholder="JobPilot AI Platform" value={newProjTitle} onChange={(e) => setNewProjTitle(e.target.value)} /></div>
            <div className="md:col-span-6"><Textarea label="Description" placeholder="Built FastAPI + Playwright job automation pipeline..." value={newProjDesc} onChange={(e) => setNewProjDesc(e.target.value)} className="min-h-[42px]" /></div>
            <div className="md:col-span-2"><Button type="submit" className="w-full" loading={addProjMutation.isPending} icon={<Plus className="h-4 w-4" />}>Add</Button></div>
          </form>

          {projects.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No projects added yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {projects.map((p) => (
                <div key={p.id} className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold flex items-center gap-1.5"><Briefcase className="h-3.5 w-3.5 text-[#7657FF] shrink-0" /><span className="truncate">{p.title}</span></p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">{p.description}</p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => deleteProjMutation.mutate(p.id)} aria-label="Delete project"><Trash2 className="h-3.5 w-3.5 text-red-400" /></Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
