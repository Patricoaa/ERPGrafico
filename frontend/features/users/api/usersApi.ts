import api from '@/lib/api'
import { toPage, type Page } from '@/lib/pagination'
import type { AppUser, AppGroup } from '@/types/entities'

export interface GetGroupsParams {
    kind?: 'ROLE' | 'TEAM'
    search?: string
    limit?: number
}

export type SodWarning = { rule: string; label: string; user: string }

export const usersApi = {
    getUsers: async (params?: Record<string, unknown>): Promise<Page<AppUser>> => {
        const res = await api.get('/core/users/', { params })
        return toPage(res.data, (params?.page as number) ?? 1, (params?.page_size as number) ?? 50)
    },
    getUser: (id: number | string) =>
        api.get<unknown>(`/core/users/${id}/`).then(r => r.data),
    createUser: (payload: Record<string, unknown>) =>
        api.post<unknown>('/core/users/', payload).then(r => r.data as AppUser & { sod_warnings?: SodWarning[] }),
    updateUser: (id: number, payload: Record<string, unknown>) =>
        api.patch<unknown>(`/core/users/${id}/`, payload).then(r => r.data as AppUser & { sod_warnings?: SodWarning[] }),
    getGroups: (params?: GetGroupsParams) =>
        api.get<unknown>('/core/groups/', { params: params as Record<string, unknown> }).then(r => r.data as { results?: AppGroup[] } | AppGroup[]),
    getGroup: (id: number | string) =>
        api.get<unknown>(`/core/groups/${id}/`).then(r => r.data as AppGroup),
    createGroup: (payload: Record<string, unknown>) =>
        api.post<AppGroup>('/core/groups/', payload).then(r => r.data),
    updateGroup: (id: number, payload: Record<string, unknown>) =>
        api.patch<AppGroup>(`/core/groups/${id}/`, payload).then(r => r.data),
    deleteGroup: (id: number) =>
        api.delete<unknown>(`/core/groups/${id}/`).then(() => undefined),
}
