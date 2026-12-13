import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { ALLOWED_PAYMENT_METHODS_KEYS } from '@/hooks/useAllowedPaymentMethods'
import { showApiError } from '@/lib/errors'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { treasuryApi } from '../api/treasuryApi'
import type { BankOnboardingPayload } from '../types'
import { BANKS_KEYS, PAYMENT_METHODS_KEYS, TREASURY_ACCOUNTS_KEYS } from './queryKeys'

/** Creates a bank with its accounts and cards in one request (ADR-0213). */
export function useBankOnboarding() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const mutation = useMutation({
        mutationFn: (payload: BankOnboardingPayload) => treasuryApi.onboardBank(payload),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [
                BANKS_KEYS.all,
                TREASURY_ACCOUNTS_KEYS.all,
                PAYMENT_METHODS_KEYS.all,
                ALLOWED_PAYMENT_METHODS_KEYS.all,
            ])
            toast.success('Banco creado')
        },
        onError: (error: Error) => showApiError(error, 'Error al crear el banco'),
    })

    return { onboardBank: mutation.mutateAsync, isOnboarding: mutation.isPending }
}
