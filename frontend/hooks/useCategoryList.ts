import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { staleTime } from '@/lib/query-config'

export interface Category {
    id: number
    name: string
    /** Product code prefix ("PROD" when empty, `inventory.models.Product`). */
    prefix?: string | null
    parent: number | null
    parent_name: string | null
    asset_account: number | null
    income_account: number | null
    expense_account: number | null
    icon?: string
    is_active: boolean
    /** Active, directly assigned products (backend annotation). */
    product_count?: number
}

export const CATEGORIES_KEYS = {
    all: ['categories'] as const,
    lists: () => [...CATEGORIES_KEYS.all, 'list'] as const,
    list: () => [...CATEGORIES_KEYS.lists()] as const,
    details: () => [...CATEGORIES_KEYS.all, 'detail'] as const,
    detail: (id: number) => [...CATEGORIES_KEYS.details(), id] as const,
}

/** Read side of the product categories; `useCategories` (inventory) adds the mutations. */
export function useCategoryList(initialData?: Category[]) {
    const query = useQuery({
        queryKey: CATEGORIES_KEYS.list(),
        queryFn: async (): Promise<Category[]> => {
            const response = await api.get<Category[] | { results?: Category[] }>('/inventory/categories/')
            const data = response.data
            // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
            return Array.isArray(data) ? data : (data?.results ?? [])
        },
        staleTime: staleTime.reference, // 15 min — datos quasi-estáticos
        initialData,
        placeholderData: (prev) => prev,
    })

    const categories = query.data ?? []
    const showSkeleton = query.isLoading && !categories.length
    const refetch = query.refetch

    return {
        categories,
        isLoading: showSkeleton,
        isRefetching: query.isFetching && !showSkeleton,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError: query.isError,
        refetch,
    }
}
