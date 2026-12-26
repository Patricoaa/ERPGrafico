import { showApiError } from "@/lib/errors"
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { toast } from 'sonner'
import { treasuryApi } from '../api/treasuryApi'
import { TREASURY_ACCOUNTS_KEYS, PAYMENT_METHODS_KEYS } from './queryKeys'
import { useRealtime } from '@/features/realtime'
import type { TreasuryAccount, TreasuryAccountCreatePayload, TreasuryAccountUpdatePayload, TreasuryAccountProvisionPayload } from '../types'
import { staleTime } from '@/lib/query-config'

export { TREASURY_ACCOUNTS_KEYS }

/**
 * Asistente de alta: crea una cuenta y auto-provisiona sus formas de pago.
 * Invalida cuentas + métodos de pago (ambos cambian en la misma operación).
 */
export function useProvisionAccount() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const provisionMutation = useMutation({
        mutationFn: (payload: TreasuryAccountProvisionPayload) =>
            treasuryApi.provisionAccount(payload),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Cuenta creada con sus formas de pago')
            invalidateCrossFeature(queryClient, [TREASURY_ACCOUNTS_KEYS.all, PAYMENT_METHODS_KEYS.all])
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al crear la cuenta')
        },
    })

    return { provision: provisionMutation.mutateAsync, isProvisioning: provisionMutation.isPending }
}

export interface TreasuryAccountFilters {
    name?: string
    account_type?: string
}

interface UseTreasuryAccountsReturn {
    accounts: TreasuryAccount[]
    refetch: () => Promise<unknown>
    createAccount: (payload: TreasuryAccountCreatePayload) => Promise<TreasuryAccount>
    updateAccount: (params: { id: number, payload: TreasuryAccountUpdatePayload }) => Promise<TreasuryAccount>
    deleteAccount: (id: number) => Promise<void>
    archiveAccount: (params: { id: number, is_active: boolean }) => Promise<TreasuryAccount>
    isCreating: boolean
    isUpdating: boolean
    isLoading: boolean
    isRefetching: boolean
    isError: boolean
    error: Error | null
}

export function useTreasuryAccounts({ filters, enabled = true }: { filters?: TreasuryAccountFilters; enabled?: boolean } = {}): UseTreasuryAccountsReturn {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: accounts, isLoading, isFetching, isError, error, refetch } = useQuery({
        queryKey: [...TREASURY_ACCOUNTS_KEYS.lists(), filters],
        queryFn: () => treasuryApi.getAccounts(filters),
        enabled,
        staleTime: staleTime.stable,
    })

    const invalidate = (id?: number) => {
        invalidateCrossFeature(queryClient, [TREASURY_ACCOUNTS_KEYS.lists(), TREASURY_ACCOUNTS_KEYS.details()])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170): only this account's.
        if (id) queryClient.invalidateQueries({ queryKey: ['/treasury/accounts', String(id)] })
    }

    const createMutation = useMutation({
        mutationFn: (payload: TreasuryAccountCreatePayload) =>
            treasuryApi.createAccount(payload),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Cuenta creada')
            invalidate()
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al crear la cuenta')
        }
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, payload }: { id: number, payload: TreasuryAccountUpdatePayload }) =>
            treasuryApi.updateAccount(id, payload),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            toast.success('Cuenta actualizada')
            invalidate(id)
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al actualizar la cuenta')
        }
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => treasuryApi.deleteAccount(id),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Cuenta eliminada')
            invalidate()
        },
        onError: () => {
            toast.error('Error al eliminar')
        }
    })

    /** Archivo pattern: soft-delete via `is_active=false` (hard DELETE is blocked server-side with 405). */
    const archiveMutation = useMutation({
        mutationFn: ({ id, is_active }: { id: number, is_active: boolean }) =>
            treasuryApi.updateAccount(id, { is_active }),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            invalidate(id)
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al archivar la cuenta')
        }
    })

    return {
        accounts: (accounts as TreasuryAccount[]) ?? [],
        refetch,
        createAccount: createMutation.mutateAsync,
        updateAccount: updateMutation.mutateAsync,
        deleteAccount: deleteMutation.mutateAsync,
        archiveAccount: archiveMutation.mutateAsync,
        isCreating: createMutation.isPending,
        isUpdating: updateMutation.isPending,
        isLoading,
        isRefetching: isFetching && !isLoading,
        isError,
        error,
    }
}
