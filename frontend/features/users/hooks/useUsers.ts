import { useQuery } from '@tanstack/react-query'
import { usersApi } from "../api/usersApi"
import { USER_KEYS } from './queryKeys'
import type { FilterState } from '@/components/shared'
import { staleTime } from '@/lib/query-config'

export function useUsers(filters?: FilterState & { page?: number; page_size?: number }) {
    const { page = 1, page_size = 50, ...restFilters } = filters || {}
    const activeFilters = { page, page_size, ...restFilters }

    const { data: pageData, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: [...USER_KEYS.lists(), activeFilters],
        queryFn: async () => {
            return await usersApi.getUsers(activeFilters)
        },
        staleTime: staleTime.slow,
    })

    return {
        page: pageData,
        users: pageData?.results ?? [],
        isLoading,
        isRefetching: isFetching && !isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        error,
        refetch,
    }
}
