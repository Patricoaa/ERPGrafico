import { showApiError } from "@/lib/errors"
import { useQueryClient, useMutation, useQuery } from '@tanstack/react-query'
import { contactsApi } from '../api/contactsApi'
import { toast } from 'sonner'
import { type ContactFilters, type ContactPayload } from '../types'
import { SALES_KEYS } from '@/features/sales'
import { PURCHASING_KEYS } from '@/features/purchasing'
import { useRealtime } from '@/features/realtime'
import { invalidateCrossFeature, invalidateRecordDetails } from '@/lib/invalidation'

import { CONTACTS_KEYS } from './queryKeys'
import { staleTime } from '@/lib/query-config'

export { CONTACTS_KEYS }

export function useContacts({ filters, pageIndex = 0, pageSize = 50 }: { filters?: ContactFilters; pageIndex?: number; pageSize?: number } = {}) {
    const query = useQuery({
        queryKey: [...CONTACTS_KEYS.list(filters || {}), { pageIndex, pageSize }],
        queryFn: () => contactsApi.getContactsPage(filters, { pageIndex, pageSize }),
        staleTime: staleTime.stable, // 5 min
        placeholderData: (prev) => prev,
    })

    const contacts = query.data?.results ?? []
    /** Server total (not the page length): the list shows it and pages through every contact. */
    const total = query.data?.count ?? 0
    const showSkeleton = query.isLoading && !contacts.length
    const isRefetching = query.isFetching && !showSkeleton
    const refetch = query.refetch

    return {
        contacts,
        total,
        isLoading: showSkeleton,
        isRefetching,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError: query.isError,
        error: query.error,
        refetch,
        ...useContactMutations()
    }
}

export function useContactMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const createMutation = useMutation({
        mutationFn: contactsApi.createContact,
        onSuccess: () => {
            markLocalMutation()
            toast.success('Contacto creado exitosamente')
            // A new contact might appear in order/purchase contact filter dropdowns
            invalidateCrossFeature(queryClient, [CONTACTS_KEYS.lists(), [...SALES_KEYS.all, 'orders'], PURCHASING_KEYS.orders()])
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al crear el contacto')
        }
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, payload }: { id: number, payload: Partial<ContactPayload> }) =>
            contactsApi.updateContact(id, payload),
        onSuccess: (data) => {
            markLocalMutation()
            toast.success('Contacto actualizado exitosamente')
            // Contact name change propagates to order/purchase contact display
            invalidateCrossFeature(queryClient, [CONTACTS_KEYS.lists(), CONTACTS_KEYS.detail(data.id), [...SALES_KEYS.all, 'orders'], PURCHASING_KEYS.orders()])
            // Detail loaded by id for the drawer (useRecordById, ADR-0170).
            queryClient.invalidateQueries({ queryKey: ['/contacts', String(data.id)] })
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al actualizar el contacto')
        }
    })

    const deleteMutation = useMutation({
        mutationFn: contactsApi.deleteContact,
        onSuccess: (_, id) => {
            markLocalMutation()
            toast.success('Contacto eliminado exitosamente')
            invalidateCrossFeature(queryClient, [CONTACTS_KEYS.lists()])
            invalidateRecordDetails(queryClient, '/contacts', id)
        },
        onError: (error: Error) => {
            console.error(error)
            toast.error('No se pudo eliminar el contacto. Puede que tenga documentos asociados.')
        }
    })

    /** Archivo pattern: soft-delete via `is_active=false` (hard DELETE is blocked server-side with 405). */
    const archiveMutation = useMutation({
        mutationFn: ({ id, is_active }: { id: number, is_active: boolean }) =>
            contactsApi.archiveContact(id, is_active),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [CONTACTS_KEYS.lists()])
            // Only this contact's detail: refreshing others would reset forms being edited (ADR-0170).
            queryClient.invalidateQueries({ queryKey: ['/contacts', String(id)] })
        },
        onError: (error: Error) => {
            showApiError(error, 'No se pudo archivar el contacto')
        }
    })

    return {
        createContact: createMutation.mutateAsync,
        updateContact: updateMutation.mutateAsync,
        deleteContact: deleteMutation.mutateAsync,
        archiveContact: archiveMutation.mutateAsync,
        isCreating: createMutation.isPending,
        isUpdating: updateMutation.isPending,
        isDeleting: deleteMutation.isPending,
    }
}

export function useContactInsights(id: number | undefined) {
    return useQuery({
        queryKey: id ? CONTACTS_KEYS.insights(id) : ['contacts', 'insights', 'noop'],
        queryFn: () => contactsApi.getInsights(id as number),
        enabled: !!id,
        staleTime: staleTime.stable, // 5 min
    })
}

export { useContact, useContactCreditLedger, type PendingDebt } from '@/hooks/useContact'
