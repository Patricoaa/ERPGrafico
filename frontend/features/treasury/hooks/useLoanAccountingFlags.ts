'use client'

import { useQuery } from '@tanstack/react-query'
import { treasuryApi } from '../api/treasuryApi'
import { staleTime } from '@/lib/query-config'

/**
 * Lectura mínima de la configuración contable para el desembolso de préstamos. La clave empieza por
 * `accounting-settings`, así que guardar la configuración (que invalida esa raíz) la refresca.
 */
export function useLoanAccountingFlags() {
    const { data } = useQuery({
        queryKey: ['accounting-settings', 'loan-flags'],
        queryFn: () => treasuryApi.getLoanAccountingFlags(),
        staleTime: staleTime.slow,
    })
    return data
}
