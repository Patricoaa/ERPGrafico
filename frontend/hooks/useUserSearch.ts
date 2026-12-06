import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import type { AppUser } from '@/types/entities'
import { toPage } from '@/lib/pagination'
import { USER_KEYS } from '@/lib/lookup-query-keys'
import { staleTime } from '@/lib/query-config'

export function useUserSearch(search: string = "", enabled: boolean = true) {
    const query = useQuery({
        queryKey: USER_KEYS.list({ search }),
        queryFn: async () => {
            const params = new URLSearchParams()
            if (search) params.append("search", search)
            params.append("limit", "50")

            // The filters travel nested under `params`, as `usersApi.getUsers` sent them before (#496).
            const res = await api.get('/core/users/', { params: { params: Object.fromEntries(params) } })
            return toPage<AppUser>(res.data, 1, 50).results
        },
        enabled,
        staleTime: staleTime.stable,
    })

    return {
        users: query.data ?? [],
        loading: query.isLoading,
        isFetching: query.isFetching,
    }
}

export function useSingleUser(id: string | number | null) {
    const query = useQuery({
        queryKey: USER_KEYS.detail(id as string | number),
        queryFn: async () => {
            const res = await api.get<AppUser>(`/core/users/${id as string | number}/`)
            return res.data
        },
        enabled: !!id,
        staleTime: staleTime.stable,
    })

    return {
        user: query.data ?? null,
        loading: query.isLoading,
    }
}
