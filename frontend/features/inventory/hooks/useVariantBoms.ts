"use client"

import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { BOM } from '@/features/production'
import { useRealtime } from '@/features/realtime'
import api from '@/lib/api'
import { showApiError } from '@/lib/errors'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'
import { BOMS_QUERY_KEY, PRODUCTS_KEYS, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY } from './queryKeys'

/** LdM de una plantilla y de cada una de sus variantes (vigentes y anteriores), en una sola consulta (#851). */
export function useVariantBoms(templateId: number) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const { data, isLoading, isError } = useQuery({
        queryKey: [...BOMS_QUERY_KEY, 'variants', templateId],
        queryFn: async () => (await api.get<{ results: BOM[] }>('/production/boms/', {
            // Hasta 200 variantes (ADR-0239), cada una con pocas versiones: cabe en una página.
            params: { parent_id: templateId, page_size: 200 },
        })).data.results,
        staleTime: staleTime.stable,
    })
    /** Versiones de cada producto, la vigente primero y después las más nuevas. */
    const versionsOf = useMemo(() => {
        const byProduct = new Map<number, BOM[]>()
        for (const bom of [...(data ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || (b.id ?? 0) - (a.id ?? 0))) {
            byProduct.set(bom.product, [...(byProduct.get(bom.product) ?? []), bom])
        }
        return byProduct
    }, [data])
    const bomOf = useMemo(() => new Map([...versionsOf].flatMap(([product, versions]) => (versions[0]?.active ? [[product, versions[0]] as const] : []))), [versionsOf])
    /** Tras crear o editar una LdM: cambia la tabla y lo que «falta» en las listas de variantes. */
    const refresh = () => invalidateCrossFeature(queryClient, [BOMS_QUERY_KEY, PRODUCTS_KEYS.all, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY])

    const settled = () => { markLocalMutation(); refresh() }
    const activate = useMutation({
        mutationFn: (id: number) => api.patch(`/production/boms/${id}/`, { active: true }),
        onSuccess: () => { settled(); toast.success('LdM establecida como vigente') },
        onError: (error) => showApiError(error, 'No se pudo cambiar la LdM vigente'),
    })
    const archive = useMutation({
        mutationFn: (id: number) => api.patch(`/production/boms/${id}/`, { active: false }),
        onSuccess: () => { settled(); toast.success('LdM archivada') },
        onError: (error) => showApiError(error, 'No se pudo archivar la LdM'),
    })
    const remove = useMutation({
        mutationFn: (id: number) => api.delete(`/production/boms/${id}/`),
        onSuccess: () => { settled(); toast.success('LdM eliminada') },
        onError: (error) => showApiError(error, 'No se pudo eliminar la LdM'),
    })

    return { bomOf, versionsOf, isLoading, isError, refresh, activate: activate.mutateAsync, archive: archive.mutateAsync, remove: remove.mutateAsync }
}
