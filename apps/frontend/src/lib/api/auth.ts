import { apiClient } from './client';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
}

export const authApi = {
  login: async (credentials: { email: string; password: string }) => {
    const formData = new URLSearchParams();
    formData.append('username', credentials.email);
    formData.append('password', credentials.password);
    const response = await apiClient.post('/auth/login', formData, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    return response.data;
  },
  register: async (userData: { email: string; password: string }) => {
    const response = await apiClient.post('/auth/register', userData);
    return response.data;
  },
  getMe: async (): Promise<AuthUser> => {
    const response = await apiClient.get('/auth/me');
    return response.data;
  },
  changePassword: async (payload: { current_password: string; new_password: string }) => {
    const response = await apiClient.post('/auth/change-password', payload);
    return response.data;
  },
  deleteAccount: async (password: string) => {
    const response = await apiClient.delete('/auth/account', { data: { password } });
    return response.data;
  },
  getProfile: async () => {
    const response = await apiClient.get('/profile/');
    return response.data;
  },
};
