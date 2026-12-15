"use client"

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { showApiError } from '@/lib/errors'
import { staleTime } from '@/lib/query-config'
import { useRealtime } from '@/features/realtime'
import { treasuryApi } from '../api/treasuryApi'
import { MOVEMENTS_KEYS, PAYMENTS_KEYS, TERMINAL_SALES_KEYS, TERMINAL_SETTLEMENTS_KEYS } from './queryKeys'
import type { TerminalSettlementFilters, TerminalSettlementManualPayload, UnsettledTerminalSalesFilters } from '../types'

function cleanParams<T extends object>(filters: T): T {
    return Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && v !== ''),
    ) as T
}

/** Lista paginada de abonos de terminal (ADR-0224). */
export function useTerminalSettlements(filters: TerminalSettlementFilters = {}) {
    const { page = 1, page_size = 50, ...rest } = filters
    const params: TerminalSettlementFilters = { ...cleanParams(rest), page, page_size }

    const { data, isLoading, isFetching, isError, refetch } = useQuery({
        queryKey: [...TERMINAL_SETTLEMENTS_KEYS.lists(), params],
        queryFn: ({ signal }) => treasuryApi.getTerminalSettlements(params, signal),
        staleTime: staleTime.standard,
    })

    return {
        page: data,
        settlements: data?.results ?? [],
        isLoading,
        isRefetching: isFetching && !isLoading,
        isError,
        refetch,
    }
}

/** Detalle de un abono, con sus pagos. */
export function useTerminalSettlement(id: number | null | undefined) {
    const { data, isLoading, isError } = useQuery({
        queryKey: TERMINAL_SETTLEMENTS_KEYS.detail(id ?? 0),
        queryFn: () => treasuryApi.getTerminalSettlement(id as number),
        enabled: typeof id === 'number',
        staleTime: staleTime.standard,
    })

    return { settlement: data, isLoading, isError }
}

/** Ventas con tarjeta sin abono vigente de un proveedor: candidatas al registro manual. */
export function useUnsettledTerminalSales(filters: UnsettledTerminalSalesFilters | null) {
    const params = filters ? cleanParams({ page_size: 200, ...filters }) : null
    const { data, isLoading, isError } = useQuery({
        queryKey: [...TERMINAL_SETTLEMENTS_KEYS.unsettledSales(), params],
        queryFn: ({ signal }) => treasuryApi.getUnsettledTerminalSales(params as UnsettledTerminalSalesFilters, signal),
        enabled: params !== null,
        staleTime: staleTime.standard,
    })

    return { sales: data?.results ?? [], totalCount: data?.count ?? 0, isLoading: params !== null && isLoading, isError }
}

/** Confirmar, anular y registrar a mano abonos. */
export function useTerminalSettlementMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const onChanged = () => {
        markLocalMutation()
        invalidateCrossFeature(queryClient, [
            TERMINAL_SETTLEMENTS_KEYS.all,
            TERMINAL_SALES_KEYS.all,
            MOVEMENTS_KEYS.all,
            PAYMENTS_KEYS.all,
        ])
    }

    const confirm = useMutation({
        mutationFn: ({ id, paymentMethod }: { id: number; paymentMethod: number | null }) =>
            treasuryApi.confirmTerminalSettlement(id, paymentMethod),
        onSuccess: () => {
            onChanged()
            toast.success('Abono confirmado: se registró el ingreso al banco')
        },
        onError: (err) => showApiError(err, 'No se pudo confirmar el abono'),
    })

    const cancel = useMutation({
        mutationFn: ({ id, reason }: { id: number; reason: string }) => treasuryApi.cancelTerminalSettlement(id, reason),
        onSuccess: () => {
            onChanged()
            toast.success('Abono anulado')
        },
        onError: (err) => showApiError(err, 'No se pudo anular el abono'),
    })

    const createManual = useMutation({
        mutationFn: (payload: TerminalSettlementManualPayload) => treasuryApi.createManualTerminalSettlement(payload),
        onSuccess: () => {
            onChanged()
            toast.success('Abono manual registrado en borrador')
        },
        onError: (err) => showApiError(err, 'No se pudo registrar el abono'),
    })

    return {
        confirmSettlement: confirm.mutateAsync,
        isConfirming: confirm.isPending,
        cancelSettlement: cancel.mutateAsync,
        isCancelling: cancel.isPending,
        createManualSettlement: createManual.mutateAsync,
        isCreatingManual: createManual.isPending,
    }
}
