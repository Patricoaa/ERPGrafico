'use client'

import { useQuery } from '@tanstack/react-query'
import { productionApi } from '../api/productionApi'
import type { ProductionMetrics } from '../types'
import { PRODUCTION_METRICS_KEY } from './queryKeys'
import { ACCOUNTING_SETTINGS_KEY } from './queryKeys'
import { staleTime } from '@/lib/query-config'

export type { ProductionMetrics }

export function useProductionMetrics() {
    return useQuery<ProductionMetrics>({
        queryKey: PRODUCTION_METRICS_KEY,
        queryFn: productionApi.getProductionMetrics,
        staleTime: staleTime.volatile,
        refetchInterval: 60000,
    })
}

export function useAllowedDteTypes() {
    return useQuery({
        queryKey: ACCOUNTING_SETTINGS_KEY,
        queryFn: async () => {
            const data = await productionApi.getAccountingSettings()
            return (data as { allowed_dte_types_receive?: string[] }).allowed_dte_types_receive || ["FACTURA", "BOLETA"]
        },
        staleTime: staleTime.session,
    })
}

export function useCoreAllowedDteTypes() {
    return useQuery({
        queryKey: ['settings', 'general'],
        queryFn: async () => {
            const data = await productionApi.getCoreSettings()
            return (data as { allowed_dte_types_receive?: string[] }).allowed_dte_types_receive || ["FACTURA", "BOLETA"]
        },
        staleTime: staleTime.session,
    })
}
