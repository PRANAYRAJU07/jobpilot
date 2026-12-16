'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { profileApi, type ExperienceItem } from '@/lib/api/profile';
import { authApi } from '@/lib/api/auth';
import { SkillConstellation } from '@/components/signature/SkillConstellation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
  Save,
  User,
  GraduationCap,
  MapPin,
  Briefcase,
  Sparkles,
  Plus,
  Trash2,
  Link as LinkIcon,
} from 'lucide-react';

const DOMAIN_OPTIONS = ['AI_ML', 'DATA_SCIENCE', 'BACKEND_ENGINEERING', 'FULL_STACK', 'SOFTWARE_ENGINEERING', 'DEVOPS_CLOUD'];
const JOB_TYPE_OPTIONS = ['INTERNSHIP', 'FULL_TIME', 'CONTRACT', 'REMOTE'];

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: me } = useQuery({ queryKey: ['auth-me'], queryFn: authApi.getMe });
  const { data: profile, isLoading } = useQuery({ queryKey: ['profile'], queryFn: profileApi.getProfile });
  const { data: skills = [] } = useQuery({ queryKey: ['profile-skills'], queryFn: profileApi.getSkills });
  const { data: projects = [] } = useQuery({ queryKey: ['profile-projects'], queryFn: profileApi.getProjects });

  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [alertEmail, setAlertEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [github, setGithub] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [education, setEducation] = useState('');
  const [cgpa, setCgpa] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [salaryExpectation, setSalaryExpectation] = useState('');
  const [prefLocations, setPrefLocations] = useState('');
  const [prefRoles, setPrefRoles] = useState('');
  const [prefJobTypes, setPrefJobTypes] = useState<string[]>([]);
  const [domainFocus, setDomainFocus] = useState<string[]>([]);
  const [minMatchScore, setMinMatchScore] = useState('60');
  const [dailyLimit, setDailyLimit] = useState('10');
  const [experiences, setExperiences] = useState<ExperienceItem[]>([]);

  const [newSkill, setNewSkill] = useState('');
  const [newSkillCat, setNewSkillCat] = useState('AI/ML & Data Science');
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [newExpRole, setNewExpRole] = useState('');
  const [newExpCompany, setNewExpCompany] = useState('');
  const [newExpPeriod, setNewExpPeriod] = useState('');

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || '');
    setHeadline(profile.headline || '');
    setAlertEmail(profile.alert_email || me?.email || '');
    setPhone(profile.phone || '');
    setLocation(profile.location || '');
    setGithub(profile.github || '');
    setLinkedin(profile.linkedin || '');
    setEducation(profile.education || '');
    setCgpa(profile.cgpa != null ? String(profile.cgpa) : '');
    setGraduationYear(profile.graduation_year != null ? String(profile.graduation_year) : '');
    setSalaryExpectation(profile.salary_expectation || '');
    setPrefLocations((profile.preferred_locations || []).join(', '));
    setPrefRoles((profile.preferred_roles || []).join(', '));
    setPrefJobTypes(profile.preferred_job_types || []);
    setDomainFocus(profile.domain_focus || []);
    setMinMatchScore(String(profile.min_match_score ?? 60));
    setDailyLimit(String(profile.daily_application_limit ?? 10));
    setExperiences(profile.experience_summary || []);
  }, [profile, me]);

  const updateMutation = useMutation({
    mutationFn: (overrideExp?: ExperienceItem[]) =>
      profileApi.updateProfile({
        full_name: fullName.trim() || 'Candidate',
        headline: headline.trim() || undefined,
        alert_email: alertEmail.trim() || undefined,
        phone: phone.trim() || undefined,
        location: location.trim() || undefined,
        github: github.trim() || undefined,
        linkedin: linkedin.trim() || undefined,
        education: education.trim() || undefined,
        cgpa: cgpa ? parseFloat(cgpa) : undefined,
        graduation_year: graduationYear ? parseInt(graduationYear, 10) : undefined,
        salary_expectation: salaryExpectation.trim() || undefined,
        preferred_locations: prefLocations.split(',').map((s) => s.trim()).filter(Boolean),
        preferred_roles: prefRoles.split(',').map((s) => s.trim()).filter(Boolean),
        preferred_job_types: prefJobTypes,
        domain_focus: domainFocus,
        min_match_score: parseInt(minMatchScore, 10) || 60,
        daily_application_limit: parseInt(dailyLimit, 10) || 10,
        experience_summary: overrideExp ?? experiences,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
      queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
      toast({ title: 'Profile & preferences saved', type: 'success' });
    },
    onError: (err: any) => toast({ title: 'Save failed', description: err.response?.data?.detail, type: 'error' }),
  });

  const addSkillMutation = useMutation({
    mutationFn: () => profileApi.addSkill(newSkill.trim(), newSkillCat),
    onSuccess: () => {
      setNewSkill('');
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

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const initials = fullName
    ? fullName.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
    : 'JP';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div>
            <h1 className="editorial-heading text-3xl text-[var(--text-primary)]">{fullName || 'Candidate Profile'}</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {me?.email || profile?.alert_email} {headline ? `· ${headline}` : ''}
            </p>
          </div>
        </div>
        <Button variant="brutal" onClick={() => updateMutation.mutate(undefined)} loading={updateMutation.isPending} icon={<Save className="h-4 w-4" />}>
          Save Profile &amp; Preferences
        </Button>
      </div>

      {/* Personal & Education */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-indigo-400" /> Personal Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Professional Headline" placeholder="AI/ML & Full-Stack Engineer" value={headline} onChange={(e) => setHeadline(e.target.value)} />
            <Input label="Notification Email (Gmail / Alerts)" type="email" placeholder="your.gmail@gmail.com" value={alertEmail} onChange={(e) => setAlertEmail(e.target.value)} hint="Every account can set its own Gmail ID for job match alerts." />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Phone" placeholder="+91 9876543210" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <Input label="Current Location" placeholder="Hyderabad, India" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="GitHub URL" placeholder="https://github.com/username" value={github} onChange={(e) => setGithub(e.target.value)} leftIcon={<LinkIcon className="h-3.5 w-3.5" />} />
              <Input label="LinkedIn URL" placeholder="https://linkedin.com/in/username" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} leftIcon={<LinkIcon className="h-3.5 w-3.5" />} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-indigo-400" /> Education &amp; Career Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input label="Degree / University" placeholder="B.Tech Computer Science" value={education} onChange={(e) => setEducation(e.target.value)} />
            <div className="grid grid-cols-3 gap-3">
              <Input label="CGPA" type="number" step="0.01" placeholder="8.7" value={cgpa} onChange={(e) => setCgpa(e.target.value)} />
              <Input label="Grad Year" type="number" placeholder="2027" value={graduationYear} onChange={(e) => setGraduationYear(e.target.value)} />
              <Input label="Salary Target" placeholder="12-18 LPA / $120k" value={salaryExpectation} onChange={(e) => setSalaryExpectation(e.target.value)} />
            </div>
            <Input
              label="Preferred Locations (comma-separated)"
              placeholder="Hyderabad, Bengaluru, Remote"
              value={prefLocations}
              onChange={(e) => setPrefLocations(e.target.value)}
              leftIcon={<MapPin className="h-3.5 w-3.5" />}
            />
            <Input
              label="Preferred Roles (comma-separated)"
              placeholder="AI/ML Engineer, Backend Developer, SDE Intern"
              value={prefRoles}
              onChange={(e) => setPrefRoles(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Min Match Score (%)" type="number" min={0} max={100} value={minMatchScore} onChange={(e) => setMinMatchScore(e.target.value)} />
              <Input label="Daily Auto-Apply Limit" type="number" min={1} max={100} value={dailyLimit} onChange={(e) => setDailyLimit(e.target.value)} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Job Types & Domain Focus */}
      <Card>
        <CardHeader>
          <CardTitle>Job Types &amp; Domain Focus</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Preferred Employment Types</p>
            <div className="flex flex-wrap gap-2">
              {JOB_TYPE_OPTIONS.map((jt) => {
                const active = prefJobTypes.includes(jt);
                return (
                  <button
                    key={jt}
                    type="button"
                    onClick={() => toggleItem(prefJobTypes, setPrefJobTypes, jt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      active ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {jt.replace(/_/g, ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Target Engineering Domains</p>
            <div className="flex flex-wrap gap-2">
              {DOMAIN_OPTIONS.map((dom) => {
                const active = domainFocus.includes(dom);
                return (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => toggleItem(domainFocus, setDomainFocus, dom)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      active ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {dom.replace(/_/g, ' ')}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Skills */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-400" /> Skills ({skills.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newSkill.trim()) addSkillMutation.mutate();
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-5">
              <Input label="Skill Name" placeholder="e.g. FastAPI, React, Docker" value={newSkill} onChange={(e) => setNewSkill(e.target.value)} />
            </div>
            <div className="sm:col-span-5">
              <Select label="Category" value={newSkillCat} onChange={(e) => setNewSkillCat(e.target.value)}>
                <option>AI/ML &amp; Data Science</option>
                <option>Backend &amp; Systems</option>
                <option>Frontend &amp; Web</option>
                <option>Cloud &amp; DevOps</option>
                <option>Custom</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" className="w-full" loading={addSkillMutation.isPending} icon={<Plus className="h-4 w-4" />}>
                Add
              </Button>
            </div>
          </form>

          <SkillConstellation skills={skills} onDeleteSkill={(id) => deleteSkillMutation.mutate(id)} />
        </CardContent>
      </Card>

      {/* Experience & Projects */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-indigo-400" /> Experience ({experiences.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input placeholder="Role (e.g. ML Intern)" value={newExpRole} onChange={(e) => setNewExpRole(e.target.value)} />
              <Input placeholder="Company" value={newExpCompany} onChange={(e) => setNewExpCompany(e.target.value)} />
              <div className="flex gap-2">
                <Input placeholder="2025 - Present" value={newExpPeriod} onChange={(e) => setNewExpPeriod(e.target.value)} />
                <Button
                  size="md"
                  onClick={() => {
                    if (!newExpRole.trim() || !newExpCompany.trim()) return;
                    const next = [...experiences, { role: newExpRole.trim(), company: newExpCompany.trim(), period: newExpPeriod.trim() || 'Present' }];
                    setExperiences(next);
                    setNewExpRole('');
                    setNewExpCompany('');
                    setNewExpPeriod('');
                    updateMutation.mutate(next);
                  }}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {experiences.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No experience entries added yet.</p>
            ) : (
              <div className="space-y-2">
                {experiences.map((exp, i) => (
                  <div key={i} className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{exp.role}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {exp.company} · {exp.period}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = experiences.filter((_, idx) => idx !== i);
                        setExperiences(next);
                        updateMutation.mutate(next);
                      }}
                      className="text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Projects ({projects.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newProjTitle.trim() && newProjDesc.trim()) addProjMutation.mutate();
              }}
              className="space-y-2"
            >
              <Input placeholder="Project Title" value={newProjTitle} onChange={(e) => setNewProjTitle(e.target.value)} />
              <div className="flex gap-2 items-start">
                <Textarea placeholder="Short summary of architecture & impact..." value={newProjDesc} onChange={(e) => setNewProjDesc(e.target.value)} className="min-h-[42px]" />
                <Button type="submit" loading={addProjMutation.isPending}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>
            {projects.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No projects added yet.</p>
            ) : (
              <div className="space-y-2">
                {projects.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{p.title}</p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">{p.description}</p>
                    </div>
                    <button type="button" onClick={() => deleteProjMutation.mutate(p.id)} className="text-[var(--text-muted)] hover:text-red-400 cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
