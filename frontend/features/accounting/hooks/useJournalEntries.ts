import type { DocumentRef } from "@/features/documents"
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showApiError } from '@/lib/errors'
import { accountingApi } from '../api/accountingApi'
import { LEDGER_QUERY_KEY } from './useLedger'
import { ACCOUNTS_QUERY_KEY } from './useAccounts'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import type { FilterState } from '@/components/shared'

import { JOURNAL_ENTRIES_QUERY_KEY } from './queryKeys'
import { staleTime } from '@/lib/query-config'

export { JOURNAL_ENTRIES_QUERY_KEY }

export interface JournalEntry {
    id: number
    number: string
    display_id: string
    date: string
    description: string
    status: string
    is_manual: boolean
    reversal_of?: {
        id: number
        display_id: string
    } | null
    items?: Array<{
        id: number
        account: number
        account_code: string
        account_name: string
        partner: number | null
        label: string
        debit: number
        credit: number
    }>
    /** Documento origen como DocumentRef (ADR-0083 U6; reemplaza `source_documents`). */
    source_document?: DocumentRef | null
    source_content_type_id?: number | null
    source_object_id?: number | null
}

export function useJournalEntry(id: string | number | undefined) {
    return useQuery({
        queryKey: [...JOURNAL_ENTRIES_QUERY_KEY, 'detail', id],
        queryFn: async () => {
            const data = await accountingApi.getEntry(id as string | number)
            return data as JournalEntry
        },
        staleTime: staleTime.standard,
        enabled: !!id,
    })
}

/** Journal entry list params (no paging): shared by the rows and their groups (ADR-0158 §7). */
export function journalEntryListParams(filters: FilterState): Record<string, unknown> {
    const params: Record<string, unknown> = {}
    if (filters.status) params['status'] = filters.status
    if (filters.search) params['search'] = filters.search
    if (filters.date_from) params['date_after'] = filters.date_from
    if (filters.date_to) params['date_before'] = filters.date_to
    if (filters.date_after) params['date_after'] = filters.date_after
    if (filters.date_before) params['date_before'] = filters.date_before
    if (filters.ordering) params['ordering'] = filters.ordering
    return params
}

export function useJournalEntries(filters?: FilterState & { page?: number; page_size?: number }, enabled = true) {
    const { page = 1, page_size = 50, ...restFilters } = filters || {}
    const { data: pageData, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: [...JOURNAL_ENTRIES_QUERY_KEY, { page, page_size, ...restFilters }],
        queryFn: () => accountingApi.getEntries({ page, page_size, ...journalEntryListParams(restFilters) }),
        staleTime: staleTime.standard,
        enabled,
    })

    return {
        page: pageData,
        entries: (pageData?.results ?? []) as JournalEntry[],
        isLoading,
        isRefetching: isFetching && !isLoading,
        isError,
        error,
        refetch,
    }
}

export function usePostJournalEntry(options?: { onSuccess?: () => void }) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const postEntryMutation = useMutation({
        mutationFn: (id: number) => accountingApi.postEntry(id),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [JOURNAL_ENTRIES_QUERY_KEY])
            toast.success('Asiento publicado exitosamente')
            options?.onSuccess?.()
        },
        onError: (error: Error) => showApiError(error, 'Error al publicar el asiento'),
    })
    return { postEntry: postEntryMutation.mutateAsync, isPostingEntry: postEntryMutation.isPending }
}

export function useReverseJournalEntry(options?: { onSuccess?: () => void }) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const reverseEntryMutation = useMutation({
        mutationFn: (id: number) => accountingApi.reverseEntry(id),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [JOURNAL_ENTRIES_QUERY_KEY])
            toast.success('Asiento de reversión creado exitosamente')
            options?.onSuccess?.()
        },
        onError: (error: Error) => showApiError(error, 'Error al reversar el asiento'),
    })
    return { reverseEntry: reverseEntryMutation.mutateAsync, isReversingEntry: reverseEntryMutation.isPending }
}

export function useDeleteJournalEntry(options?: { onSuccess?: () => void }) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const deleteEntryMutation = useMutation({
        mutationFn: (id: number) => accountingApi.deleteEntry(id),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [[LEDGER_QUERY_KEY], JOURNAL_ENTRIES_QUERY_KEY, ACCOUNTS_QUERY_KEY])
            toast.success('Asiento eliminado correctamente')
            options?.onSuccess?.()
        },
        onError: (error: Error) => showApiError(error, 'Error al eliminar el asiento'),
    })
    return { deleteEntry: deleteEntryMutation.mutateAsync, isDeletingEntry: deleteEntryMutation.isPending }
}
