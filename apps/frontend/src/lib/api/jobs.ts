import { apiClient } from './client';

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string | null;
  description: string | null;
  status: string;
  source: string;
  url: string | null;
  apply_url?: string | null;
  employment_type: string | null;
  posted_at: string | null;
  created_at: string;
  updated_at: string;
  country?: string | null;
  city?: string | null;
  work_mode?: string | null;
  experience_min_years?: number | null;
  experience_max_years?: number | null;
  salary_min?: number | null;
  salary_max?: number | null;
  currency?: string | null;
  salary_text?: string | null;
  last_verified_at?: string | null;
  source_type?: string | null;
  provenance?: Array<{ source?: string; url?: string; apply_url?: string; seen_at?: string }> | null;
  is_expired?: boolean | null;
  eligibility_badge?: 'ELIGIBLE' | 'POTENTIALLY_ELIGIBLE' | 'NOT_ENOUGH_INFORMATION' | 'INELIGIBLE' | string;
  recommendation_reasons?: string[];
  is_applied?: boolean;
  direct_apply_url?: string | null;
  is_internship?: boolean | null;
  is_fresh?: boolean | null;
  is_genuine?: boolean | null;
  genuineness_score?: number | null;
  domain_category?: string | null;
  role_level?: string | null;
  raw_jd: Record<string, any> | null;
}

export interface ParsedNLFilters {
  original_query?: string;
  fts_terms?: string[];
  skills?: string[];
  is_internship?: boolean | null;
  role_level?: string | null;
  work_mode?: string | null;
  country?: string | null;
  location_city?: string | null;
  grad_year?: number | null;
  has_salary?: boolean;
  domain?: string | null;
}

export interface JobsResponse {
  total: number;
  jobs: Job[];
  skip: number;
  limit: number;
  parsed_filters?: ParsedNLFilters | null;
}

export interface SavedSearchItem {
  id: string;
  name: string;
  query: string | null;
  filters: Record<string, any> | null;
  alert_enabled: boolean;
  created_at: string;
}

export interface SearchHistoryItem {
  id: string;
  query: string;
  parsed_filters?: ParsedNLFilters | null;
  result_count: number;
  created_at: string;
}

export interface JobStats {
  total_jobs: number;
  matched_jobs: number;
  high_match_jobs: number;
  fresh_jobs?: number;
  total_applications: number;
  india_jobs?: number;
  hyderabad_jobs?: number;
  internship_jobs?: number;
}

export interface JobAnalytics {
  by_source: Array<{ source: string; count: number }>;
  by_domain: Array<{ domain: string; count: number }>;
  score_distribution: Array<{ label: string; count: number }>;
  pipeline_funnel: Array<{ stage: string; count: number }>;
}

export interface WhyJob {
  job_id: string;
  title: string;
  company: string;
  apply_url?: string | null;
  relevance_score: number | null;
  domain_category?: string | null;
  domain_suitable?: boolean;
  is_genuine?: boolean;
  genuineness_score?: number;
  genuineness_reasons?: string[];
  cross_validation_passed?: boolean;
  matched_requirements: Array<{ skill: string; evidence: string[] }>;
  missing_requirements: string[];
  matched_skills: string[];
  missing_skills: string[];
}

export const jobsApi = {
  getJobs: async (params?: {
    q?: string;
    nl?: boolean;
    company?: string;
    source?: string;
    status?: string;
    domain?: string;
    country?: string;
    location_city?: string;
    role_level?: string;
    work_mode?: string;
    grad_year?: number;
    min_salary?: number;
    skills?: string;
    min_score?: number;
    is_internship?: boolean;
    fresh_only?: boolean;
    genuine_only?: boolean;
    include_expired?: boolean;
    exclude_applied?: boolean;
    sort_by?: string;
    record_history?: boolean;
    skip?: number;
    limit?: number;
  }): Promise<JobsResponse> => {
    const response = await apiClient.get('/jobs/', { params });
    return response.data;
  },
  getJob: async (id: string): Promise<Job> => {
    const response = await apiClient.get(`/jobs/${id}`);
    return response.data;
  },
  getWhyJob: async (id: string): Promise<WhyJob> => {
    const response = await apiClient.get(`/jobs/${id}/why`);
    return response.data;
  },
  notifyJob: async (id: string) => {
    const response = await apiClient.post(`/jobs/${id}/notify`);
    return response.data;
  },
  triggerSearch: async () => {
    const response = await apiClient.post('/jobs/search');
    return response.data;
  },
  getStats: async (): Promise<JobStats> => {
    const response = await apiClient.get('/jobs/stats');
    return response.data;
  },
  getAnalytics: async (): Promise<JobAnalytics> => {
    const response = await apiClient.get('/jobs/analytics');
    return response.data;
  },
  getSaved: async (): Promise<{ saved_ids: string[]; jobs: Job[] }> => {
    const response = await apiClient.get('/jobs/saved');
    return response.data;
  },
  saveJob: async (id: string) => {
    const response = await apiClient.post(`/jobs/${id}/save`);
    return response.data;
  },
  unsaveJob: async (id: string) => {
    const response = await apiClient.delete(`/jobs/${id}/save`);
    return response.data;
  },
  getSavedSearches: async (): Promise<SavedSearchItem[]> => {
    const response = await apiClient.get('/jobs/saved-searches');
    return response.data;
  },
  createSavedSearch: async (payload: { name: string; query?: string; filters?: Record<string, any>; alert_enabled?: boolean }): Promise<SavedSearchItem> => {
    const response = await apiClient.post('/jobs/saved-searches', payload);
    return response.data;
  },
  deleteSavedSearch: async (id: string) => {
    const response = await apiClient.delete(`/jobs/saved-searches/${id}`);
    return response.data;
  },
  getSearchHistory: async (): Promise<SearchHistoryItem[]> => {
    const response = await apiClient.get('/jobs/search-history');
    return response.data;
  },
  clearSearchHistory: async () => {
    const response = await apiClient.delete('/jobs/search-history');
    return response.data;
  },
};
