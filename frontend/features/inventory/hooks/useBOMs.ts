import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { toast } from 'sonner'
import { showApiError } from '@/lib/errors'
import { invalidateCrossFeature } from '@/lib/invalidation'
import type { BOM } from '@/features/production'
import { useRealtime } from '@/features/realtime'
import { staleTime } from '@/lib/query-config'
import { getDomainConcept, getDomainConceptMessage } from '@/lib/entity-registry'
import { BOMS_QUERY_KEY, PRODUCTS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY } from './queryKeys'

/** Lista de LdM de un producto con sus acciones (borrar, activar, archivar); la usa la ficha de producto. */
export function useBOMs(params: { product_id?: string | number, parent_id?: string | number }) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: boms, isLoading: isBOMsLoading, refetch } = useQuery({
        queryKey: [...BOMS_QUERY_KEY, params],
        queryFn: async (): Promise<BOM[]> => {
            const { data } = await api.get<{ results: BOM[] }>('/production/boms/', { params })
            return data.results
        },
        staleTime: staleTime.stable, // 5 min
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => api.delete(`/production/boms/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [BOMS_QUERY_KEY, PRODUCTS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY])
            toast.success(getDomainConceptMessage('ldm', 'deleted'))
        },
        onError: () => toast.error(getDomainConceptMessage('ldm', 'deleteError'))
    })

    const toggleActiveMutation = useMutation({
        mutationFn: (id: number) => api.patch(`/production/boms/${id}/`, { active: true }),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [BOMS_QUERY_KEY, PRODUCTS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY])
            toast.success(`${getDomainConcept('ldm').title} establecida como vigente`)
        },
        onError: () => toast.error('Error al actualizar estado')
    })

    const archiveMutation = useMutation({
        mutationFn: (id: number) => api.patch(`/production/boms/${id}/`, { active: false }),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [BOMS_QUERY_KEY, PRODUCTS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY])
            toast.success(`${getDomainConcept('ldm').title} archivada`)
        },
        onError: (error) => showApiError(error, 'No se pudo archivar la LdM')
    })

    return {
        boms: boms ?? [],
        isBOMsLoading,
        refetch,
        deleteBom: deleteMutation.mutateAsync,
        archiveBom: archiveMutation.mutateAsync,
        toggleActive: toggleActiveMutation.mutateAsync,
    }
}
