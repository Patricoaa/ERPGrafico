import api from '@/lib/api'
import { errorStatus } from '@/lib/errors'
import type { OperatorPurpose } from '@/lib/pos-operator'
import { fetchPOSSessions } from '@/hooks/usePOSSessions'
import type { IdentifyOperatorPayload, POSReportData, PosProductDetail, SyncResponse, OperatorPassResponse, PosOperator, POSJustifyOptions, POSSession, Product } from '../types'

/** Cliente por defecto del POS: solo se leen estos campos; el resto se conserva tal cual. */
interface DefaultCustomer {
    id: number
    is_default_customer: boolean
    [key: string]: unknown
}

export const posApi = {
    // ── Escaneo de documentos (QR internos) ──
    /** OV a la que pertenece una OT (null si es manual). Acepta `sale_order` como objeto `{id}` o como id. */
    getWorkOrderSaleOrderId: async (id: number): Promise<number | null> => {
        const { data } = await api.get<{ sale_order?: { id: number } | number | null }>(`/production/orders/${id}/`)
        const ref = data.sale_order
        if (ref == null) return null
        return typeof ref === 'object' ? ref.id : ref
    },
    /** Producto o variante que responde a un código exacto (ADR-0221); null si ninguno. */
    getProductByCode: async (code: string): Promise<Product | null> => {
        try {
            const { data } = await api.get<Product>('/inventory/products/by-code/', { params: { code } })
            return data
        } catch (error) {
            if (errorStatus(error) === 404) return null
            throw error
        }
    },
    // ── Drafts ──
    getDrafts: async (params?: Record<string, unknown>) => {
        const { data } = await api.get<{ results: Record<string, unknown>[] }>('/sales/pos-drafts/', { params })
        return data.results
    },
    getDraft: (id: number, params?: Record<string, unknown>) =>
        api.get<unknown>(`/sales/pos-drafts/${id}/`, { params }).then(r => r.data),
    createDraft: (payload: Record<string, unknown>) =>
        api.post<unknown>('/sales/pos-drafts/', payload).then(r => r.data),
    updateDraft: (id: number, payload: Record<string, unknown>) =>
        api.put<unknown>(`/sales/pos-drafts/${id}/`, payload).then(r => r.data),
    deleteDraft: (id: number, params?: Record<string, unknown>) =>
        api.delete<unknown>(`/sales/pos-drafts/${id}/`, { params }).then(r => r.data),
    syncDrafts: (params?: Record<string, unknown>) =>
        api.get<SyncResponse>('/sales/pos-drafts/sync/', { params }).then(r => r.data),
    lockDraft: (id: number, payload?: Record<string, unknown>) =>
        api.post<unknown>(`/sales/pos-drafts/${id}/lock/`, payload).then(r => r.data),
    unlockDraft: (id: number, payload?: Record<string, unknown>) =>
        api.post<unknown>(`/sales/pos-drafts/${id}/unlock/`, payload).then(r => r.data),
    /**
     * Libera el bloqueo al cerrar la pestaña. `navigator.sendBeacon` no puede enviar
     * `Authorization` (la API usa Bearer), así que siempre recibía 401; `fetch` con
     * `keepalive` sobrevive a la descarga de la página y conserva el header.
     */
    unlockDraftOnUnload: (id: number, payload: Record<string, unknown>): void => {
        let token: string | null = null
        try {
            token = localStorage.getItem('access_token')
        } catch {}
        if (!token) return
        const rawBase = process.env.NEXT_PUBLIC_API_URL || ''
        const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`
        fetch(`${base}sales/pos-drafts/${id}/unlock/`, {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify(payload),
        }).catch(() => undefined)
    },
    withdrawDraft: (id: number, payload?: Record<string, unknown>) =>
        api.post<unknown>(`/sales/pos-drafts/${id}/withdraw/`, payload).then(r => r.data),

    // ── Pricing ──
    getEffectiveSalePrice: (params?: Record<string, unknown>) =>
        api.get<unknown>('/sales/pricing/effective-sale-price/', { params }).then(r => r.data),

    // ── Inventory ──
    getProduct: (id: number) =>
        api.get<PosProductDetail>(`/inventory/products/${id}/`).then(r => r.data),
    toggleFavorite: (productId: number) =>
        api.post<unknown>(`/inventory/products/${productId}/toggle_favorite/`).then(r => r.data),

    // ── UoMs ──
    getUoms: (params?: Record<string, unknown>) =>
        api.get<unknown[] | { results?: unknown[] }>('/inventory/uoms/', { params }).then(r => r.data),

    // ── POS Sessions ──
    getSessions: (params?: Record<string, unknown>) => fetchPOSSessions(params),
    getCurrentSession: () =>
        api.get<POSSession | { session: null }>('/treasury/pos-sessions/current/').then(r => r.data),
    getSession: (id: number) =>
        api.get<POSSession>(`/treasury/pos-sessions/${id}/`).then(r => r.data),
    getSessionSummary: (id: number) =>
        api.get<POSReportData>(`/treasury/pos-sessions/${id}/summary/`).then(r => r.data),
    openSession: (payload: Record<string, unknown>) =>
        api.post<POSSession>('/treasury/pos-sessions/open_session/', payload).then(r => r.data),
    closeSession: (id: number, payload: Record<string, unknown>) =>
        api.post<unknown>(`/treasury/pos-sessions/${id}/close_session/`, payload).then(r => r.data),
    registerManualMovement: (id: number, payload: Record<string, unknown>) =>
        api.post<unknown>(`/treasury/pos-sessions/${id}/register_manual_movement/`, payload).then(r => r.data),

    /** El dispositivo se une a una sesión abierta y hereda el modo de caja de quien la abrió. */
    joinSession: (sessionId: number) =>
        api.post<POSSession>(`/treasury/pos-sessions/${sessionId}/join_session/`).then(r => r.data),

    // ── Operador de caja multiusuario ──
    listOperators: (sessionId: number, purpose: OperatorPurpose) =>
        api.get<PosOperator[]>(`/treasury/pos-sessions/${sessionId}/operators/`, { params: { purpose } }).then(r => r.data),
    identifyOperator: (sessionId: number, payload: IdentifyOperatorPayload) =>
        api.post<OperatorPassResponse>(`/treasury/pos-sessions/${sessionId}/identify_operator/`, payload).then(r => r.data),
    releaseOperator: (sessionId: number) =>
        api.post<unknown>(`/treasury/pos-sessions/${sessionId}/release_operator/`).then(() => undefined),

    // ── Terminals ──
    getTerminals: () =>
        api.get<unknown>('/treasury/pos-terminals/').then(r => r.data),

    // ── Justificación de diferencias de efectivo ──
    /** ADR-0128: motivos disponibles y cuentas de traspaso para justificar diferencias de efectivo. */
    getJustifyOptions: () =>
        api.get<POSJustifyOptions>('/treasury/pos-sessions/justify_options/').then(r => r.data),

    // ── Contacts ──
    getDefaultCustomer: () =>
        api.get<DefaultCustomer[] | { results?: DefaultCustomer[] }>('/contacts/?is_default_customer=true').then(r => {
            const data = r.data
            const results = Array.isArray(data) ? data : (data.results ?? [])
            return results.find((c) => c.is_default_customer) ?? null
        }),
    getContact: (id: number) =>
        api.get<unknown>(`/contacts/${id}/`).then(r => r.data),

    // ── BOM ──
    getActiveBOM: (productId: number) =>
        api.get<{ results: Record<string, unknown>[] }>(`/production/boms/?product_id=${productId}&active=true`).then(r =>
            r.data.results.find((b: Record<string, unknown>) => b.active) ?? null
        ),

    // ── Inventory ──
    getProductName: (productId: number) =>
        api.get<PosProductDetail>(`/inventory/products/${productId}/`).then(r => r.data.name),
}
