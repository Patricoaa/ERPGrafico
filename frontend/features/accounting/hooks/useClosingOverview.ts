import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { accountingApi } from '../api/accountingApi'
import { ACCOUNTING_PERIODS_QUERY_KEY } from './queryKeys'

/**
 * The 12 months of a fiscal year (ADR-0216). The key hangs from the accounting periods one, so
 * closing and reopening mutations invalidate it; `refresh` covers changes made elsewhere (F29
 * wizard, a document opened in a workspace tab).
 */
export function useClosingOverview(year: number) {
    const queryClient = useQueryClient()
    const query = useQuery({
        queryKey: [...ACCOUNTING_PERIODS_QUERY_KEY, 'overview', year],
        queryFn: () => accountingApi.getClosingOverview(year),
        staleTime: 0,
    })

    const refresh = useCallback(
        () => void queryClient.invalidateQueries({ queryKey: ACCOUNTING_PERIODS_QUERY_KEY }),
        [queryClient],
    )

    return { months: query.data ?? null, isError: query.isError, refetch: query.refetch, refresh }
}
