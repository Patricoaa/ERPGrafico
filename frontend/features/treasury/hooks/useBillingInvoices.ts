'use client'

import { useQuery } from '@tanstack/react-query'
import { treasuryApi } from '../api/treasuryApi'
import { FINANCE_ROOT_KEY } from '@/lib/query-roots'
import { staleTime } from '@/lib/query-config'

/** Facturas disponibles para vincular a un pago. Comparte raíz con `finance` para refrescarse con sus invalidaciones. */
export function useBillingInvoices() {
    return useQuery({
        queryKey: [...FINANCE_ROOT_KEY, 'pending-invoices', 'all'],
        queryFn: () => treasuryApi.getBillingInvoices(),
        staleTime: staleTime.standard,
    })
}
