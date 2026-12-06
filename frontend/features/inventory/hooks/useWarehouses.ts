import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'
import { WAREHOUSES_KEYS, useWarehouseList, type Warehouse } from '@/hooks/useWarehouseList'

export { WAREHOUSES_KEYS }
export type { Warehouse }

export interface WarehousePayload {
    name: string
    code: string
    address: string
    is_active?: boolean
}

// ─── Hierarchical query keys ──────────────────────────────────────────────────

/** @deprecated Use WAREHOUSES_KEYS.* factory instead. */
export const WAREHOUSES_QUERY_KEY = WAREHOUSES_KEYS.all

// ─── Hook principal ──────────────────────────────────────────────────────────

export function useWarehouses() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const list = useWarehouseList()

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [WAREHOUSES_KEYS.all])
    }

    const saveWarehouseMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: WarehousePayload }) => {
            const res = id !== null
                ? await api.put<Warehouse>(`/inventory/warehouses/${id}/`, payload)
                : await api.post<Warehouse>('/inventory/warehouses/', payload)
            return res.data
        },
        onSuccess: (_, vars) => {
            markLocalMutation()
            toast.success(vars.id === null ? 'Bodega creada' : 'Bodega actualizada')
            invalidate()
        },
    })

    const deleteWarehouseMutation = useMutation({
        mutationFn: async (id: number) => api.delete(`/inventory/warehouses/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Bodega eliminada')
            invalidate()
        },
        onError: (e: Error) => {
            toast.error(`Error al eliminar la bodega: ${e.message}`)
        },
    })

    /** Archivo pattern: PATCH is_active (hard delete blocked server-side with 405). */
    const archiveWarehouseMutation = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) => {
            const res = await api.patch<Warehouse>(`/inventory/warehouses/${id}/`, { is_active })
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    return {
        ...list,
        saveWarehouse: saveWarehouseMutation.mutateAsync,
        isSaving: saveWarehouseMutation.isPending,
        deleteWarehouse: deleteWarehouseMutation.mutateAsync,
        isDeleting: deleteWarehouseMutation.isPending,
        archiveWarehouse: archiveWarehouseMutation.mutateAsync,
    }
}

/**
 * Fetch a single warehouse by id. Returns null while loading or when id is null.
 */
export function useWarehouse(id: number | null | undefined) {
    const { data: warehouse, isLoading, isError } = useQuery({
        queryKey: id ? WAREHOUSES_KEYS.detail(id) : ['warehouses', 'detail', 'noop'],
        queryFn: async (): Promise<Warehouse> => {
            const res = await api.get<Warehouse>(`/inventory/warehouses/${id as number}/`)
            return res.data
        },
        staleTime: staleTime.reference,
        enabled: !!id,
    })
    return { warehouse: warehouse ?? null, isLoading, isError }
}
