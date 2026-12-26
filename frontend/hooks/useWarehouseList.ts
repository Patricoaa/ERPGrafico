import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { staleTime } from '@/lib/query-config'

export interface Warehouse {
    id: number
    name: string
    code: string
    address: string
    is_active: boolean
    /** Distinct products with a positive stock row in this warehouse (backend annotation). */
    stocked_product_count?: number
    /** Sum of all stock quantities in this warehouse (backend annotation). */
    stock_units?: number | string
}

export const WAREHOUSES_KEYS = {
    all: ['warehouses'] as const,
    lists: () => [...WAREHOUSES_KEYS.all, 'list'] as const,
    list: () => [...WAREHOUSES_KEYS.lists()] as const,
    details: () => [...WAREHOUSES_KEYS.all, 'detail'] as const,
    detail: (id: number) => [...WAREHOUSES_KEYS.details(), id] as const,
}

/** Read side of the warehouses; `useWarehouses` (inventory) adds the mutations. */
export function useWarehouseList() {
    const { data: warehouses, isLoading, isError, error, refetch } = useQuery({
        queryKey: WAREHOUSES_KEYS.list(),
        queryFn: async (): Promise<Warehouse[]> => {
            const response = await api.get<Warehouse[]>('/inventory/warehouses/')
            // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
            return response.data
        },
        staleTime: staleTime.reference, // 15 min — datos de configuración
    })

    return {
        warehouses: warehouses ?? [],
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        error,
        refetch,
    }
}
