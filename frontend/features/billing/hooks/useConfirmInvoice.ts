'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { billingApi } from '../api/billingApi'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { PURCHASING_ROOT_KEY, SALES_ROOT_KEY } from '@/lib/query-roots'
import { INVOICES_QUERY_KEY } from './queryKeys'

/** Confirma una factura (folio, fecha y adjunto). La usan el registro de facturas y las acciones de orden. */
export function useConfirmInvoice() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const confirmInvoiceMutation = useMutation({
        mutationFn: ({ id, formData }: { id: number; formData: FormData | Record<string, unknown> }) =>
            billingApi.confirmInvoice(id, formData),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [INVOICES_QUERY_KEY, SALES_ROOT_KEY, PURCHASING_ROOT_KEY])
        },
    })
    return { confirmInvoice: confirmInvoiceMutation.mutateAsync, isConfirmingInvoice: confirmInvoiceMutation.isPending }
}
