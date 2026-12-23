"use client"

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey'
import { showApiError } from '@/lib/errors'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { inventoryApi } from '../api/inventoryApi'
import { describeCopy, type CopyBomPayload } from '../utils/copyBom'
import { BOMS_QUERY_KEY, PRODUCTS_KEYS, VARIANTS_QUERY_KEY } from './queryKeys'

/** Copia la LdM de la plantilla o de una variante a otras variantes (#851). */
export function useCopyBom(templateId: number) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const { keyFor, succeeded, failed } = useIdempotencyKey()

    const mutation = useMutation({
        mutationFn: (payload: CopyBomPayload) => inventoryApi.copyBom(templateId, payload, keyFor(payload)),
        onSuccess: (result) => {
            markLocalMutation()
            succeeded()
            invalidateCrossFeature(queryClient, [PRODUCTS_KEYS.all, BOMS_QUERY_KEY, VARIANTS_QUERY_KEY, ['inventory', 'variants']])
            const { copied, title, description } = describeCopy(result)
            if (copied > 0) toast.success(title, { description })
            else toast.info(title, { description })
        },
        onError: (error) => {
            failed(error)
            showApiError(error, 'No se pudo copiar la LdM')
        },
    })

    return { copyBom: mutation.mutate, isCopying: mutation.isPending }
}
