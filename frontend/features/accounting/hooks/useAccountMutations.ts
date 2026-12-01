"use client"

import { showApiError } from "@/lib/errors"
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { accountingApi } from '../api/accountingApi'
import type { AccountPayload } from '../types'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature } from '@/lib/invalidation'

import { ACCOUNTS_QUERY_KEY } from './queryKeys'

export function useAccountMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const createAccount = useMutation({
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

    const updateAccount = useMutation({
        mutationFn: ({ id, payload }: { id: number, payload: Partial<AccountPayload> }) =>
            accountingApi.updateAccount(id, payload),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ACCOUNTS_QUERY_KEY])
            // Detail loaded by id for the drawer (useRecordById, ADR-0170): only this account's.
            queryClient.invalidateQueries({ queryKey: ['/accounting/accounts', String(id)] })
            toast.success('Cuenta actualizada exitosamente')
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al actualizar la cuenta')
        }
    })

    const deleteAccount = useMutation({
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

    /** Archive pattern: soft-delete via `is_active=false`. Hard DELETE is blocked server-side (405). */
    const archiveAccount = useMutation({
        mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) => accountingApi.archiveAccount(id, is_active),
        onSuccess: (_, { id, is_active }) => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [ACCOUNTS_QUERY_KEY])
            queryClient.invalidateQueries({ queryKey: ['/accounting/accounts', String(id)] })
            toast.success(is_active ? 'Cuenta restaurada correctamente' : 'Cuenta archivada correctamente')
        },
    })

    return {
        archiveAccount: archiveAccount.mutateAsync,
        createAccount: createAccount.mutateAsync,
        updateAccount: updateAccount.mutateAsync,
        deleteAccount: deleteAccount.mutateAsync,
        isCreating: createAccount.isPending,
        isUpdating: updateAccount.isPending,
        isDeleting: deleteAccount.isPending,
    }
}
