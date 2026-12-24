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
}

export const PRODUCT_KEYS = {
    all: ['products'] as const,
    search: (params: ProductSearchParams) => [...PRODUCT_KEYS.all, 'search', params] as const,
    detail: (id: string | number) => [...PRODUCT_KEYS.all, 'detail', id] as const,
}

export function useProductSearch(params: ProductSearchParams = {}, enabled: boolean = true) {
    const { search = "", productTypes, limit = 20, canBeSold, canBePurchased } = params

    const query = useQuery({
        queryKey: PRODUCT_KEYS.search({ search, productTypes, limit, canBeSold, canBePurchased }),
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
            // Solo si el llamador declara un tope; el servidor admite hasta 200 filas por página.
            if (params.limit) q.append("page_size", String(Math.min(params.limit, 200)))

            const res = await api.get<{ results: Product[] }>(`/inventory/products/?${q.toString()}`, { signal })
            return res.data.results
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
