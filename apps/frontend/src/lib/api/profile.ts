import { apiClient } from './client';
import { authApi } from './auth';

export { authApi };

export interface ExperienceItem {
  role: string;
  company: string;
  period: string;
  description?: string;
}

export interface CandidateProfile {
  id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  github: string | null;
  linkedin: string | null;
  education: string | null;
  cgpa: number | null;
  graduation_year: number | null;
  location?: string | null;
  headline?: string | null;
  salary_expectation?: string | null;
  experience_summary?: ExperienceItem[] | null;
  preferred_locations?: string[] | null;
  preferred_roles?: string[] | null;
  preferred_job_types?: string[] | null;
  domain_focus?: string[] | null;
  min_match_score?: number | null;
  daily_application_limit?: number | null;
  auto_apply_enabled?: boolean | null;
  alert_email?: string | null;
  whatsapp_number?: string | null;
  email_alerts_enabled?: boolean | null;
  whatsapp_alerts_enabled?: boolean | null;
  fresh_jobs_only?: boolean | null;
  max_job_age_hours?: number | null;
}

export interface CandidateSkill {
  id: string;
  profile_id: string;
  name: string;
  category: string | null;
  verification_status?: string;
  evidence?: string[];
}

export interface CandidateProject {
  id: string;
  profile_id: string;
  title: string;
  description: string;
}

export interface UploadedDocument {
  id: string;
  profile_id: string;
  filename: string;
  hash: string;
  upload_timestamp: string;
  document_type: string;
  verification_status: string;
  file_path?: string | null;
  parsed_metadata?: {
    skills_learned?: string[];
    skills_count?: number;
    projects_extracted?: number;
    inferred_domains?: string[];
    extracted_metadata?: Record<string, any>;
  } | null;
}

export interface ProfileUpdate {
  full_name: string;
  phone?: string;
  github?: string;
  linkedin?: string;
  education?: string;
  cgpa?: number;
  graduation_year?: number;
  location?: string;
  headline?: string;
  salary_expectation?: string;
  experience_summary?: ExperienceItem[];
  preferred_locations?: string[];
  preferred_roles?: string[];
  preferred_job_types?: string[];
  domain_focus?: string[];
  min_match_score?: number;
  daily_application_limit?: number;
  auto_apply_enabled?: boolean;
  alert_email?: string;
  whatsapp_number?: string;
  email_alerts_enabled?: boolean;
  whatsapp_alerts_enabled?: boolean;
  fresh_jobs_only?: boolean;
  max_job_age_hours?: number;
}

export const profileApi = {
  getProfile: async (): Promise<CandidateProfile> => {
    const response = await apiClient.get('/profile/');
    return response.data;
  },
  updateProfile: async (data: ProfileUpdate): Promise<CandidateProfile> => {
    const response = await apiClient.put('/profile/', data);
    return response.data;
  },
  getSkills: async (): Promise<CandidateSkill[]> => {
    try {
      const response = await apiClient.get('/profile/skills');
      return response.data;
    } catch {
      return [];
    }
  },
  addSkill: async (name: string, category: string = 'Custom'): Promise<CandidateSkill> => {
    const response = await apiClient.post('/profile/skills', { name, category });
    return response.data;
  },
  deleteSkill: async (skillId: string) => {
    const response = await apiClient.delete(`/profile/skills/${skillId}`);
    return response.data;
  },
  getProjects: async (): Promise<CandidateProject[]> => {
    try {
      const response = await apiClient.get('/profile/projects');
      return response.data;
    } catch {
      return [];
    }
  },
  addProject: async (title: string, description: string): Promise<CandidateProject> => {
    const response = await apiClient.post('/profile/projects', { title, description });
    return response.data;
  },
  deleteProject: async (projectId: string) => {
    const response = await apiClient.delete(`/profile/projects/${projectId}`);
    return response.data;
  },
  triggerRematch: async (sendAlerts: boolean = true) => {
    const response = await apiClient.post('/profile/re-match', null, {
      params: { send_alerts: sendAlerts },
    });
    return response.data;
  },
};

export const documentsApi = {
  uploadResume: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  getDocuments: async (): Promise<UploadedDocument[]> => {
    const response = await apiClient.get('/documents/');
    return response.data;
  },
  deleteDocument: async (id: string) => {
    const response = await apiClient.delete(`/documents/${id}`);
    return response.data;
  },
};
