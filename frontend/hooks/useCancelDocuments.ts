'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import api from '@/lib/api'
import { invalidateCrossFeature } from '@/lib/invalidation'
import {
    INVOICES_ROOT_KEY,
    MOVEMENTS_ROOT_KEY,
    PAYMENTS_ROOT_KEY,
    PURCHASING_ROOT_KEY,
    SALES_ROOT_KEY,
} from '@/lib/query-roots'
import { useRealtime } from '@/features/realtime'

/** Cancela un pago (tesorería). Lo usan orders y treasury: vive en /hooks para que ninguna importe a la otra. */
export function useCancelPayment() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const cancelPaymentMutation = useMutation({
        mutationFn: ({ id, reason }: { id: number; reason?: string }) =>
            api.post(`/treasury/payments/${id}/cancel/`, { reason: reason ?? '' }).then(r => r.data as unknown),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Pago cancelado correctamente')
            invalidateCrossFeature(queryClient, [PAYMENTS_ROOT_KEY, MOVEMENTS_ROOT_KEY, SALES_ROOT_KEY, PURCHASING_ROOT_KEY])
        },
    })
    return { cancelPayment: cancelPaymentMutation.mutateAsync, isCancellingPayment: cancelPaymentMutation.isPending }
}

/** Cancela una factura en borrador (facturación). */
export function useCancelInvoice() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const cancelInvoiceMutation = useMutation({
        mutationFn: ({ id, reason }: { id: number; reason?: string }) =>
            api.post(`/billing/invoices/${id}/cancel/`, { reason: reason ?? '' }).then(r => r.data as unknown),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Borrador cancelado correctamente')
            invalidateCrossFeature(queryClient, [INVOICES_ROOT_KEY, SALES_ROOT_KEY, PURCHASING_ROOT_KEY])
        },
    })
    return { cancelInvoice: cancelInvoiceMutation.mutateAsync, isCancellingInvoice: cancelInvoiceMutation.isPending }
}
