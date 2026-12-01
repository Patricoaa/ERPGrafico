"use client"

import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { ATTRIBUTES_QUERY_KEY, type Attribute } from './useAttributes'

/** Mutations of attributes without loading the list (the record actions only need these). */
export function useAttributeMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    /** Archive pattern: PATCH is_active (hard delete is blocked server-side with 405). */
    const archiveAttribute = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) =>
            (await api.patch<Attribute>(`/inventory/attributes/${id}/`, { is_active })).data,
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ATTRIBUTES_QUERY_KEY])
            // Detail loaded by id for the drawer (useRecordById, ADR-0170).
            queryClient.invalidateQueries({ queryKey: ['/inventory/attributes'] })
        },
    })

    return { archiveAttribute: archiveAttribute.mutateAsync }
}
