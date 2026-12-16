import { apiClient } from './client';
import type { Job } from './jobs';

export interface CompanyItem {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  website: string | null;
  career_url: string;
  sector: string | null;
  hq_country: string | null;
  ats_provider: string | null;
  ats_slug: string | null;
  feed_url: string | null;
  github_org: string | null;
  integration_status: string;
  source_id: string | null;
  open_jobs_count?: number;
  employees_count?: number;
  source_status?: string | null;
  last_scan_at?: string | null;
}

export interface CompanyDetailResponse {
  company: CompanyItem;
  open_jobs: Job[];
  employees_count: number;
  insights: {
    total_open_positions: number;
    internship_count: number;
    remote_count: number;
    india_count: number;
  };
}

export const companiesApi = {
  list: async (params?: { q?: string; sector?: string; country?: string; status?: string; skip?: number; limit?: number }): Promise<{ total: number; companies: CompanyItem[] }> => {
    const res = await apiClient.get('/companies/', { params });
    return res.data;
  },
  getStats: async (): Promise<{ total_companies: number; active_feeds: number; career_link_only: number }> => {
    const res = await apiClient.get('/companies/stats');
    return res.data;
  },
  detectAts: async (career_url: string) => {
    const res = await apiClient.post('/companies/detect-ats', { career_url });
    return res.data;
  },
  onboard: async (payload: {
    name: string;
    career_url: string;
    sector?: string;
    hq_country?: string;
    ats_provider?: string;
    ats_slug?: string;
    github_org?: string;
    create_source?: boolean;
  }) => {
    const res = await apiClient.post('/companies/', payload);
    return res.data;
  },
  getDetail: async (companyIdOrSlug: string): Promise<CompanyDetailResponse> => {
    const res = await apiClient.get(`/companies/${companyIdOrSlug}`);
    return res.data;
  },
};
