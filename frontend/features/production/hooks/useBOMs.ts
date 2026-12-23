import { useQuery, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { type ProductMinimal } from '../types'
import { productionApi } from '../api/productionApi'
import { BOMS_QUERY_KEY } from '@/features/inventory'
import { staleTime } from '@/lib/query-config'

export const ALL_BOMS_QUERY_KEY = ['all-boms']

// Re-export for backward compat
export { BOMS_QUERY_KEY }
export const VARIANTS_QUERY_KEY = ['product-variants']

export function useBOM(id: number | undefined) {
    return useQuery({
        queryKey: [...ALL_BOMS_QUERY_KEY, 'detail', id],
        queryFn: () => productionApi.getBOM(id as number),
        enabled: !!id,
        staleTime: staleTime.standard,
    })
}

/** Drops the cached detail of one BOM after saving it (the drawer reads it by id, ADR-0170). */
export function useInvalidateBomDetail() {
    const queryClient = useQueryClient()
    return (id: number) => queryClient.invalidateQueries({ queryKey: [...ALL_BOMS_QUERY_KEY, 'detail', id] })
}

export { useBOMs } from '@/features/inventory'

export function useProductionVariants(parentId: number | string | undefined) {
    const { data: variants, isLoading: isVariantsLoading } = useQuery({
        queryKey: [...VARIANTS_QUERY_KEY, parentId],
        queryFn: async (): Promise<ProductMinimal[]> => {
            if (!parentId) return []
            const res = await api.get<{ results: ProductMinimal[] }>(`/inventory/products/?parent_template=${parentId}&show_technical_variants=true&page_size=200`)
            return res.data.results
        },
        staleTime: staleTime.stable,
    })

    return { variants: variants ?? [], isVariantsLoading }
}
