import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import type { FilterState } from '@/components/shared'
import { useRealtime } from '@/features/realtime'
import { PRODUCTS_QUERY_KEY } from './queryKeys'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'

export interface PricingRule {
    id: number
    name: string
    product?: number
    product_name?: string
    category?: number
    category_name?: string
    uom?: number
    uom_name?: string
    product_code?: string
    product_internal_code?: string | null
    operator: "BT" | "GT" | "LT" | "EQ" | "GE" | "LE"
    operator_display: string
    min_quantity: string
    max_quantity?: string
    rule_type: "FIXED" | "DISCOUNT_PERCENTAGE"
    rule_type_display: string
    fixed_price?: string
    discount_percentage?: string
    start_date?: string
    end_date?: string
    priority: number
    active: boolean
}

export const PRICING_RULES_QUERY_KEY = ['pricingRules']

export function usePricingRules(filters?: FilterState) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: rules, isLoading, isError, refetch } = useQuery({
        queryKey: [...PRICING_RULES_QUERY_KEY, filters],
        queryFn: async (): Promise<PricingRule[]> => {
            const params = new URLSearchParams()
            if (filters?.search) params.append('search', filters.search)
            if (filters?.active !== undefined) params.append('active', filters.active)
            const response = await api.get<PricingRule[]>('/inventory/pricing-rules/', { params })
            // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
            return response.data
        },
        staleTime: staleTime.stable,
    })

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [PRICING_RULES_QUERY_KEY, PRODUCTS_QUERY_KEY])
    }

    // Las reglas no se borran (deletion-policy: `active` propio; las ventas apuntan a la regla).
    const activeMutation = useMutation({
        mutationFn: async ({ id, active }: { id: number, active: boolean }) =>
            api.patch(`/inventory/pricing-rules/${id}/`, { active }),
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    const saveMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: Record<string, unknown> }) => {
            const res = id !== null
                ? await api.put<PricingRule>(`/inventory/pricing-rules/${id}/`, payload)
                : await api.post<PricingRule>('/inventory/pricing-rules/', payload)
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    return {
        rules: rules ?? [],
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        refetch,
        setPricingRuleActive: activeMutation.mutateAsync,
        isTogglingActive: activeMutation.isPending,
        savePricingRule: saveMutation.mutateAsync,
        isSaving: saveMutation.isPending,
    }
}
