import api from '@/lib/api'
import type { CancelImpact } from '../types'

export const ordersApi = {
    // ── Billing ──
    annulInvoice: (id: number, force: boolean, reason: string = '') =>
        api.post<unknown>(`/billing/invoices/${id}/annul/`, { force, reason }).then(r => r.data),
    createInvoiceFromOrder: (data: Record<string, unknown>) =>
        api.post<unknown>('/billing/invoices/create_from_order/', data).then(r => r.data),
    cancelInvoice: (id: number, reason: string = '') =>
        api.post<unknown>(`/billing/invoices/${id}/cancel/`, { reason }).then(r => r.data),
    processLogistics: (id: number, data: Record<string, unknown>) =>
        api.post<unknown>(`/billing/invoices/${id}/process_logistics/`, data).then(r => r.data),
    getInvoice: (id: number) =>
        api.get<Record<string, unknown>>(`/billing/invoices/${id}/`).then(r => r.data),

    // ── Sales ──
    getSaleOrder: (id: string | number) =>
        api.get<unknown>(`/sales/orders/${id}/`).then(r => r.data),
    searchSaleOrders: (params: { search?: string; page_size?: string }) =>
        api.get<unknown>('/sales/orders/', { params }).then(r => r.data),
    annulSaleOrder: (id: number, reason: string = '', force: boolean = false) =>
        api.post<unknown>(`/sales/orders/${id}/annul/`, { force, reason }).then(r => r.data),
    cancelSaleOrder: (id: number, reason: string = '') =>
        api.post<unknown>(`/sales/orders/${id}/cancel/`, { reason }).then(r => r.data),
    getCancelSaleImpact: (id: number) =>
        api.get<CancelImpact>(`/sales/orders/${id}/cancel_impact/`).then(r => r.data),
    annulSaleDelivery: (id: number, reason: string = '') =>
        api.post<unknown>(`/sales/deliveries/${id}/annul/`, { reason }).then(r => r.data),
    annulSaleReturn: (id: number, reason: string = '') =>
        api.post<unknown>(`/sales/returns/${id}/annul/`, { reason }).then(r => r.data),

    // ── Purchasing ──
    getPurchaseOrder: (id: string | number) =>
        api.get<unknown>(`/purchasing/orders/${id}/`).then(r => r.data),
    confirmPurchaseOrder: (id: number) =>
        api.post<unknown>(`/purchasing/orders/${id}/confirm/`).then(r => r.data),
    annulPurchaseOrder: (id: number, reason: string = '', force: boolean = false) =>
        api.post<unknown>(`/purchasing/orders/${id}/annul/`, { force, reason }).then(r => r.data),
    cancelPurchaseOrder: (id: number, reason: string = '') =>
        api.post<unknown>(`/purchasing/orders/${id}/cancel/`, { reason }).then(r => r.data),
    getCancelPurchaseImpact: (id: number) =>
        api.get<CancelImpact>(`/purchasing/orders/${id}/cancel_impact/`).then(r => r.data),
    annulPurchaseReceipt: (id: number, reason: string = '') =>
        api.post<unknown>(`/purchasing/receipts/${id}/annul/`, { reason }).then(r => r.data),
    annulPurchaseReturn: (id: number, reason: string = '') =>
        api.post<unknown>(`/purchasing/returns/${id}/annul/`, { reason }).then(r => r.data),

    // ── Treasury ──
    registerPaymentMovement: (data: Record<string, unknown>, idempotencyKey?: string) =>
        api.post<unknown>('/treasury/payments/register_movement/', data, {
            headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        }).then(r => r.data),
    cancelPayment: (id: number, reason: string = '') =>
        api.post<unknown>(`/treasury/payments/${id}/cancel/`, { reason }).then(r => r.data),
    annulPayment: (id: number, reason: string = '', treasuryAccountId?: number, amount?: number) =>
        api.post<unknown>(`/treasury/payments/${id}/annul/`, {
            reason,
            ...(treasuryAccountId != null && { treasury_account_id: treasuryAccountId }),
            ...(amount != null && { amount }),
        }).then(r => r.data),
    registerPaymentReturn: (paymentId: number, data: {
        amount: number; reason?: string; treasury_account_id?: number | null
    }) =>
        api.post<unknown>(`/treasury/payments/${paymentId}/register_return/`, data).then(r => r.data),

    // ── Production ──
    annulWorkOrder: (id: number, reason: string = '') =>
        api.post<unknown>(`/production/orders/${id}/annul/`, { reason }).then(r => r.data),

    // ── Auth ──
    getCurrentUser: () =>
        api.get<unknown>('/auth/user/').then(r => r.data),

    // ── Inventory ──
    getWarehouses: () =>
        api.get<Record<string, unknown>[]>('/inventory/warehouses/').then(r => r.data),
}
