import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { CONTACTS_KEYS } from '@/lib/contact-query-keys'
import { staleTime } from '@/lib/query-config'
import type { Contact } from '@/features/contacts'

/** Lectura de un contacto y su ledger de crédito; la usan ventas y compras sin importar `contacts`. */
export async function fetchContact(id: number): Promise<Contact> {
    const { data } = await api.get<Contact>(`/contacts/${id}/`)
    return data
}

export async function fetchContactCreditLedger(contactId: number): Promise<Array<{ id: number, balance: string | number, [k: string]: unknown }>> {
    const { data } = await api.get<Array<{ id: number, balance: string | number, [k: string]: unknown }>>(`/contacts/${contactId}/credit_ledger/`)
    return data
}

/** Detalle reactivo de un contact. */
export function useContact(id: number | null | undefined) {
    return useQuery({
        queryKey: id ? CONTACTS_KEYS.detail(id) : ['contacts', 'detail', 'noop'],
        queryFn: () => fetchContact(id as number),
        staleTime: staleTime.stable,
        enabled: !!id,
    })
}

export interface PendingDebt {
    id: number
    balance: string | number
    [key: string]: unknown
}

/**
 * Ledger de crédito del contacto: lista de deudas pendientes (saldo > 0).
 * Solo se devuelven las que tienen balance positivo.
 */
export function useContactCreditLedger(contactId: number | null | undefined) {
    return useQuery<PendingDebt[]>({
        queryKey: contactId ? [...CONTACTS_KEYS.detail(contactId), 'creditLedger'] : ['contacts', 'creditLedger', 'noop'],
        queryFn: async () => {
            const data = await fetchContactCreditLedger(contactId as number)
            return data.filter(d => Number(d.balance) > 0)
        },
        staleTime: staleTime.standard,
        enabled: !!contactId,
    })
}
