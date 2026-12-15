import api from '@/lib/api'
import { toServerGroups, type ServerGroup } from '@/lib/server-groups'
import { toPage, type Page } from '@/lib/pagination'
import { fetchBoundedList } from '@/lib/bounded-list'
import type {
    Terminal,
    POSSessionOverview,
    POSSessionActivityEvent,
    TerminalCreatePayload,
    TerminalUpdatePayload,
    TreasuryAccount,
    TreasuryAccountCreatePayload,
    TreasuryAccountUpdatePayload,
    TreasuryAccountProvisionPayload,
    PaymentMethod,
    PaymentTerminalDevice,
    PaymentTerminalProvider,
    PaymentTerminalProviderCreatePayload,
    PaymentTerminalProviderUpdatePayload,
    PaymentTerminalDeviceCreatePayload,
    PaymentTerminalDeviceUpdatePayload,
    Bank,
    BankCreatePayload,
    BankOnboardingPayload,
    BankUpdatePayload,
    PaymentMethodCreatePayload,
    PaymentMethodUpdatePayload,
    TransferPayload,
    MovementCreatePayload,
    TerminalBatchCreatePayload,
    TerminalBatch,
    PaymentUpdatePayload,
    ContactBrief,
    PartnerCapitalInfo,
    TreasuryMovement,
    POSSession,
    UpcomingInstallment,
    PendingChargeRow,
    UnbilledForecast,
    TerminalSale,
    TerminalSaleDetail,
    TerminalSaleFilters,
    TerminalSalesSummary,
    TerminalSalesSummaryFilters,
    TerminalSettlement,
    TerminalSettlementDetail,
    TerminalSettlementFilters,
    TerminalSettlementManualPayload,
    TerminalSettlementInvoicePeriod,
    TerminalSettlementInvoicePreview,
    TerminalSettlementInvoiceResult,
    TerminalSettlementAdjustment,
    TerminalSettlementAdjustmentFilters,
    ResolveReversedSalePayload,
    UnsettledTerminalSalesFilters,
    TerminalSyncRun,
    TerminalSyncRunSale, TerminalSyncRunSaleFilters, TerminalSyncRunFilters,
    TerminalSyncSettings,
    TerminalSyncSettingsPatch,
    ManualSyncPayload,
} from '../types'
import type { BillChargesResponse } from '@/features/treasury/card-statements/types'
import type { TcHubAnalyticsResponse } from '@/features/treasury/card-statements/analyticsTypes'
import type {
    TreasuryMovementAnalyticsParams,
    TreasuryMovementAnalyticsResponse,
} from '@/features/treasury/analyticsTypes'

export interface LoanAccountingFlags {
    hasCommissionAccount: boolean
    hasStampTaxAccount: boolean
}

