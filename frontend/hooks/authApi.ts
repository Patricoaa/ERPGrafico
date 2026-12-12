import api from '@/lib/api'
import type { AppGroup } from '@/types/entities'

interface LoginPayload {
  username: string
  password: string
}

interface LoginResponse {
  access: string
  refresh?: string
}

export type ThemePreference = 'light' | 'dark' | 'system'

export const authApi = {
  login: (payload: LoginPayload) =>
    api.post<LoginResponse>('token/', payload).then(r => r.data),
  getCurrentUser: () =>
    api.get<{ id: number; username: string; first_name: string; last_name: string; email: string; is_superuser: boolean; groups: AppGroup[]; permissions: string[]; theme: ThemePreference }>('/core/auth/me/').then(r => r.data),
  updateTheme: (theme: ThemePreference) =>
    api.patch<{ theme: ThemePreference }>('/core/auth/me/', { theme }).then(r => r.data),
  logout: () =>
    api.post('/logout/'),
}