"use client"

import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { BOM } from '@/features/production'
import api from '@/lib/api'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'
import { BOMS_QUERY_KEY, PRODUCTS_KEYS, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY } from './queryKeys'

/** LdM vigente de una plantilla y de cada una de sus variantes, en una sola consulta (#851). */
export function useVariantBoms(templateId: number) {
    const queryClient = useQueryClient()
    const { data, isLoading, isError } = useQuery({
        queryKey: [...BOMS_QUERY_KEY, 'variants', templateId],
        queryFn: async () => (await api.get<{ results: BOM[] }>('/production/boms/', {
            // Una vigente por producto y hasta 200 variantes (ADR-0239): cabe en una página.
            params: { parent_id: templateId, active: true, page_size: 200 },
        })).data.results,
        staleTime: staleTime.stable,
    })
    const bomOf = useMemo(() => new Map((data ?? []).map((bom) => [bom.product, bom])), [data])
    /** Tras crear o editar una LdM: cambia la tabla y lo que «falta» en las listas de variantes. */
    const refresh = () => invalidateCrossFeature(queryClient, [BOMS_QUERY_KEY, PRODUCTS_KEYS.all, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY])

    return { bomOf, isLoading, isError, refresh }
}
