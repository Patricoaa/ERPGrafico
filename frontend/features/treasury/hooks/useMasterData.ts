import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { useRealtime } from '@/features/realtime'
import { toast } from 'sonner'
import { treasuryApi } from '../api/treasuryApi'
import { BANKS_KEYS, PAYMENT_METHODS_KEYS } from './queryKeys'
import type { Bank, BankCreatePayload, BankUpdatePayload } from '../types'
import type { PaymentMethod, PaymentMethodCreatePayload, PaymentMethodUpdatePayload } from '../types'
import { getErrorMessage } from '@/lib/errors'
import { ALLOWED_PAYMENT_METHODS_KEYS } from '@/hooks/useAllowedPaymentMethods'
import { staleTime } from '@/lib/query-config'

export type { Bank, PaymentMethod }
export { BANKS_KEYS, PAYMENT_METHODS_KEYS }

export function useBanks() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: banks, isLoading, isError, error, refetch } = useQuery<Bank[]>({
        queryKey: BANKS_KEYS.list(),
        queryFn: treasuryApi.getBanks,
        staleTime: staleTime.reference,
    })

    const invalidate = (id?: number) => {
        invalidateCrossFeature(queryClient, [BANKS_KEYS.all])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170): only this bank's.
        if (id) queryClient.invalidateQueries({ queryKey: ['/treasury/banks', String(id)] })
    }

    const createMutation = useMutation({
        mutationFn: (payload: BankCreatePayload) => treasuryApi.createBank(payload),
        onSuccess: () => {
            markLocalMutation()
            invalidate()
            toast.success('Banco creado')
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, payload }: { id: number; payload: BankUpdatePayload }) =>
            treasuryApi.updateBank(id, payload),
        onSuccess: (_data, v) => {
            markLocalMutation()
            invalidate(v.id)
            toast.success('Banco actualizado')
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    })

    const archiveMutation = useMutation({
        mutationFn: (id: number) => treasuryApi.archiveBank(id),
        onSuccess: (_data, id) => {
            markLocalMutation()
            invalidate(id)
            toast.success('Banco archivado')
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    })

    const restoreMutation = useMutation({
        mutationFn: (id: number) => treasuryApi.restoreBank(id),
        onSuccess: (_data, id) => {
            markLocalMutation()
            invalidate(id)
            toast.success('Banco restaurado')
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => treasuryApi.deleteBank(id),
        onSuccess: (_data, id) => {
            markLocalMutation()
            invalidate(id)
            toast.success('Banco eliminado')
        },
        onError: (err) => toast.error(getErrorMessage(err)),
    })

    return {
        banks: banks ?? [],
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        error,
        refetch,
        createBank: createMutation.mutateAsync,
        updateBank: updateMutation.mutateAsync,
        archiveBank: archiveMutation.mutateAsync,
        restoreBank: restoreMutation.mutateAsync,
        deleteBank: deleteMutation.mutateAsync,
        isCreating: createMutation.isPending,
        isUpdating: updateMutation.isPending,
        isArchiving: archiveMutation.isPending,
        isRestoring: restoreMutation.isPending,
    }
}

export function usePaymentMethods() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: methods, isLoading, isError, error, refetch } = useQuery<PaymentMethod[]>({
        queryKey: PAYMENT_METHODS_KEYS.list(),
        queryFn: treasuryApi.getPaymentMethods,
        staleTime: staleTime.reference,
    })

    const invalidate = (id?: number) => {
        invalidateCrossFeature(queryClient, [PAYMENT_METHODS_KEYS.all, ALLOWED_PAYMENT_METHODS_KEYS.all])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170): only this method's.
        if (id) queryClient.invalidateQueries({ queryKey: ['/treasury/payment-methods', String(id)] })
    }

    const createMutation = useMutation({
        mutationFn: (payload: PaymentMethodCreatePayload) => treasuryApi.createPaymentMethod(payload),
        onSuccess: () => {
            markLocalMutation()
            invalidate()
            toast.success('Método creado')
        },
        onError: () => toast.error('Error al guardar método'),
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, payload }: { id: number; payload: PaymentMethodUpdatePayload }) =>
            treasuryApi.updatePaymentMethod(id, payload),
        onSuccess: (_data, v) => {
            markLocalMutation()
            invalidate(v.id)
            toast.success('Método actualizado')
        },
        onError: () => toast.error('Error al guardar método'),
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => treasuryApi.deletePaymentMethod(id),
        onSuccess: (_data, id) => {
            markLocalMutation()
            invalidate(id)
            toast.success('Método eliminado')
        },
        onError: () => toast.error('Error al eliminar'),
    })

    /** Archivo pattern: soft-delete via `is_active=false` (hard DELETE is blocked server-side with 405). */
    const archiveMutation = useMutation({
        mutationFn: ({ id, is_active }: { id: number, is_active: boolean }) =>
            treasuryApi.updatePaymentMethod(id, { is_active }),
        onSuccess: (_data, v) => {
            markLocalMutation()
            invalidate(v.id)
        },
        onError: () => toast.error('Error al archivar el método'),
    })

    return {
        methods: methods ?? [],
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        error,
        refetch,
        createMethod: createMutation.mutateAsync,
        updateMethod: updateMutation.mutateAsync,
        deleteMethod: deleteMutation.mutateAsync,
        archiveMethod: archiveMutation.mutateAsync,
        isCreating: createMutation.isPending,
        isUpdating: updateMutation.isPending,
    }
}
