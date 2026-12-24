"use client"

import { useMemo } from "react"
import { useQueries, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { PRODUCT_KEYS } from "@/hooks/useProductSearch"
import { staleTime } from "@/lib/query-config"
import type { ProductMinimal } from "@/types/entities"
import { purchasingApi } from "../api/purchasingApi"

/**
 * Productos que se pueden comprar, para conocer el costo y las unidades de cada línea. La lista no trae
 * las variantes: las que estén en las líneas (`lineIds`) se leen por su id, con la misma caché del selector.
 */
export function usePurchasableProducts({ enabled = true, lineIds }: { enabled?: boolean; lineIds: readonly string[] }) {
    const list = useQuery({
        queryKey: [...PRODUCT_KEYS.all, "purchasable"],
        queryFn: async () => (await purchasingApi.getPurchasableProducts()) as unknown as ProductMinimal[],
        enabled,
        staleTime: staleTime.volatile,
    })
    const listed = useMemo(() => new Set((list.data ?? []).map((p) => String(p.id))), [list.data])
    const missing = list.isSuccess ? [...new Set(lineIds)].filter((id) => id && !listed.has(id)) : []
    const others = useQueries({
        queries: missing.map((id) => ({
            queryKey: PRODUCT_KEYS.detail(id),
            queryFn: async ({ signal }: { signal: AbortSignal }) => (await api.get<ProductMinimal>(`/inventory/products/${id}/`, { signal })).data,
            enabled,
            staleTime: staleTime.stable,
        })),
    })
    const products = [...(list.data ?? []), ...others.flatMap((q) => q.data ?? [])]
    return { products, isLoading: list.isLoading, isError: list.isError }
}
