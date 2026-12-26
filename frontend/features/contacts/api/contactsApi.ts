import api from '@/lib/api'
import { fetchContact, fetchContactCreditLedger } from '@/hooks/useContact'
import { toPage, type Page } from '@/lib/pagination'
import type { Contact, ContactFilters, ContactPayload, InsightsData } from '../types'

/**
 * Centralized API service for contacts operations
 */
export const contactsApi = {
    /**
     * Fetch all contacts with optional filtering
     */
    getContacts: async (filters?: ContactFilters): Promise<Contact[]> => {
        const params = new URLSearchParams()
        if (filters?.search) params.append('search', filters.search)
        if (filters?.role) params.append('role', filters.role)
        if (filters?.tax_id) params.append('tax_id', filters.tax_id)
        if (filters?.is_default_customer !== undefined) params.append('is_default_customer', String(filters.is_default_customer))
        if (filters?.is_default_vendor !== undefined) params.append('is_default_vendor', String(filters.is_default_vendor))
        params.set('page_size', '200')

        const { data } = await api.get<{ results: Contact[] }>('/contacts/', { params })
        return data.results
    },

    /**
     * One page of contacts with the server total (pagination-contract §1.1): the list shows the real
     * count and pages through every contact instead of cutting at the first 200.
     */
    getContactsPage: async (filters: ContactFilters | undefined, { pageIndex, pageSize }: { pageIndex: number; pageSize: number }): Promise<Page<Contact>> => {
        const params = new URLSearchParams()
        if (filters?.search) params.append('search', filters.search)
        if (filters?.role) params.append('role', filters.role)
        if (filters?.tax_id) params.append('tax_id', filters.tax_id)
        if (filters?.is_default_customer !== undefined) params.append('is_default_customer', String(filters.is_default_customer))
        if (filters?.is_default_vendor !== undefined) params.append('is_default_vendor', String(filters.is_default_vendor))
        if (filters?.is_active) params.append('is_active', String(filters.is_active))
        params.set('page', String(pageIndex + 1))
        params.set('page_size', String(pageSize))

        const { data } = await api.get<unknown>('/contacts/', { params })
        return toPage<Contact>(data, pageIndex, pageSize)
    },

    /**
     * Fetch a single contact by ID
     */
    getContact: fetchContact,

    /**
     * Create a new contact
     */
    createContact: async (payload: ContactPayload): Promise<Contact> => {
        const { data } = await api.post<Contact>('/contacts/', payload)
        return data
    },

    /**
     * Update an existing contact
     */
    updateContact: async (id: number, payload: Partial<ContactPayload>): Promise<Contact> => {
        const { data } = await api.patch<Contact>(`/contacts/${id}/`, payload)
        return data
    },

    /**
     * Delete a contact
     */
    deleteContact: async (id: number): Promise<void> => {
        await api.delete(`/contacts/${id}/`)
    },

    /** Archivo pattern: soft-delete via `is_active=false` (hard DELETE is blocked server-side with 405). */
    archiveContact: async (id: number, is_active: boolean): Promise<Contact> => {
        const { data } = await api.patch<Contact>(`/contacts/${id}/`, { is_active })
        return data
    },

    /**
     * Credit ledger del contacto — lista de deudas pendientes (saldo > 0
     * tras filtro client-side opcional). Consumido por el wizard de checkout
     * para mostrar saldo a aplicar al pagar.
     */
    getCreditLedger: fetchContactCreditLedger,

    /**
     * Fetch insights for a contact
     */
    getInsights: async (id: number): Promise<InsightsData> => {
        const { data } = await api.get<InsightsData>(`/contacts/${id}/insights/`)
        return data
    }
}
