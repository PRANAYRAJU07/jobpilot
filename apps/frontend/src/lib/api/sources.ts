import { apiClient } from './client';

export interface JobSource {
  id: string;
  company: string;
  source_type: string;
  career_url: string;
  external_company_id: string;
  enabled: boolean;
  status: string;
  country_focus?: string | null;
  tags?: string[] | null;
  scan_interval_minutes: number;
  last_scan_at: string | null;
  last_success_at: string | null;
  last_error_at: string | null;
  last_error: string | null;
  jobs_found: number | null;
  consecutive_errors?: number;
  rate_limited_until?: string | null;
  category?: string | null;
  website?: string | null;
  integration_method?: string | null;
  endpoint_url?: string | null;
  auth_required?: boolean;
  auth_type?: string | null;
  access_restrictions?: string | null;
  last_duration_ms?: number | null;
  avg_duration_ms?: number | null;
  total_scans?: number;
  error_count?: number;
  last_http_status?: number | null;
  next_scan_at?: string | null;
  last_job_discovered_at?: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface CreateSourceInput {
  company: string;
  source_type: string;
  external_company_id: string;
  career_url: string;
  country_focus?: string;
  scan_interval_minutes?: number;
  tags?: string[];
}

export interface AutomationStatus {
  discovery_paused: boolean;
  applications_paused: boolean;
  user_auto_apply_enabled: boolean;
  daily_application_limit: number;
}

export const sourcesApi = {
  getSources: async (): Promise<JobSource[]> => {
    const response = await apiClient.get('/sources/');
    return response.data;
  },
  createSource: async (data: CreateSourceInput): Promise<JobSource> => {
    const response = await apiClient.post('/sources/', data);
    return response.data;
  },
  triggerScan: async (id: string) => {
    const response = await apiClient.post(`/sources/${id}/scan`);
    return response.data;
  },
  scanAll: async () => {
    const response = await apiClient.post('/sources/scan-all');
    return response.data;
  },
  toggleSource: async (id: string, enabled: boolean) => {
    const response = await apiClient.post(`/sources/${id}/toggle`, null, { params: { enabled } });
    return response.data;
  },
  deleteSource: async (id: string) => {
    const response = await apiClient.delete(`/sources/${id}`);
    return response.data;
  },
  getHealthSummary: async () => {
    const response = await apiClient.get('/sources/health-summary');
    return response.data;
  },
  getHealthLogs: async (sourceId: string) => {
    const response = await apiClient.get(`/sources/${sourceId}/health-logs`);
    return response.data;
  },
  getAutomationStatus: async (): Promise<AutomationStatus> => {
    const response = await apiClient.get('/sources/automation-status');
    return response.data;
  },
  controlAutomation: async (action: string): Promise<AutomationStatus> => {
    const response = await apiClient.post('/sources/automation-control', { action });
    return response.data;
  },
};

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: string;
  priority: string;
  read: boolean;
  created_at: string;
  payload?: Record<string, any> | null;
  application_id?: string | null;
  job_id?: string | null;
}

export interface NotificationPreferences {
  user_id?: string;
  job_match_enabled: boolean;
  application_updates_enabled: boolean;
  interview_enabled: boolean;
  assessment_enabled: boolean;
  action_required_enabled: boolean;
  rejection_enabled: boolean;
  offer_enabled: boolean;
  system_enabled: boolean;
  daily_summary_enabled: boolean;
  web_push_enabled: boolean;
  in_app_enabled: boolean;
  email_enabled: boolean;
  whatsapp_enabled: boolean;
  alert_email?: string | null;
  whatsapp_number?: string | null;
  min_match_score_threshold?: number;
  fresh_only_alerts?: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  timezone: string;
  user_login_email?: string;
  smtp_configured?: boolean;
}

export const notificationsApi = {
  getNotifications: async (): Promise<Notification[]> => {
    const response = await apiClient.get('/notifications');
    return response.data;
  },
  markRead: async (id: string) => {
    const response = await apiClient.post(`/notifications/${id}/read`);
    return response.data;
  },
  markAllRead: async () => {
    const response = await apiClient.post('/notifications/read-all');
    return response.data;
  },
  deleteNotification: async (id: string) => {
    const response = await apiClient.delete(`/notifications/${id}`);
    return response.data;
  },
  getPreferences: async (): Promise<NotificationPreferences> => {
    const response = await apiClient.get('/notifications/preferences');
    return response.data;
  },
  updatePreferences: async (data: Partial<NotificationPreferences>): Promise<NotificationPreferences> => {
    const response = await apiClient.put('/notifications/preferences', data);
    return response.data;
  },
  sendTestAlert: async () => {
    const response = await apiClient.post('/notifications/test-alert');
    return response.data;
  },
};

export interface GmailConnection {
  id: string;
  user_id: string;
  email: string | null;
  connected: boolean;
  last_sync_at: string | null;
  history_id: string | null;
}

export interface SyncedEmail {
  id: string;
  provider_message_id: string;
  thread_id: string;
  sender: string | null;
  sender_domain: string | null;
  subject: string | null;
  snippet: string | null;
  received_at: string;
  classification: string;
  classification_confidence: number;
  application_id: string | null;
  job_id: string | null;
  is_read: boolean;
}

export interface InterviewItem {
  id: string;
  application_id: string;
  title: string;
  company: string | null;
  job_title: string | null;
  scheduled_at: string | null;
  timezone: string | null;
  meeting_url: string | null;
  platform: string | null;
  interviewer: string | null;
  status: string;
  created_at: string;
}

export interface AssessmentItem {
  id: string;
  application_id: string;
  company: string | null;
  job_title: string | null;
  platform: string | null;
  url: string | null;
  deadline: string | null;
  status: string;
  instructions_summary: string | null;
  created_at: string;
}

export const gmailApi = {
  getConnection: async (): Promise<GmailConnection | null> => {
    try {
      const response = await apiClient.get('/gmail/connection');
      return response.data;
    } catch {
      return null;
    }
  },
  getAuthUrl: async (): Promise<{ url: string }> => {
    const response = await apiClient.get('/gmail/auth-url');
    return response.data;
  },
  disconnect: async () => {
    const response = await apiClient.delete('/gmail/disconnect');
    return response.data;
  },
  syncNow: async () => {
    const response = await apiClient.post('/gmail/sync');
    return response.data;
  },
  getEmails: async (classification?: string): Promise<SyncedEmail[]> => {
    const response = await apiClient.get('/gmail/emails', {
      params: classification && classification !== 'ALL' ? { classification } : undefined,
    });
    return response.data;
  },
  getInterviews: async (): Promise<InterviewItem[]> => {
    const response = await apiClient.get('/gmail/interviews');
    return response.data;
  },
  updateInterviewStatus: async (id: string, status: string) => {
    const response = await apiClient.patch(`/gmail/interviews/${id}`, null, { params: { status } });
    return response.data;
  },
  getAssessments: async (): Promise<AssessmentItem[]> => {
    const response = await apiClient.get('/gmail/assessments');
    return response.data;
  },
  updateAssessmentStatus: async (id: string, status: string) => {
    const response = await apiClient.patch(`/gmail/assessments/${id}`, null, { params: { status } });
    return response.data;
  },
};

export interface ActivityFeedItem {
  id: string;
  type: string;
  title: string;
  summary: string;
  timestamp: string | null;
  meta?: Record<string, any>;
}

export const activityApi = {
  getActivity: async (limit: number = 50): Promise<ActivityFeedItem[]> => {
    const response = await apiClient.get('/activity', { params: { limit } });
    return response.data;
  },
};
