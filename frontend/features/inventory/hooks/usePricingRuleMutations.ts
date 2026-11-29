"use client"

import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { PRICING_RULES_QUERY_KEY, PRODUCTS_QUERY_KEY } from './queryKeys'

export function usePricingRuleMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [PRICING_RULES_QUERY_KEY, PRODUCTS_QUERY_KEY])
    }

    // Las reglas no se borran (deletion-policy: `active` propio; las ventas apuntan a la regla).
    const setPricingRuleActive = useMutation({
        mutationFn: async ({ id, active }: { id: number, active: boolean }) =>
            api.patch(`/inventory/pricing-rules/${id}/`, { active }),
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    const savePricingRule = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: Record<string, unknown> }) => {
            const res = id !== null
                ? await api.put<Record<string, unknown>>(`/inventory/pricing-rules/${id}/`, payload)
                : await api.post<Record<string, unknown>>('/inventory/pricing-rules/', payload)
            return res.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    return {
        setPricingRuleActive: setPricingRuleActive.mutateAsync,
        isTogglingActive: setPricingRuleActive.isPending,
        savePricingRule: savePricingRule.mutateAsync,
        isSaving: savePricingRule.isPending,
    }
}
