import { apiClient } from './client';

export interface ApplicationJobSummary {
  id: string;
  title: string;
  company: string;
  location: string | null;
  source: string;
  apply_url: string | null;
  url: string | null;
  employment_type: string | null;
  relevance_score: number | null;
}

export interface SubmissionEvidenceItem {
  id: string;
  url: string;
  confirmation_text: string | null;
  screenshot_path: string | null;
  timestamp: string;
}

export interface Application {
  id: string;
  user_id: string;
  job_id: string;
  status: string;
  stage: string;
  auto_submit: boolean;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
  error_message: string | null;
  error_type: string | null;
  retry_count: number;
  notes: string | null;
  reminder_at: string | null;
  match_score: number | null;
  events_count: number;
  job: ApplicationJobSummary | null;
  evidence: SubmissionEvidenceItem[];
  already_exists?: boolean;
}

export interface ApplicationEvent {
  id: string;
  application_id: string;
  previous_state: string | null;
  new_state: string;
  reason: string | null;
  timestamp: string;
}

export const applicationsApi = {
  getApplications: async (): Promise<Application[]> => {
    const response = await apiClient.get('/applications/');
    return response.data;
  },
  getApplication: async (id: string): Promise<Application> => {
    const response = await apiClient.get(`/applications/${id}`);
    return response.data;
  },
  createApplication: async (payload: {
    job_id: string;
    auto_submit?: boolean;
    confirm_submission?: boolean;
    notes?: string;
    stage?: string;
  }): Promise<Application> => {
    const response = await apiClient.post('/applications/', payload);
    return response.data;
  },
  updateApplication: async (
    id: string,
    patch: { stage?: string; notes?: string; reminder_at?: string | null }
  ): Promise<Application> => {
    const response = await apiClient.patch(`/applications/${id}`, patch);
    return response.data;
  },
  getEvents: async (id: string): Promise<ApplicationEvent[]> => {
    const response = await apiClient.get(`/applications/${id}/events`);
    return response.data;
  },
  start: async (id: string, confirmSubmission: boolean = true) => {
    const response = await apiClient.post(`/applications/${id}/start`, {
      confirm_submission: confirmSubmission,
    });
    return response.data;
  },
  approve: async (id: string) => {
    const response = await apiClient.post(`/applications/${id}/approve`);
    return response.data;
  },
  pause: async (id: string) => {
    const response = await apiClient.post(`/applications/${id}/pause`);
    return response.data;
  },
  resume: async (id: string) => {
    const response = await apiClient.post(`/applications/${id}/resume`);
    return response.data;
  },
  cancel: async (id: string) => {
    const response = await apiClient.post(`/applications/${id}/cancel`);
    return response.data;
  },
};
