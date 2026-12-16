import { apiClient } from './client';

export interface EmployeeContact {
  id: string;
  company_id: string | null;
  company_name: string;
  full_name: string;
  photo_url: string | null;
  job_title: string | null;
  department: string | null;
  skills: string[];
  profile_url: string | null;
  company_profile_url: string | null;
  location: string | null;
  education: string | null;
  data_source: string;
  source_url: string | null;
  last_verified_at: string | null;
  verification_confidence: number;
  profile_status: 'VERIFIED_CURRENT' | 'PUBLICLY_LISTED_UNCONFIRMED' | 'FORMER' | 'UNKNOWN' | string;
  has_verified_email: boolean;
  public_contact_email: string | null;
  relevance_score: number;
  relevance_reasons: string[];
  is_user_contact: boolean;
}

export interface OutreachItem {
  id: string;
  status: string;
  channel: string;
  recipient_email: string | null;
  subject: string | null;
  message_body: string | null;
  delivery_status: string | null;
  notes: string | null;
  follow_up_at: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  employee: {
    id: string;
    full_name: string;
    company_name: string;
    job_title: string | null;
    department: string | null;
    profile_url: string | null;
    public_contact_email: string | null;
    profile_status: string;
  } | null;
  job: {
    id: string;
    title: string;
    company: string;
    apply_url: string | null;
  } | null;
  events: Array<{
    id: string;
    previous_status: string | null;
    new_status: string;
    note: string | null;
    timestamp: string;
  }>;
}

export const networkApi = {
  getMeta: async (): Promise<{ statuses: string[]; formats: string[]; tones: string[]; departments: string[] }> => {
    const res = await apiClient.get('/network/meta');
    return res.data;
  },
  getDashboard: async () => {
    const res = await apiClient.get('/network/dashboard');
    return res.data;
  },
  searchEmployees: async (params?: {
    company?: string;
    company_id?: string;
    q?: string;
    department?: string;
    location?: string;
    job_id?: string;
    skip?: number;
    limit?: number;
  }): Promise<{ total: number; employees: EmployeeContact[] }> => {
    const res = await apiClient.get('/network/employees', { params });
    return res.data;
  },
  addEmployee: async (payload: {
    company_name: string;
    company_id?: string;
    full_name: string;
    job_title?: string;
    department?: string;
    skills?: string[];
    profile_url?: string;
    location?: string;
    education?: string;
    public_contact_email?: string;
  }): Promise<EmployeeContact> => {
    const res = await apiClient.post('/network/employees', payload);
    return res.data;
  },
  discoverCompanyEmployees: async (companyId: string, limit = 10) => {
    const res = await apiClient.post(`/network/companies/${companyId}/discover`, null, { params: { limit } });
    return res.data;
  },
  composeMessage: async (payload: {
    employee_id: string;
    job_id?: string;
    format_type: string;
    tone: string;
    include_job_url?: boolean;
    action?: string;
    existing_body?: string;
  }) => {
    const res = await apiClient.post('/network/compose', payload);
    return res.data;
  },
  saveDraft: async (payload: {
    employee_id: string;
    job_id?: string;
    format_type: string;
    tone: string;
    subject?: string;
    body: string;
    resume_id?: string;
    include_job_url?: boolean;
  }) => {
    const res = await apiClient.post('/network/drafts', payload);
    return res.data;
  },
  listOutreach: async (status?: string): Promise<{ outreaches: OutreachItem[] }> => {
    const res = await apiClient.get('/network/outreach', { params: status ? { status } : undefined });
    return res.data;
  },
  createOutreach: async (payload: {
    employee_id: string;
    job_id?: string;
    draft_id?: string;
    status?: string;
    channel?: string;
    recipient_email?: string;
    subject?: string;
    message_body?: string;
    notes?: string;
  }) => {
    const res = await apiClient.post('/network/outreach', payload);
    return res.data;
  },
  updateOutreach: async (
    outreachId: string,
    payload: { status?: string; notes?: string; follow_up_at?: string; subject?: string; message_body?: string }
  ) => {
    const res = await apiClient.patch(`/network/outreach/${outreachId}`, payload);
    return res.data;
  },
  sendOutreach: async (
    outreachId: string,
    payload: { confirm_send: boolean; recipient_email?: string; subject?: string; body?: string; resume_id?: string }
  ) => {
    const res = await apiClient.post(`/network/outreach/${outreachId}/send`, payload);
    return res.data;
  },
  deleteOutreach: async (outreachId: string) => {
    const res = await apiClient.delete(`/network/outreach/${outreachId}`);
    return res.data;
  },
};
