"use client"

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import api from '@/lib/api'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { WAREHOUSES_KEYS } from './useWarehouses'
import { useRealtime } from '@/features/realtime'
import type { Warehouse, WarehousePayload } from './useWarehouses'

const WAREHOUSE_DETAIL_ENDPOINT = '/inventory/warehouses'

export function useWarehouseMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [WAREHOUSES_KEYS.all])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170).
        queryClient.invalidateQueries({ queryKey: [WAREHOUSE_DETAIL_ENDPOINT] })
    }

    const saveWarehouse = useMutation({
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

    const deleteWarehouse = useMutation({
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

    /** Archive pattern: PATCH is_active (hard delete is blocked server-side with 405). */
    const archiveWarehouse = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) => {
            const res = await api.patch<Warehouse>(`/inventory/warehouses/${id}/`, { is_active })
            return res.data
        },
        onSuccess: (_, vars) => {
            markLocalMutation()
            toast.success(vars.is_active ? 'Bodega restaurada' : 'Bodega archivada')
            invalidate()
        },
    })

    return {
        saveWarehouse: saveWarehouse.mutateAsync,
        archiveWarehouse: archiveWarehouse.mutateAsync,
        isSaving: saveWarehouse.isPending,
        deleteWarehouse: deleteWarehouse.mutateAsync,
        isDeleting: deleteWarehouse.isPending,
    }
}
