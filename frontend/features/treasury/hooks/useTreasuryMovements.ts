import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { useRealtime } from '@/features/realtime'
import { toast } from 'sonner'
import { showApiError } from '@/lib/errors'
import { generateUuidV4 } from '@/lib/uuid'
import { treasuryApi } from '../api/treasuryApi'
import { MOVEMENTS_KEYS } from './queryKeys'
import type { MovementCreatePayload, TreasuryMovement, TreasuryMovementFilters } from '../types'
import { staleTime } from '@/lib/query-config'

// Re-export so existing consumers `import { TreasuryMovement } from '@/features/treasury/hooks/useTreasuryMovements'`
// keep working without churn. Type itself now lives in `../types`.
export type { TreasuryMovement, TreasuryMovementFilters }

/** Movement list params (no paging): shared by the rows and their groups (ADR-0158 §7). */
export function movementListParams(rest: Omit<TreasuryMovementFilters, 'page' | 'page_size'>): Record<string, string | number | boolean> {
    const params: Record<string, string | number | boolean> = {}
    if (rest.bank)             params.bank             = rest.bank
    if (rest.bank_only !== undefined) params.bank_only    = rest.bank_only
    if (rest.treasury_account) params.treasury_account = rest.treasury_account
    if (rest.movement_type)    params.movement_type    = rest.movement_type
    if (rest.date)             params.date             = rest.date
    if (rest.date_from)        params.date_from        = rest.date_from
    if (rest.date_to)          params.date_to          = rest.date_to
    if (rest.amount_min !== undefined) params.amount_min = rest.amount_min
    if (rest.amount_max !== undefined) params.amount_max = rest.amount_max
    if (rest.direction)        params.direction        = rest.direction
    if (rest.is_reconciled !== undefined) params.is_reconciled = rest.is_reconciled
    if (rest.payment_method) params.payment_method = rest.payment_method
    if (rest.payment_method_new) params.payment_method_new = rest.payment_method_new
    if (rest.search)              params.search              = rest.search
    if (rest.display_id)          params.display_id          = rest.display_id
    if (rest.partner_name)        params.partner_name        = rest.partner_name
    if (rest.ordering)            params.ordering            = rest.ordering
    return params
}

export function useTreasuryMovements(filters: TreasuryMovementFilters = {}, enabled = true) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const { page_size = 50, page = 1, ...rest } = filters

    const params = { page, page_size, ...movementListParams(rest) }

    const { data: page_, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: [...MOVEMENTS_KEYS.lists(), { page, page_size, ...rest }],
        queryFn: ({ signal }) => treasuryApi.getMovements(params, signal),
        staleTime: staleTime.standard,
        enabled,
    })

    const createMovement = useMutation({
        mutationFn: (payload: MovementCreatePayload) => treasuryApi.createMovement(payload, generateUuidV4()),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [MOVEMENTS_KEYS.all])
            toast.success('Movimiento registrado correctamente')
        },
        onError: (err) => {
            showApiError(err, 'Error al registrar movimiento')
        },
    })

    return {
        page: page_,
        movements: page_?.results ?? [],
        totalCount: page_?.count ?? 0,
        isLoading,
        isRefetching: isFetching && !isLoading,
        isError,
        error,
        refetch,
        createMovement: createMovement.mutateAsync,
        isCreating: createMovement.isPending,
    }
}
