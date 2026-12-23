import { useQuery } from '@tanstack/react-query'
import { staleTime } from '@/lib/query-config'
import { productionApi } from '../api/productionApi'
import { WORK_ORDER_QUERY_KEY } from './useWorkOrderMutations'

/**
 * Per OT material id, the materials its BOM line allows (primary and equivalents) with what each
 * has available. Only materials with equivalents appear. Lives under the OT's own key, so any OT
 * mutation refreshes it (ADR-0237).
 */
export function useMaterialOptions(orderId: number, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [WORK_ORDER_QUERY_KEY, String(orderId), 'material-options'],
    queryFn: () => productionApi.getMaterialOptions(orderId),
    staleTime: staleTime.standard,
    enabled: (options.enabled ?? true) && !!orderId,
  })
}
