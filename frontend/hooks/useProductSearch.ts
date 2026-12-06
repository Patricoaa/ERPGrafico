import {useQuery} from '@tanstack/react-query'
import api from '@/lib/api'
import type { Product, ProductType } from '@/types/entities'
import { staleTime } from '@/lib/query-config'

export interface ProductSearchParams {
    search?: string
    productTypes?: ProductType[]
    limit?: number
    canBeSold?: boolean
    canBePurchased?: boolean
    excludeVariantTemplates?: boolean
}

export const PRODUCT_KEYS = {
    all: ['products'] as const,
    search: (params: ProductSearchParams) => [...PRODUCT_KEYS.all, 'search', params] as const,
    detail: (id: string | number) => [...PRODUCT_KEYS.all, 'detail', id] as const,
}

const resolveVariants = async (productList: Product[], limit?: number): Promise<Product[]> => {
    const resolved = [...productList]
    const itemsToResolve = limit ? resolved.slice(0, limit) : resolved

    await Promise.all(itemsToResolve.map(async (p, idx) => {
        if (p.has_variants && (!p.variants || p.variants.length === 0)) {
            try {
                const res = await api.get<Product[]>(`/inventory/products/${p.id}/variants/`)
                resolved[idx] = { ...p, variants: res.data }
            } catch (e) {
                console.error("Failed to fetch variants for", p.name, e)
            }
        }
    }))

    return resolved
}

export function useProductSearch(params: ProductSearchParams = {}, enabled: boolean = true) {
    const { search = "", productTypes, limit = 20, canBeSold, canBePurchased, excludeVariantTemplates } = params

    const query = useQuery({
        queryKey: PRODUCT_KEYS.search({ search, productTypes, limit, canBeSold, canBePurchased, excludeVariantTemplates }),
        queryFn: async ({ signal }) => {
            const q = new URLSearchParams()
            if (search) q.append("search", search)
            q.append("parent_template__isnull", "true")

            if (productTypes && productTypes.length > 0) {
                if (productTypes.length === 1) {
                    q.append("product_type", productTypes[0])
                } else {
                    q.append("product_type__in", productTypes.join(","))
                }
            }

            if (canBeSold) q.append('can_be_sold', 'true')
            if (canBePurchased) q.append('can_be_purchased', 'true')
            if (excludeVariantTemplates) q.append('exclude_variant_templates', 'true')
            // Solo si el llamador declara un tope; el servidor admite hasta 200 filas por página.
            if (params.limit) q.append("page_size", String(Math.min(params.limit, 200)))

            const res = await api.get<{ results: Product[] }>(`/inventory/products/?${q.toString()}`, { signal })
            const results = res.data.results
            
            return await resolveVariants(results, limit)
        },
        enabled,
        staleTime: staleTime.stable, // 5 min
    })

    return {
        products: query.data ?? [],
        loading: query.isLoading,
        isFetching: query.isFetching,
    }
}

export function useSingleProduct(id: string | number | null) {
    const query = useQuery({
        queryKey: id ? PRODUCT_KEYS.detail(id) : ['products', 'detail', 'noop'],
        queryFn: async ({ signal }) => {
            const res = await api.get(`/inventory/products/${id}/`, { signal })
            return res.data as Product
        },
        enabled: !!id,
        staleTime: staleTime.stable, // 5 min
    })

    return {
        product: query.data ?? null,
        loading: query.isLoading,
    }
}