export const treasuryApi = {
    /** Si la configuración contable tiene cuentas de comisión e impuesto de timbres para préstamos. */
    getLoanAccountingFlags: async (): Promise<LoanAccountingFlags> => {
        const { data } = await api.get<{
            loan_commission_expense_account?: number | string | null
            loan_stamp_tax_expense_account?: number | string | null
        }>('/accounting/settings/current/')
        return {
            hasCommissionAccount: !!data.loan_commission_expense_account,
            hasStampTaxAccount: !!data.loan_stamp_tax_expense_account,
        }
    },

    // ========== Terminals ==========

    /** Management list: every terminal, archived ones included (the POS uses its own endpoint call). */
    getTerminals: async (): Promise<Terminal[]> => {
        const response = await api.get<Terminal[]>('/treasury/pos-terminals/', { params: { is_active: 'all' } })
        // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
        return response.data
    },

    createTerminal: async (payload: TerminalCreatePayload): Promise<Terminal> => {
        const { data } = await api.post<Terminal>('/treasury/pos-terminals/', payload)
        return data
    },

    updateTerminal: async (id: number, payload: TerminalUpdatePayload): Promise<Terminal> => {
        const { data } = await api.patch<Terminal>(`/treasury/pos-terminals/${id}/`, payload)
        return data
    },

    deleteTerminal: async (id: number): Promise<void> => {
        await api.delete(`/treasury/pos-terminals/${id}/`)
    },

    // ========== Terminal Providers ==========

    getTerminalProviders: async (): Promise<PaymentTerminalProvider[]> => {
        const response = await api.get<PaymentTerminalProvider[]>('/treasury/terminal-providers/')
        // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
        return response.data
    },

    createTerminalProvider: async (payload: PaymentTerminalProviderCreatePayload): Promise<PaymentTerminalProvider> => {
        const { data } = await api.post<PaymentTerminalProvider>('/treasury/terminal-providers/', payload)
        return data
    },

    updateTerminalProvider: async (id: number, payload: PaymentTerminalProviderUpdatePayload): Promise<PaymentTerminalProvider> => {
        const { data } = await api.patch<PaymentTerminalProvider>(`/treasury/terminal-providers/${id}/`, payload)
        return data
    },

    removeTerminalProviderApiKey: async (id: number): Promise<PaymentTerminalProvider> => {
        const { data } = await api.delete<PaymentTerminalProvider>(`/treasury/terminal-providers/${id}/api-key/`)
        return data
    },

    deleteTerminalProvider: async (id: number): Promise<void> => {
        await api.delete(`/treasury/terminal-providers/${id}/`)
    },

    // ========== Terminal Devices ==========

    getTerminalDevices: async (params?: Record<string, string>): Promise<PaymentTerminalDevice[]> => {
        const response = await api.get<PaymentTerminalDevice[]>('/treasury/terminal-devices/', { params })
        // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
        return response.data
    },

    getTerminalDevice: async (id: number): Promise<PaymentTerminalDevice> => {
        const { data } = await api.get<PaymentTerminalDevice>(`/treasury/terminal-devices/${id}/`)
        return data
    },

    createTerminalDevice: async (payload: PaymentTerminalDeviceCreatePayload): Promise<PaymentTerminalDevice> => {
        const { data } = await api.post<PaymentTerminalDevice>('/treasury/terminal-devices/', payload)
        return data
    },

    updateTerminalDevice: async (id: number, payload: PaymentTerminalDeviceUpdatePayload): Promise<PaymentTerminalDevice> => {
        const { data } = await api.patch<PaymentTerminalDevice>(`/treasury/terminal-devices/${id}/`, payload)
        return data
    },

    deleteTerminalDevice: async (id: number): Promise<void> => {
        await api.delete(`/treasury/terminal-devices/${id}/`)
    },

    // ========== Terminal Batches ==========

    getTerminalBatches: async (params?: Record<string, string>): Promise<TerminalBatch[]> => {
        const response = await api.get<{ results: TerminalBatch[] }>('/treasury/terminal-batches/', { params })
        return response.data.results
    },

    // ========== Terminal sales sync (TUU) ==========

    getTerminalSales: async (params: TerminalSaleFilters = {}, signal?: AbortSignal): Promise<Page<TerminalSale>> => {
        const response = await api.get('/treasury/terminal-sales/', { params, signal })
        return toPage<TerminalSale>(response.data, Number(params.page ?? 1), Number(params.page_size ?? 50))
    },

    getTerminalSale: async (id: number): Promise<TerminalSaleDetail> => {
        const { data } = await api.get<TerminalSaleDetail>(`/treasury/terminal-sales/${id}/`)
        return data
    },

    // ========== Terminal settlements (abonos, ADR-0224) ==========

    getTerminalSettlements: async (params: TerminalSettlementFilters = {}, signal?: AbortSignal): Promise<Page<TerminalSettlement>> => {
        const response = await api.get('/treasury/terminal-settlements/', { params, signal })
        return toPage<TerminalSettlement>(response.data, Number(params.page ?? 1), Number(params.page_size ?? 50))
    },

    getTerminalSettlement: async (id: number): Promise<TerminalSettlementDetail> => {
        const { data } = await api.get<TerminalSettlementDetail>(`/treasury/terminal-settlements/${id}/`)
        return data
    },

    confirmTerminalSettlement: async (id: number, paymentMethod: number | null): Promise<TerminalSettlementDetail> => {
        const { data } = await api.post<TerminalSettlementDetail>(`/treasury/terminal-settlements/${id}/confirm/`, { payment_method: paymentMethod })
        return data
    },

    cancelTerminalSettlement: async (id: number, reason: string): Promise<TerminalSettlementDetail> => {
        const { data } = await api.post<TerminalSettlementDetail>(`/treasury/terminal-settlements/${id}/cancel/`, { reason })
        return data
    },

    reopenTerminalSettlement: async (id: number, reason: string): Promise<TerminalSettlementDetail> => {
        const { data } = await api.post<TerminalSettlementDetail>(`/treasury/terminal-settlements/${id}/reopen/`, { reason })
        return data
    },

    getTerminalSettlementAdjustments: async (params: TerminalSettlementAdjustmentFilters = {}, signal?: AbortSignal): Promise<Page<TerminalSettlementAdjustment>> => {
        const response = await api.get('/treasury/terminal-settlement-adjustments/', { params, signal })
        return toPage<TerminalSettlementAdjustment>(response.data, Number(params.page ?? 1), Number(params.page_size ?? 50))
    },

    getTerminalSettlementAdjustment: async (id: number): Promise<TerminalSettlementAdjustment> => {
        const { data } = await api.get<TerminalSettlementAdjustment>(`/treasury/terminal-settlement-adjustments/${id}/`)
        return data
    },

    resolveTerminalSettlementAdjustment: async (id: number, payload: ResolveReversedSalePayload): Promise<TerminalSettlementAdjustment> => {
        const { data } = await api.post<TerminalSettlementAdjustment>(`/treasury/terminal-settlement-adjustments/${id}/resolve/`, payload)
        return data
    },

    dismissTerminalSettlementAdjustment: async (id: number, notes: string): Promise<TerminalSettlementAdjustment> => {
        const { data } = await api.post<TerminalSettlementAdjustment>(`/treasury/terminal-settlement-adjustments/${id}/dismiss/`, { notes })
        return data
    },

    getTerminalSettlementInvoicePreview: async (params: TerminalSettlementInvoicePeriod, signal?: AbortSignal): Promise<TerminalSettlementInvoicePreview> => {
        const { data } = await api.get<TerminalSettlementInvoicePreview>('/treasury/terminal-settlements/invoice-preview/', { params, signal })
        return data
    },

    createTerminalSettlementInvoice: async (formData: FormData): Promise<TerminalSettlementInvoiceResult> => {
        const { data } = await api.post<TerminalSettlementInvoiceResult>('/treasury/terminal-settlements/invoice/', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        })
        return data
    },

    createManualTerminalSettlement: async (payload: TerminalSettlementManualPayload): Promise<TerminalSettlementDetail> => {
        const { data } = await api.post<TerminalSettlementDetail>('/treasury/terminal-settlements/manual/', payload)
        return data
    },

    getUnsettledTerminalSales: async (params: UnsettledTerminalSalesFilters, signal?: AbortSignal): Promise<Page<TerminalSale>> => {
        const response = await api.get('/treasury/terminal-settlements/unsettled-sales/', { params, signal })
        return toPage<TerminalSale>(response.data, Number(params.page ?? 1), Number(params.page_size ?? 200))
    },

    getTerminalSalesSummary: async (params: TerminalSalesSummaryFilters = {}): Promise<TerminalSalesSummary> => {
        const { data } = await api.get<TerminalSalesSummary>('/treasury/terminal-sales/summary/', { params })
        return data
    },

    getTerminalSyncRuns: async (params: TerminalSyncRunFilters = {}): Promise<Page<TerminalSyncRun>> => {
        const response = await api.get('/treasury/terminal-sync-runs/', { params })
        return toPage<TerminalSyncRun>(response.data, Number(params.page ?? 1), Number(params.page_size ?? 50))
    },

    getTerminalSyncRun: async (id: number): Promise<TerminalSyncRun> => {
        const { data } = await api.get<TerminalSyncRun>(`/treasury/terminal-sync-runs/${id}/`)
        return data
    },

    getTerminalSyncRunSales: async (id: number, params: TerminalSyncRunSaleFilters = {}): Promise<Page<TerminalSyncRunSale>> => {
        const response = await api.get(`/treasury/terminal-sync-runs/${id}/sales/`, { params })
        return toPage<TerminalSyncRunSale>(response.data, Number(params.page ?? 1), Number(params.page_size ?? 50))
    },

    startTerminalSync: async (payload: ManualSyncPayload, idempotencyKey: string): Promise<TerminalSyncRun[]> => {
        const { data } = await api.post<TerminalSyncRun[]>('/treasury/terminal-sync-runs/sync/', payload, {
            headers: { 'Idempotency-Key': idempotencyKey },
        })
        return data
    },

    getTerminalSyncSettings: async (): Promise<TerminalSyncSettings> => {
        const { data } = await api.get<TerminalSyncSettings>('/treasury/terminal-sync-settings/current/')
        return data
    },

    updateTerminalSyncSettings: async (patch: TerminalSyncSettingsPatch): Promise<TerminalSyncSettings> => {
        const { data } = await api.patch<TerminalSyncSettings>('/treasury/terminal-sync-settings/current/', patch)
        return data
    },

    createTerminalBatch: async (payload: TerminalBatchCreatePayload): Promise<TerminalBatch> => {
        const { data } = await api.post<TerminalBatch>('/treasury/terminal-batches/', payload)
        return data
    },

    // ========== Treasury Accounts ==========

    getAccounts: async (filters?: { name?: string; account_type?: string; bank_id?: number }): Promise<TreasuryAccount[]> =>
        fetchBoundedList<TreasuryAccount>('/treasury/accounts/', filters),

    getAccount: async (id: number): Promise<TreasuryAccount> => {
        const { data } = await api.get<TreasuryAccount>(`/treasury/accounts/${id}/`)
        return data
    },

    createAccount: async (payload: TreasuryAccountCreatePayload): Promise<TreasuryAccount> => {
        const { data } = await api.post<TreasuryAccount>('/treasury/accounts/', payload)
        return data
    },

    provisionAccount: async (payload: TreasuryAccountProvisionPayload): Promise<TreasuryAccount> => {
        const { data } = await api.post<TreasuryAccount>('/treasury/accounts/provision/', payload)
        return data
    },

    updateAccount: async (id: number, payload: TreasuryAccountUpdatePayload): Promise<TreasuryAccount> => {
        const { data } = await api.patch<TreasuryAccount>(`/treasury/accounts/${id}/`, payload)
        return data
    },

    deleteAccount: async (id: number): Promise<void> => {
        await api.delete(`/treasury/accounts/${id}/`)
    },

    // ========== Payment Methods ==========

    getPaymentMethods: async (): Promise<PaymentMethod[]> => {
        const { data } = await api.get<PaymentMethod[]>('/treasury/payment-methods/')
        return data
    },

    createPaymentMethod: async (payload: PaymentMethodCreatePayload): Promise<PaymentMethod> => {
        const { data } = await api.post<PaymentMethod>('/treasury/payment-methods/', payload)
        return data
    },

    updatePaymentMethod: async (id: number, payload: PaymentMethodUpdatePayload): Promise<PaymentMethod> => {
        const { data } = await api.patch<PaymentMethod>(`/treasury/payment-methods/${id}/`, payload)
        return data
    },

    deletePaymentMethod: async (id: number): Promise<void> => {
        await api.delete(`/treasury/payment-methods/${id}/`)
    },

    // ========== Banks ==========

    getBanks: async (): Promise<Bank[]> => {
        const { data } = await api.get<Bank[]>('/treasury/banks/')
        return data
    },

    onboardBank: async (payload: BankOnboardingPayload): Promise<Bank> => {
        const { data } = await api.post<Bank>('/treasury/banks/onboard/', payload)
        return data
    },

    createBank: async (payload: BankCreatePayload): Promise<Bank> => {
        const { data } = await api.post<Bank>('/treasury/banks/', payload)
        return data
    },

    updateBank: async (id: number, payload: BankUpdatePayload): Promise<Bank> => {
        const { data } = await api.patch<Bank>(`/treasury/banks/${id}/`, payload)
        return data
    },

    deleteBank: async (id: number): Promise<void> => {
        await api.delete(`/treasury/banks/${id}/`)
    },

    archiveBank: async (id: number): Promise<Bank> => {
        const { data } = await api.post<Bank>(`/treasury/banks/${id}/archive/`)
        return data
    },

    restoreBank: async (id: number): Promise<Bank> => {
        const { data } = await api.post<Bank>(`/treasury/banks/${id}/restore/`)
        return data
    },

    getBankOverview: async (id: number): Promise<Record<string, unknown>> => {
        const { data } = await api.get<Record<string, unknown>>(`/treasury/banks/${id}/overview/`)
        return data
    },

    // ========== Movements ==========

    /** Movements grouped on the server (ADR-0158 §7), with the list's params (`movementListParams`). */
    getMovementGroups: async (params: Record<string, string | number | boolean>, groupBy: string): Promise<ServerGroup[]> => {
        const response = await api.get<unknown>('/treasury/movements/groups/', { params: { ...params, group_by: groupBy } })
        return toServerGroups(response.data)
    },

    getMovements: async (
        params: Record<string, string | number | boolean>,
        signal?: AbortSignal,
    ): Promise<Page<TreasuryMovement>> => {
        const response = await api.get('/treasury/movements/', { params, signal })
        const pageIndex = Number(params.page ?? 1)
        const pageSize = Number(params.page_size ?? 50)
        return toPage<TreasuryMovement>(response.data, pageIndex, pageSize)
    },

    createMovement: async (payload: MovementCreatePayload, idempotencyKey: string): Promise<TreasuryMovement> => {
        const { data } = await api.post<TreasuryMovement>('/treasury/movements/', payload, {
            headers: { 'Idempotency-Key': idempotencyKey },
        })
        return data
    },

    // ========== Transfers ==========

    registerTransfer: async (payload: TransferPayload, idempotencyKey?: string): Promise<TreasuryMovement> => {
        const { data } = await api.post<TreasuryMovement>('/treasury/dashboard/register_transfer/', payload, {
            headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        })
        return data
    },

    // ========== Payments ==========

    createPayment: async (payload: FormData): Promise<Record<string, unknown>> => {
        const { data } = await api.post<Record<string, unknown>>('/treasury/payments/', payload, {
            headers: { 'Content-Type': 'multipart/form-data' },
        })
        return data
    },

    createCardPurchase: async (payload: {
        amount: string | number
        from_account: number
        installments?: number
        monthly_rate?: number
        date?: string
        partner?: number
        invoice?: number
        sale_order?: number
        purchase_order?: number
        client_reference?: string
        notes?: string
    }): Promise<Record<string, unknown>> => {
        const { data } = await api.post<Record<string, unknown>>('/treasury/movements/card-purchase/', payload)
        return data
    },

    /** Alta de pago/movimiento desde el formulario (con clave de idempotencia). */
    registerPayment: async (payload: Record<string, unknown>, idempotencyKey?: string): Promise<unknown> => {
        const { data } = await api.post<unknown>('/treasury/payments/register_movement/', payload, {
            headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        })
        return data
    },

    /** Edición de un pago con el payload crudo del formulario. */
    updatePaymentFromForm: async (id: number, payload: Record<string, unknown>): Promise<unknown> => {
        const { data } = await api.patch<unknown>(`/treasury/payments/${id}/`, payload)
        return data
    },

    /** Facturas para vincular a un pago. */
    getBillingInvoices: async (): Promise<Record<string, unknown>[]> => {
        const { data } = await api.get<{ results: Record<string, unknown>[] }>('/billing/invoices/')
        return data.results
    },

    updatePayment: async (id: number, payload: PaymentUpdatePayload): Promise<Record<string, unknown>> => {
        const { data } = await api.patch<Record<string, unknown>>(`/treasury/payments/${id}/`, payload)
        return data
    },

    // ========== POS Sessions ==========

    getPOSSession: async (id: number): Promise<POSSession> => {
        const response = await api.get<POSSession>(`/treasury/pos-sessions/${id}/`)
        return response.data
    },

    getPOSSessionOverview: async (id: number): Promise<POSSessionOverview> => {
        const response = await api.get<POSSessionOverview>(`/treasury/pos-sessions/${id}/overview/`)
        return response.data
    },

    getPOSSessionActivity: async (id: number): Promise<POSSessionActivityEvent[]> => {
        const response = await api.get<POSSessionActivityEvent[]>(`/treasury/pos-sessions/${id}/activity/`)
        return response.data
    },

    // ========== Monthly Invoices ==========

    generateInvoice: async (formData: FormData): Promise<Record<string, unknown>> => {
        const { data } = await api.post<Record<string, unknown>>('/treasury/terminal-batches/generate_invoice/', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        })
        return data
    },

    // ========== Contacts (cross-feature) ==========

    getContact: async (id: number): Promise<ContactBrief & Partial<PartnerCapitalInfo>> => {
        const response = await api.get<ContactBrief & Partial<PartnerCapitalInfo>>(`/contacts/${id}/`)
        return response.data
    },

    getSuppliers: async (params?: Record<string, string | boolean>): Promise<ContactBrief[]> => {
        const response = await api.get<{ results: ContactBrief[] }>('/contacts/', { params })
        return response.data.results
    },

    // ========== Bank Statements ==========

    getStatements: async (filters?: Record<string, unknown>): Promise<Record<string, unknown>[]> => {
        const response = await api.get<{ results: Record<string, unknown>[] }>('/treasury/statements/', { params: filters })
        return response.data.results
    },

    getStatement: async (id: number): Promise<Record<string, unknown>> => {
        const response = await api.get<Record<string, unknown>>(`/treasury/statements/${id}/`)
        return response.data
    },

    unmatchStatementLine: async (lineId: number): Promise<void> => {
        await api.post(`/treasury/statement-lines/${lineId}/unmatch/`)
    },

    confirmStatement: async (id: number): Promise<void> => {
        await api.post(`/treasury/statements/${id}/confirm/`)
    },

    // ========== Unbilled Charges (Credit Card) ==========

    getUnbilledCharges: async (
        cardAccountId?: number,
        cutOffDate?: string,
        bankId?: number,
    ): Promise<{
        charges: PendingChargeRow[]
        upcoming_installments: UpcomingInstallment[]
        summary: {
            total: number
            count: number
            charges: number
            installments: number
        }
        forecast: UnbilledForecast
    }> => {
        const params: Record<string, string | number> = {}
        if (cardAccountId) params.card_account = cardAccountId
        if (bankId) params.bank = bankId
        if (cutOffDate) {
            params.cut_off_date = cutOffDate
        }
        const response = await api.get<{
        charges: PendingChargeRow[]
        upcoming_installments: UpcomingInstallment[]
        summary: {
            total: number
            count: number
            charges: number
            installments: number
        }
        forecast: UnbilledForecast
    }>('/treasury/card-statements/unbilled-charges/', { params })
        // eslint-disable-next-line pagination/no-raw-response-data -- custom @action, not paginated
        return response.data
    },

    addUnbilledCharge: async (payload: {
        card_account: number
        amount: number | string
        charge_type?: string
        description?: string
        date?: string
    }): Promise<PendingChargeRow> => {
        const { data } = await api.post<PendingChargeRow>('/treasury/card-statements/add-charge/', payload)
        return data
    },

    updateUnbilledCharge: async (payload: {
        id: number
        amount?: number | string
        charge_type?: string
        description?: string
        date?: string
    }): Promise<PendingChargeRow> => {
        const { data } = await api.post<PendingChargeRow>('/treasury/card-statements/update-charge/', payload)
        return data
    },

    deleteUnbilledCharge: async (id: number): Promise<void> => {
        await api.post('/treasury/card-statements/delete-charge/', { id })
    },

    billUnbilledCharges: async (payload: {
        card_account: number
        period_year: number
        period_month: number
        cut_off_date: string
        due_date: string
        minimum_payment?: number | string
        notes?: string
    }): Promise<BillChargesResponse> => {
        const { data } = await api.post<BillChargesResponse>('/treasury/card-statements/bill-charges/', payload)
        return data
    },

    // ========== Card Analytics (decision-oriented hub) ==========

    getCardAnalytics: async (
        params?: { card_account?: number; months?: number; granularity?: string },
    ): Promise<TcHubAnalyticsResponse> => {
        const { data } = await api.get<TcHubAnalyticsResponse>('/treasury/card-statements/analytics/', { params })
        return data
    },

    // ========== Movement Analytics (server-aggregated hub) ==========

    getMovementAnalytics: async (
        params?: TreasuryMovementAnalyticsParams,
    ): Promise<TreasuryMovementAnalyticsResponse> => {
        const cleanParams: Record<string, string> = {}
        if (params?.months !== undefined && params?.months !== null) cleanParams.months = String(params.months)
        if (params?.granularity) cleanParams.granularity = params.granularity
        if (params?.treasury_account !== undefined && params?.treasury_account !== null && params?.treasury_account !== '') {
            cleanParams.treasury_account = String(params.treasury_account)
        }
        if (params?.bank !== undefined && params?.bank !== null && params?.bank !== '') {
            cleanParams.bank = String(params.bank)
        }
        if (params?.movement_type) cleanParams.movement_type = params.movement_type
        if (params?.payment_method) cleanParams.payment_method = params.payment_method
        if (params?.amount_min !== undefined && params?.amount_min !== null && params?.amount_min !== '') {
            cleanParams.amount_min = String(params.amount_min)
        }
        if (params?.amount_max !== undefined && params?.amount_max !== null && params?.amount_max !== '') {
            cleanParams.amount_max = String(params.amount_max)
        }
        if (params?.date_from) cleanParams.date_from = params.date_from
        if (params?.date_to) cleanParams.date_to = params.date_to
        const { data } = await api.get<TreasuryMovementAnalyticsResponse>(
            '/treasury/movements/analytics/',
            { params: cleanParams },
        )
        return data
    },
}
