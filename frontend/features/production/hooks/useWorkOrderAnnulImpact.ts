import { useQuery } from '@tanstack/react-query'
import { productionApi } from '../api/productionApi'
import { WORK_ORDER_QUERY_KEY } from './useWorkOrderMutations'

/** Qué pasaría al anular la OT. Se pide en cada apertura: una OC o un consumo pudo cambiar. */
export function useWorkOrderAnnulImpact(orderId: number | null) {
  return useQuery({
    queryKey: [WORK_ORDER_QUERY_KEY, String(orderId), 'annul-impact'],
    queryFn: () => productionApi.getAnnulImpact(orderId as number),
    staleTime: 0,
    gcTime: 0,
    enabled: orderId !== null,
  })
}
