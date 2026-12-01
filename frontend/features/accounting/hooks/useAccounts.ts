import { showApiError } from "@/lib/errors"
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { accountingApi } from '../api/accountingApi'
import type { AccountFilters, AccountPayload, Account } from '../types'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'

import { ACCOUNTS_QUERY_KEY, ACCOUNTS_MAPPINGS_QUERY_KEY } from './queryKeys'
import { staleTime } from '@/lib/query-config'

export { ACCOUNTS_QUERY_KEY, ACCOUNTS_MAPPINGS_QUERY_KEY }

interface UseAccountsProps {
    filters?: AccountFilters
}

const EMPTY_ARRAY: Account[] = []


export function useAccounts({ filters }: UseAccountsProps = {}) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: accounts, isLoading, isError, refetch } = useQuery({
        queryKey: [...ACCOUNTS_QUERY_KEY, filters],
        queryFn: () => accountingApi.getAccounts(filters),
        staleTime: staleTime.reference, // 15 min — datos quasi-estáticos
    })

    const createMutation = useMutation({
        mutationFn: (payload: AccountPayload) => accountingApi.createAccount(payload),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ACCOUNTS_QUERY_KEY])
            toast.success('Cuenta creada exitosamente')
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al crear la cuenta')
        }
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, payload }: { id: number, payload: Partial<AccountPayload> }) =>
            accountingApi.updateAccount(id, payload),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ACCOUNTS_QUERY_KEY])
            toast.success('Cuenta actualizada exitosamente')
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al actualizar la cuenta')
        }
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => accountingApi.deleteAccount(id),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ACCOUNTS_QUERY_KEY])
            toast.success('Cuenta eliminada exitosamente')
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al eliminar la cuenta')
        }
    })

    /** Archivo pattern: soft-delete via `is_active=false`. Hard DELETE is blocked server-side (405). */
    const archiveMutation = useMutation({
        mutationFn: ({ id, is_active }: { id: number, is_active: boolean }) =>
            accountingApi.archiveAccount(id, is_active),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ACCOUNTS_QUERY_KEY])
            queryClient.invalidateQueries({ queryKey: ['/accounting/accounts', String(id)] })
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al archivar la cuenta')
        }
    })

    return {
        accounts: accounts || EMPTY_ARRAY,
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        refetch,
        createAccount: createMutation.mutateAsync,
        updateAccount: updateMutation.mutateAsync,
        deleteAccount: deleteMutation.mutateAsync,
        archiveAccount: archiveMutation.mutateAsync,
        isCreating: createMutation.isPending,
        isUpdating: updateMutation.isPending,
        isDeleting: deleteMutation.isPending
    }
}

export const useAccountingAccounts = useAccounts
