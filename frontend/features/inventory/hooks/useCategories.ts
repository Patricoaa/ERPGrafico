import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'
import { CATEGORIES_KEYS, useCategoryList, type Category } from '@/hooks/useCategoryList'

export { CATEGORIES_KEYS }
export type { Category }

export type CategoryPayload = Omit<Category, 'id' | 'parent_name'>

// ─── Hierarchical query keys ──────────────────────────────────────────────────

/** @deprecated Use CATEGORIES_KEYS.* factory instead. */
export const CATEGORIES_QUERY_KEY = CATEGORIES_KEYS.all

// ─── Hook principal ──────────────────────────────────────────────────────────

export function useCategories(initialData?: Category[]) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const list = useCategoryList(initialData)

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [CATEGORIES_KEYS.all])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170).
        queryClient.invalidateQueries({ queryKey: ['/inventory/categories'] })
    }

    const saveCategoryMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: Partial<CategoryPayload> | FormData }) => {
            const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData
            const config = isFormData
                ? { headers: { 'Content-Type': 'multipart/form-data' as const } }
                : undefined
            const res = id !== null
                ? await api.put<Category>(`/inventory/categories/${id}/`, payload, config)
                : await api.post<Category>('/inventory/categories/', payload, config)
            return res.data
        },
        onSuccess: (_, vars) => {
            markLocalMutation()
            toast.success(vars.id === null ? 'Categoría creada' : 'Categoría actualizada')
            invalidate()
        },
    })

    const deleteCategoryMutation = useMutation({
        mutationFn: async (id: number) => api.delete(`/inventory/categories/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Categoría eliminada')
            invalidate()
        },
        onError: (e: Error) => {
            toast.error(`Error al eliminar la categoría: ${e.message}`)
        },
    })

    /** Archivo pattern: PATCH is_active (hard delete blocked server-side with 405). */
    const archiveCategoryMutation = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) => {
            const res = await api.patch<Category>(`/inventory/categories/${id}/`, { is_active })
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    return {
        ...list,
        saveCategory: saveCategoryMutation.mutateAsync,
        isSaving: saveCategoryMutation.isPending,
        deleteCategory: deleteCategoryMutation.mutateAsync,
        isDeleting: deleteCategoryMutation.isPending,
        archiveCategory: archiveCategoryMutation.mutateAsync,
    }
}

/**
 * Fetch a single category by id. Returns null while loading or when id is null.
 */
export function useCategory(id: number | null | undefined) {
    const { data: category, isLoading, isError } = useQuery({
        queryKey: id ? CATEGORIES_KEYS.detail(id) : ['categories', 'detail', 'noop'],
        queryFn: async (): Promise<Category> => {
            const res = await api.get<Category>(`/inventory/categories/${id as number}/`)
            return res.data
        },
        staleTime: staleTime.reference,
        enabled: !!id,
    })
    return { category: category ?? null, isLoading, isError }
}
