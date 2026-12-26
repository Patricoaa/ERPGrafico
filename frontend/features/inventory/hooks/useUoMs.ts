import { useQueries, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import api from '@/lib/api'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import type { FilterState } from '@/components/shared'
import { staleTime } from '@/lib/query-config'

export interface UoMCategory {
    id: number
    name: string
    is_active: boolean
}

export interface UoM {
    id: number
    name: string
    name_singular: string
    name_plural: string
    abbreviation: string
    category: number
    category_name: string
    uom_type: 'REFERENCE' | 'BIGGER' | 'SMALLER'
    ratio: string
    rounding: string
    is_active: boolean
}

export type UoMCategoryPayload = Omit<UoMCategory, 'id' | 'is_active'>

// ─── Hierarchical query keys ──────────────────────────────────────────────────

export const UOMS_KEYS = {
    all: ['uoms'] as const,
    lists: () => [...UOMS_KEYS.all, 'list'] as const,
    details: () => [...UOMS_KEYS.all, 'detail'] as const,
    detail: (id: number) => [...UOMS_KEYS.details(), id] as const,
}

export const UOM_CATEGORIES_KEYS = {
    all: ['uomCategories'] as const,
    lists: () => [...UOM_CATEGORIES_KEYS.all, 'list'] as const,
}

/** @deprecated Use UOMS_KEYS.* / UOM_CATEGORIES_KEYS.* */
export const UOMS_QUERY_KEY = UOMS_KEYS.all
/** @deprecated */
export const UOM_CATEGORIES_QUERY_KEY = UOM_CATEGORIES_KEYS.all

/**
 * Endpoint `/inventory/uoms/allowed/?product_id=<id>&context=<sale|purchase>`.
 * Devuelve sólo las UoMs permitidas para vender/comprar el producto, ya
 * filtradas por restricciones del producto (allowed_sale_uoms, etc.).
 */
type AllowedUoM = { id: number, name: string }

const allowedUoMsQuery = (productId: number | string | null | undefined, context: 'sale' | 'purchase') => ({
    queryKey: productId
        ? [...UOMS_KEYS.all, 'allowed', context, productId]
        : [...UOMS_KEYS.all, 'allowed', context, 'noop'],
    queryFn: async () => {
        const res = await api.get<AllowedUoM[]>(
            `/inventory/uoms/allowed/?product_id=${productId}&context=${context}`,
        )
        // eslint-disable-next-line pagination/no-raw-response-data -- custom @action, not paginated
        return res.data
    },
    enabled: !!productId,
    staleTime: staleTime.extended, // 30 min — datos quasi-estáticos por producto
})

export function useAllowedUoMs(productId: number | string | null | undefined, context: 'sale' | 'purchase') {
    return useQuery<AllowedUoM[]>(allowedUoMsQuery(productId, context))
}

/**
 * Allowed UoMs of several products at once (one cached query per product, shared with
 * `useAllowedUoMs`): the per-line unit of an editable collection. Products still loading are absent.
 */
export function useAllowedUoMsByProduct(productIds: readonly (number | string)[], context: 'sale' | 'purchase'): Map<string, AllowedUoM[]> {
    const unique = [...new Set(productIds.map(String))]
    const results = useQueries({ queries: unique.map((id) => allowedUoMsQuery(id, context)) })
    const out = new Map<string, AllowedUoM[]>()
    results.forEach((r, i) => { if (r.data) out.set(unique[i], r.data) })
    return out
}

// ─── Hook principal ──────────────────────────────────────────────────────────

export function useUoMs(filters?: FilterState) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: uoms, isLoading: isUoMsLoading, isError: isUoMsError, error: uomsError, refetch } = useQuery({
        queryKey: [...UOMS_KEYS.all, filters],
        queryFn: async (): Promise<UoM[]> => {
            const params = new URLSearchParams()
            if (filters?.search) params.append('search', filters.search)
            // Filtro por categoría (uom_category de un producto). FilterState
            // no lo declara pero el backend lo acepta — leemos como índice.
            const categoryFilter = (filters as unknown as { category?: number | string } | undefined)?.category
            if (categoryFilter !== undefined && categoryFilter !== null && categoryFilter !== '') {
                params.append('category', String(categoryFilter))
            }
            const response = await api.get<UoM[]>('/inventory/uoms/', { params })
            // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
            return response.data
        },
        staleTime: staleTime.session, // 1 hora — datos estáticos
    })

    const { data: categories, isLoading: isCategoriesLoading, error: categoriesError, refetch: refetchCategories } = useQuery({
        queryKey: UOM_CATEGORIES_KEYS.all,
        queryFn: async (): Promise<UoMCategory[]> => {
            const response = await api.get<UoMCategory[]>('/inventory/uom-categories/')
            // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
            return response.data
        },
        staleTime: staleTime.session, // 1 hora — datos estáticos
    })

    const deleteMutation = useMutation({
        mutationFn: async (id: number) => api.delete(`/inventory/uoms/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [UOMS_KEYS.all])
        },
    })

    /** Archivo pattern: PATCH is_active (hard delete is blocked server-side with 405). */
    const archiveMutation = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) => {
            const res = await api.patch<UoM>(`/inventory/uoms/${id}/`, { is_active })
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [UOMS_KEYS.all])
            // Detail loaded by id for the drawer (useRecordById, ADR-0170).
            queryClient.invalidateQueries({ queryKey: ['/inventory/uoms'] })
        },
    })

    const saveMutation = useMutation({
        mutationFn: async (uom: Partial<UoM>) => {
            const res = uom.id
                ? await api.put<UoM>(`/inventory/uoms/${uom.id}/`, uom)
                : await api.post<UoM>('/inventory/uoms/', uom)
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [UOMS_KEYS.all])
            // Detail loaded by id for the drawer (useRecordById, ADR-0170).
            queryClient.invalidateQueries({ queryKey: ['/inventory/uoms'] })
        },
    })

    const saveCategoryMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: UoMCategoryPayload }) => {
            const res = id !== null
                ? await api.put<UoMCategory>(`/inventory/uom-categories/${id}/`, payload)
                : await api.post<UoMCategory>('/inventory/uom-categories/', payload)
            return res.data
        },
        onSuccess: (_, vars) => {
            markLocalMutation()
            toast.success(vars.id === null ? 'Categoría creada' : 'Categoría actualizada')
            // Cambia el conjunto de categorías Y puede afectar `category_name`
            // en cada UoM derivada → invalidar ambos.
            invalidateCrossFeature(queryClient, [UOM_CATEGORIES_KEYS.all, UOMS_KEYS.all])
        },
    })

    const deleteCategoryMutation = useMutation({
        mutationFn: async (id: number) => api.delete(`/inventory/uom-categories/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Categoría eliminada')
            invalidateCrossFeature(queryClient, [UOM_CATEGORIES_KEYS.all, UOMS_KEYS.all])
        },
        onError: (e: Error) => {
            toast.error(`Error al eliminar la categoría: ${e.message}`)
        },
    })
    /** Archivo pattern: PATCH is_active para categorías de UoM. */
    const archiveCategoryMutation = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) => {
            const res = await api.patch<UoMCategory>(`/inventory/uom-categories/${id}/`, { is_active })
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [UOM_CATEGORIES_KEYS.all, UOMS_KEYS.all])
            queryClient.invalidateQueries({ queryKey: ['/inventory/uom-categories'] })
        },
    })
    return {
        uoms: uoms ?? [],
        categories: categories ?? [],
        isLoading: isUoMsLoading || isCategoriesLoading,
        isUoMsLoading,
        isCategoriesLoading,
        /** The list failed to load; `error` says why. */
        isError: isUoMsError,
        error: uomsError,
        /** The category list failed to load. */
        categoriesError,
        refetch,
        refetchCategories,
        deleteUoM: deleteMutation.mutateAsync,
        saveUoM: saveMutation.mutateAsync,
        isSaving: saveMutation.isPending,
        archiveUoM: archiveMutation.mutateAsync,
        saveUoMCategory: saveCategoryMutation.mutateAsync,
        isSavingCategory: saveCategoryMutation.isPending,
        deleteUoMCategory: deleteCategoryMutation.mutateAsync,
        archiveUoMCategory: archiveCategoryMutation.mutateAsync,
    }
}
