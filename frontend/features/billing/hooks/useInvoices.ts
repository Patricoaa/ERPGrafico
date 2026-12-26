import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { billingApi } from '../api/billingApi'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import type {InvoiceFilters} from '../types'
import { SALES_ROOT_KEY } from '@/lib/query-roots'

import { INVOICES_KEYS, INVOICES_QUERY_KEY } from './queryKeys'
import { staleTime } from '@/lib/query-config'

export { INVOICES_KEYS, INVOICES_QUERY_KEY }

interface UseInvoicesProps {
    filters?: InvoiceFilters
    /** `false` while the list is grouped on the server (ADR-0158 §7). */
    enabled?: boolean
}

export function useInvoices({ filters, enabled = true }: UseInvoicesProps = {}) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const query = useQuery({
        queryKey: INVOICES_KEYS.list(filters),
        queryFn: () => billingApi.getInvoices(filters),
        staleTime: staleTime.standard,
        enabled,
        placeholderData: (prev) => prev,
    })

    const invoices = query.data?.results ?? []
    const showSkeleton = query.isLoading && !invoices.length
    const isRefetching = query.isFetching && !showSkeleton
    const refetch = query.refetch

    const invalidateBilling = () => {
        invalidateCrossFeature(queryClient, [INVOICES_KEYS.all, SALES_ROOT_KEY])
    }

    const annulMutation = useMutation({
        mutationFn: async ({ id, force, reason }: { id: number, force: boolean, reason?: string }) => {
            return billingApi.annulInvoice(id, { force, reason })
        },
        onSuccess: () => {
            markLocalMutation()
            toast.success('Documento anulado correctamente')
            invalidateBilling()
        },
        onError: (error: Error) => {
            // Let component handle specific errors
            console.error("Error annulling invoice", error)
        }
    })

    const confirmMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number, payload: FormData | Record<string, unknown> }) =>
            billingApi.confirmInvoice(id, payload),
        onSuccess: () => {
            markLocalMutation()
            invalidateBilling()
        },
    })

    const registerNoteMutation = useMutation({
        mutationFn: async ({ invoiceId, payload }: { invoiceId: number, payload: FormData }) =>
            billingApi.registerNoteOnInvoice(invoiceId, payload),
        onSuccess: () => {
            markLocalMutation()
            invalidateBilling()
        },
    })

    const posCheckoutMutation = useMutation({
        mutationFn: async ({ payload, idempotencyKey }: { payload: FormData; idempotencyKey: string }) =>
            billingApi.posCheckout(payload, idempotencyKey),
        onSuccess: () => {
            markLocalMutation()
            invalidateBilling()
        },
    })

    const requestCreditMutation = useMutation({
        mutationFn: async (payload: FormData) => billingApi.requestCredit(payload),
        onSuccess: () => {
            markLocalMutation()
            invalidateBilling()
        },
    })

    return {
        page: query.data,
        invoices,
        isLoading: showSkeleton,
        isRefetching,
        isError: query.isError,
        error: query.error,
        refetch,
        annulInvoice: annulMutation.mutateAsync,
        isAnnulling: annulMutation.isPending,
        confirmInvoice: confirmMutation.mutateAsync,
        isConfirming: confirmMutation.isPending,
        registerNoteOnInvoice: registerNoteMutation.mutateAsync,
        posCheckout: posCheckoutMutation.mutateAsync,
        isCheckingOut: posCheckoutMutation.isPending,
        requestCredit: requestCreditMutation.mutateAsync,
        isRequestingCredit: requestCreditMutation.isPending,
    }
}

/**
 * Fetch a single invoice by id. Uses INVOICES_KEYS so mass invalidations
 * also refresh the detail query.
 */
export function useInvoice(id: number | null | undefined) {
    return useQuery({
        queryKey: id ? INVOICES_KEYS.detail(id) : INVOICES_KEYS.detail('noop'),
        queryFn: () => billingApi.getInvoice(id as number),
        staleTime: staleTime.standard,
        enabled: !!id,
    })
}
