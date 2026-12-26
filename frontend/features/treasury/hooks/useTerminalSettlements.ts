"use client"

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { showApiError } from '@/lib/errors'
import { staleTime } from '@/lib/query-config'
import { useRealtime } from '@/features/realtime'
import { treasuryApi } from '../api/treasuryApi'
import { MOVEMENTS_KEYS, PAYMENTS_KEYS, TERMINAL_SALES_KEYS, TERMINAL_SETTLEMENT_ADJUSTMENTS_KEYS, TERMINAL_SETTLEMENTS_KEYS } from './queryKeys'
import type {
    ResolveReversedSalePayload, TerminalSettlementAdjustmentFilters, TerminalSettlementFilters,
    TerminalSettlementInvoicePeriod, TerminalSettlementManualPayload, UnsettledTerminalSalesFilters,
} from '../types'

function cleanParams<T extends object>(filters: T): T {
    return Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && v !== ''),
    ) as T
}

/** Lista paginada de abonos de terminal (ADR-0224). */
export function useTerminalSettlements(filters: TerminalSettlementFilters = {}) {
    const { page = 1, page_size = 50, ...rest } = filters
    const params: TerminalSettlementFilters = { ...cleanParams(rest), page, page_size }

    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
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
        error,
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

/** Totales del mes a facturar (abonos confirmados sin factura, por fecha de abono). */
export function useTerminalSettlementInvoicePreview(period: TerminalSettlementInvoicePeriod | null) {
    const { data, isLoading, isError } = useQuery({
        queryKey: [...TERMINAL_SETTLEMENTS_KEYS.invoicePreview(), period],
        queryFn: ({ signal }) => treasuryApi.getTerminalSettlementInvoicePreview(period as TerminalSettlementInvoicePeriod, signal),
        enabled: period !== null,
        staleTime: staleTime.standard,
    })

    return { preview: data, isLoading: period !== null && isLoading, isError }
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
            TERMINAL_SETTLEMENT_ADJUSTMENTS_KEYS.all,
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

    const reopen = useMutation({
        mutationFn: ({ id, reason }: { id: number; reason: string }) => treasuryApi.reopenTerminalSettlement(id, reason),
        onSuccess: () => {
            onChanged()
            toast.success('Abono reabierto y recalculado: revíselo y confírmelo de nuevo')
        },
        onError: (err) => showApiError(err, 'No se pudo reabrir el abono'),
    })

    const createInvoice = useMutation({
        mutationFn: (formData: FormData) => treasuryApi.createTerminalSettlementInvoice(formData),
        onSuccess: (result) => {
            onChanged()
            toast.success(`Factura ${result.number} registrada con ${result.settlements} abono(s)`)
        },
        onError: (err) => showApiError(err, 'No se pudo registrar la factura de comisiones'),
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
        reopenSettlement: reopen.mutateAsync,
        isReopening: reopen.isPending,
        createInvoice: createInvoice.mutateAsync,
        isCreatingInvoice: createInvoice.isPending,
        createManualSettlement: createManual.mutateAsync,
        isCreatingManual: createManual.isPending,
    }
}

/** Mesa de ajustes de abonos: lista paginada de incidencias. */
export function useTerminalSettlementAdjustments(filters: TerminalSettlementAdjustmentFilters = {}) {
    const { page = 1, page_size = 50, ...rest } = filters
    const params: TerminalSettlementAdjustmentFilters = { ...cleanParams(rest), page, page_size }

    const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: [...TERMINAL_SETTLEMENT_ADJUSTMENTS_KEYS.lists(), params],
        queryFn: ({ signal }) => treasuryApi.getTerminalSettlementAdjustments(params, signal),
        staleTime: staleTime.standard,
    })

    return {
        page: data,
        adjustments: data?.results ?? [],
        isLoading,
        isRefetching: isFetching && !isLoading,
        isError,
        error,
        refetch,
    }
}

export function useTerminalSettlementAdjustment(id: number | null | undefined) {
    const { data, isLoading, isError } = useQuery({
        queryKey: TERMINAL_SETTLEMENT_ADJUSTMENTS_KEYS.detail(id ?? 0),
        queryFn: () => treasuryApi.getTerminalSettlementAdjustment(id as number),
        enabled: typeof id === 'number',
        staleTime: staleTime.standard,
    })

    return { adjustment: data, isLoading, isError }
}

/** Resolver (venta anulada descontada por TUU) o descartar una incidencia. */
export function useTerminalSettlementAdjustmentMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const onChanged = () => {
        markLocalMutation()
        invalidateCrossFeature(queryClient, [
            TERMINAL_SETTLEMENT_ADJUSTMENTS_KEYS.all,
            TERMINAL_SETTLEMENTS_KEYS.all,
            MOVEMENTS_KEYS.all,
            PAYMENTS_KEYS.all,
        ])
    }

    const resolve = useMutation({
        mutationFn: ({ id, payload }: { id: number; payload: ResolveReversedSalePayload }) =>
            treasuryApi.resolveTerminalSettlementAdjustment(id, payload),
        onSuccess: () => {
            onChanged()
            toast.success('Descuento registrado: concílielo junto al ingreso de ese abono')
        },
        onError: (err) => showApiError(err, 'No se pudo registrar el descuento'),
    })

    const dismiss = useMutation({
        mutationFn: ({ id, notes }: { id: number; notes: string }) => treasuryApi.dismissTerminalSettlementAdjustment(id, notes),
        onSuccess: () => {
            onChanged()
            toast.success('Ajuste descartado')
        },
        onError: (err) => showApiError(err, 'No se pudo descartar el ajuste'),
    })

    return {
        resolveAdjustment: resolve.mutateAsync,
        isResolving: resolve.isPending,
        dismissAdjustment: dismiss.mutateAsync,
        isDismissing: dismiss.isPending,
    }
}
