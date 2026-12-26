import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { inventoryApi } from '../api/inventoryApi'
import type { InventoryCountFilters } from '../types'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'

export const INVENTORY_COUNTS_QUERY_KEY = ['inventory', 'counts'] as const

export function useInventoryCounts(filters: InventoryCountFilters = {}) {
    const { page = 1, page_size = 50, ...rest } = filters
    const { data: page_, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: [...INVENTORY_COUNTS_QUERY_KEY, { page, page_size, ...rest }],
        queryFn: () => inventoryApi.getInventoryCounts({ page, page_size, ...rest }),
        staleTime: staleTime.standard,
    })
    return {
        page: page_,
        counts: page_?.results ?? [],
        totalCount: page_?.count ?? 0,
        isLoading, isFetching, isRefetching: isFetching && !isLoading, isError, error, refetch,
    }
}

export function useInventoryCount(id: number | string | null | undefined) {
    return useQuery({
        queryKey: id ? [...INVENTORY_COUNTS_QUERY_KEY, 'detail', id] : ['noop'],
        queryFn: () => inventoryApi.getInventoryCount(Number(id)),
        enabled: id !== null && id !== undefined,
    })
}

export function useInventoryCountMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const createMutation = useMutation({
        mutationFn: (payload: { warehouse: number, notes?: string }) =>
            inventoryApi.createInventoryCount(payload),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: INVENTORY_COUNTS_QUERY_KEY })
        },
    })

    // Returned so the mutation stays pending until the new lines are on screen.
    const reloadCount = (id: number) => Promise.all([
        queryClient.invalidateQueries({ queryKey: INVENTORY_COUNTS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: [...INVENTORY_COUNTS_QUERY_KEY, 'detail', id] }),
    ])
    // Also after an error: it usually means another tab changed the count.
    const onLineMutationSettled = (error: unknown, id: number) => {
        if (!error) markLocalMutation()
        return reloadCount(id)
    }

    const addLineMutation = useMutation({
        mutationFn: ({ id, productId }: { id: number, productId: number }) =>
            inventoryApi.addInventoryCountLine(id, productId),
        onSettled: (_data, error, { id }) => onLineMutationSettled(error, id),
    })

    const addStorablesMutation = useMutation({
        mutationFn: (id: number) => inventoryApi.addStorableCountLines(id),
        onSettled: (_data, error, id) => onLineMutationSettled(error, id),
    })

    const removeLineMutation = useMutation({
        mutationFn: ({ id, lineId }: { id: number, lineId: number }) =>
            inventoryApi.removeInventoryCountLine(id, lineId),
        onSettled: (_data, error, { id }) => onLineMutationSettled(error, id),
    })

    const saveLinesMutation = useMutation({
        mutationFn: ({ id, lines }: { id: number, lines: Array<{ line_id: number, counted_qty: number }> }) =>
            inventoryApi.saveInventoryCountLines(id, lines),
        onSettled: (_data, error, { id }) => onLineMutationSettled(error, id),
    })

    const applyMutation = useMutation({
        mutationFn: (id: number) => inventoryApi.applyInventoryCount(id),
        onSuccess: (data) => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: INVENTORY_COUNTS_QUERY_KEY })
            queryClient.invalidateQueries({ queryKey: [...INVENTORY_COUNTS_QUERY_KEY, 'detail', data.id] })
            invalidateCrossFeature(queryClient, [['inventory', 'stockReport'], ['inventory', 'stockMoves'], ['inventory', 'documents']])
        },
    })

    return {
        createCount: createMutation.mutateAsync,
        isCreating: createMutation.isPending,
        saveLines: saveLinesMutation.mutateAsync,
        isSaving: saveLinesMutation.isPending,
        applyCount: applyMutation.mutateAsync,
        isApplying: applyMutation.isPending,
        addLine: addLineMutation.mutateAsync,
        addStorables: addStorablesMutation.mutateAsync,
        removeLine: removeLineMutation.mutateAsync,
        isEditingLines: addLineMutation.isPending || addStorablesMutation.isPending || removeLineMutation.isPending,
    }
}
