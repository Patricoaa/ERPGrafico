"use client"

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRealtime } from '@/features/realtime'
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { inventoryApi, type ConvertToVariantsPayload } from '../api/inventoryApi'
import { BOMS_QUERY_KEY, PRODUCTS_KEYS, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY } from './queryKeys'

/** Convierte un producto existente en la primera variante de una plantilla nueva (ADR-0241). El modal muestra los errores. */
export function useConvertToVariants() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const { keyFor, succeeded, failed } = useIdempotencyKey()

    const mutation = useMutation({
        mutationFn: ({ productId, payload }: { productId: number; payload: ConvertToVariantsPayload }) =>
            inventoryApi.convertToVariants(productId, payload, keyFor({ productId, payload })),
        onSuccess: (_, { productId }) => {
            markLocalMutation()
            succeeded()
            invalidateCrossFeature(queryClient, [PRODUCTS_KEYS.all, BOMS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY])
            queryClient.invalidateQueries({ queryKey: ['/inventory/products', String(productId)] })
        },
        onError: failed,
    })

    return { convertToVariants: mutation.mutateAsync }
}
