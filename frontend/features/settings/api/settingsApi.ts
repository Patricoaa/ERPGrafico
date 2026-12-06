import api from '@/lib/api'
import type { GlobalAuditLog } from '../hooks/useAuditLogs'
import type {
    SalesSettings,
    SalesSettingsUpdatePayload,
    BillingSettings,
    BillingSettingsUpdatePayload,
    InventorySettings,
    InventorySettingsUpdatePayload,
    AccountingSettings,
    CompanySettings,
    CompanySettingsUpdatePayload,
    CompanyBranding,
    DocumentSettings,
    DocumentPreviewPayload,
    PartnerSettings,
    PartnerSettingsUpdatePayload,
    SystemStatus,
} from '../types'
import type { TreasuryAccount, PosTerminal, Warehouse, UoM, Group, ProductMinimal } from './types'

/**
 * Centralized API service for accounting settings operations
 * Handles all HTTP requests related to sales, billing, and inventory settings
 */
export const settingsApi = {
    /** Datos del contacto vinculado a la empresa; el servidor los copia al guardar. */
    getLinkedContact: async (id: number): Promise<{ name?: string; tax_id?: string; email?: string; phone?: string; address?: string }> => {
        const { data } = await api.get<{ name?: string; tax_id?: string; email?: string; phone?: string; address?: string }>(`/contacts/${id}/`)
        return data
    },

    // ========== Current Settings (All) ==========

    /**
     * Fetch current accounting settings (all settings combined)
     */
    getCurrentSettings: async (): Promise<AccountingSettings> => {
        const { data } = await api.get<AccountingSettings>('/accounting/settings/current/')
        return data
    },

    /**
     * Update current accounting settings (partial update)
     */
    updateCurrentSettings: async (payload: Partial<AccountingSettings>): Promise<AccountingSettings> => {
        const { data } = await api.patch<AccountingSettings>('/accounting/settings/current/', payload)
        return data
    },

    // ========== Sales Settings ==========

    /**
     * Fetch sales settings
     */
    getSalesSettings: async (): Promise<SalesSettings> => {
        const { data } = await api.get<SalesSettings>('/sales/settings/current/')
        // Make sure it matches our interface shape for POS fields
        return {
            ...data,
            pos_enable_line_discounts: data.pos_enable_line_discounts ?? true,
            pos_enable_total_discounts: data.pos_enable_total_discounts ?? true,
        }
    },
    /**
     * Update sales settings
     */
    updateSalesSettings: async (payload: SalesSettingsUpdatePayload): Promise<SalesSettings> => {
        const { data } = await api.patch<SalesSettings>('/sales/settings/current/', payload)
        return data
    },

    // ========== Billing Settings ==========

    /**
     * Fetch billing settings
     */
    getBillingSettings: async (): Promise<BillingSettings> => {
        const data = await settingsApi.getCurrentSettings()
        // Extract only billing-related fields
        const billingFields: (keyof BillingSettings)[] = [
            'default_vat_rate',
            'vat_payable_account',
            'vat_carryforward_account',
            'withholding_tax_account',
            'ppm_account',
            'second_category_tax_account',
            'correction_income_account',
            'default_tax_receivable_account',
            'default_tax_payable_account',
            'default_receivable_account',
            'default_payable_account',
            'default_advance_payment_account',
            'default_prepayment_account',
            'loan_retention_account',
            'ila_tax_account',
            'vat_withholding_account',
            'allowed_dte_types_emit',
            'allowed_dte_types_receive',
        ]
        const billingSettings: Partial<BillingSettings> = {}
        billingFields.forEach(field => {
            if (field in data) {
                (billingSettings as Record<string, unknown>)[field] = (data as unknown as Record<string, unknown>)[field]
            }
        })
        return billingSettings as BillingSettings
    },

    /**
     * Update billing settings
     */
    updateBillingSettings: async (payload: BillingSettingsUpdatePayload): Promise<AccountingSettings> => {
        return settingsApi.updateCurrentSettings(payload)
    },

    // ========== Inventory Settings ==========

    /**
     * Fetch inventory settings
     */
    getInventorySettings: async (): Promise<InventorySettings> => {
        const data = await settingsApi.getCurrentSettings()
        // Extract only inventory-related fields
        const inventoryFields: (keyof InventorySettings)[] = [
            'storable_inventory_account',
            'manufacturable_inventory_account',
            'default_consumable_account',
            'stock_input_account',
            'stock_output_account',
            'adjustment_income_account',
            'adjustment_expense_account',
            'revaluation_account',
            'merchandise_cogs_account',
            'manufactured_cogs_account',
            'inventory_valuation_method',
        ]
        const inventorySettings: Partial<InventorySettings> = {}
        inventoryFields.forEach(field => {
            if (field in data) {
                (inventorySettings as Record<string, unknown>)[field] = (data as unknown as Record<string, unknown>)[field]
            }
        })
        return inventorySettings as InventorySettings
    },

    /**
     * Update inventory settings
     */
    updateInventorySettings: async (payload: InventorySettingsUpdatePayload): Promise<AccountingSettings> => {
        return settingsApi.updateCurrentSettings(payload)
    },

    // ========== Company Settings ==========

    /**
     * Fetch company settings (requires authentication)
     */
    getCompanySettings: async (): Promise<CompanySettings> => {
        const { data } = await api.get<CompanySettings>('/core/company/current/')
        return data
    },

    /**
     * Fetch public branding (name, trade_name, logo) — no auth required.
     */
    getCompanyBranding: async (): Promise<CompanyBranding> => {
        const { data } = await api.get<CompanyBranding>('/core/company/branding/')
        return data
    },

    /**
     * Update company settings
     */
    updateCompanySettings: async (payload: CompanySettingsUpdatePayload): Promise<CompanySettings> => {
        const config = payload instanceof FormData 
            ? { headers: { 'Content-Type': 'multipart/form-data' } }
            : undefined
        
        const { data } = await api.patch<CompanySettings>('/core/company/current/', payload, config)
        return data
    },
 
     // ========== Document Settings (ADR-0169) ==========

    getDocumentSettings: async (): Promise<DocumentSettings> => {
        const { data } = await api.get<DocumentSettings>('/core/document-settings/current/')
        return data
    },

    updateDocumentSettings: async (payload: Partial<DocumentSettings>): Promise<DocumentSettings> => {
        const { data } = await api.patch<DocumentSettings>('/core/document-settings/current/', payload)
        return data
    },

    /** PDF de una OV de ejemplo con valores sin guardar. */
    previewDocument: async (payload: DocumentPreviewPayload): Promise<Blob> => {
        const { data } = await api.post<Blob>('/core/document-settings/preview/', payload, { responseType: 'blob' })
        return new Blob([data], { type: 'application/pdf' })
    },

    // ========== Partner Settings ==========
 
     /**
      * Fetch partner settings
      */
     getPartnerSettings: async (): Promise<PartnerSettings> => {
         const data = await settingsApi.getCurrentSettings()
         return {
             partner_capital_social_account: data.partner_capital_social_account,
             partner_capital_social_account_name: data.partner_capital_social_account_name,
             
             partner_capital_contribution_account: data.partner_capital_contribution_account,
             partner_capital_contribution_account_name: data.partner_capital_contribution_account_name,
             
             partner_withdrawal_account: data.partner_withdrawal_account,
             partner_withdrawal_account_name: data.partner_withdrawal_account_name,
             
             partner_provisional_withdrawal_account: data.partner_provisional_withdrawal_account,
             partner_provisional_withdrawal_account_name: data.partner_provisional_withdrawal_account_name,
             
             partner_retained_earnings_account: data.partner_retained_earnings_account,
             partner_retained_earnings_account_name: data.partner_retained_earnings_account_name,
             
             partner_current_year_earnings_account: data.partner_current_year_earnings_account,
             partner_current_year_earnings_account_name: data.partner_current_year_earnings_account_name,
             
             partner_dividends_payable_account: data.partner_dividends_payable_account,
             partner_dividends_payable_account_name: data.partner_dividends_payable_account_name,
             
             partner_capital_receivable_account: data.partner_capital_receivable_account,
             partner_capital_receivable_account_name: data.partner_capital_receivable_account_name,
         }
     },

 
     /**
      * Update partner settings
      */
     updatePartnerSettings: async (payload: PartnerSettingsUpdatePayload): Promise<AccountingSettings> => {
         return settingsApi.updateCurrentSettings(payload)
     },
 
     /**
      * Fetch system status (version, hash, etc.)
      */
     getSystemStatus: async (): Promise<SystemStatus> => {
         const { data } = await api.get<SystemStatus>('/core/status/')
         return data
     },

     // ========== Groups ==========

     getGroups: async (): Promise<Group[]> => {
         const { data } = await api.get<Group[]>('/core/groups/')
         return data
     },

     deleteGroup: async (id: number): Promise<void> => {
         await api.delete(`/core/groups/${id}/`)
     },

     // ========== Treasury Accounts ==========

     getTreasuryAccounts: async (): Promise<TreasuryAccount[]> => {
         const { data } = await api.get<TreasuryAccount[]>('/treasury/accounts/')
         return data
     },

     // ========== POS Terminals ==========

     getPosTerminals: async (): Promise<PosTerminal[]> => {
         const { data } = await api.get<PosTerminal[]>('/treasury/pos-terminals/')
         return data
     },

     createPosTerminal: async (payload: Record<string, unknown>): Promise<PosTerminal> => {
         const { data } = await api.post<PosTerminal>('/treasury/pos-terminals/', payload)
         return data
     },

     updatePosTerminal: async (id: number, payload: Record<string, unknown>): Promise<PosTerminal> => {
         const { data } = await api.patch<PosTerminal>(`/treasury/pos-terminals/${id}/`, payload)
         return data
     },

     // ========== Warehouses ==========

     getWarehouses: async (): Promise<Warehouse[]> => {
         const { data } = await api.get<Warehouse[]>('/inventory/warehouses/')
         return data
     },

     // ========== Products ==========

     getProduct: async (id: number | string): Promise<ProductMinimal> => {
         const { data } = await api.get<ProductMinimal>(`/inventory/products/${id}/`)
         return data
     },

     // ========== UoMs ==========

     getUoms: async (params?: Record<string, string>): Promise<UoM[]> => {
         const { data } = await api.get<UoM[]>('/inventory/uoms/', { params })
         return data
     },

     // ========== Inventory Moves ==========

     createInventoryAdjustment: async (payload: Record<string, unknown>): Promise<unknown> => {
         // Map old payload to InventoryDocument format
         const docPayload = {
             document_type: payload.adjustment_reason === 'PARTNER_CONTRIBUTION' ? 'PARTNER_CONTRIBUTION' :
                            payload.adjustment_reason === 'PARTNER_WITHDRAWAL' ? 'PARTNER_WITHDRAWAL' : 'ADJUSTMENT',
             date: new Date().toISOString().split('T')[0],
             reference: payload.adjustment_reason || "Ajuste Manual",
             notes: payload.description,
             partner: payload.partner_contact_id,
             details: [{
                 product: payload.product_id,
                 warehouse: payload.warehouse_id,
                 quantity: payload.quantity,
                 unit_cost: payload.unit_cost
             }]
         }

         const docRes = await api.post<{id: number}>('/inventory/documents/', docPayload)
         const { data } = await api.post(`/inventory/documents/${docRes.data.id}/confirm/`)
         return data
     },

     // ========== IFRS Chart of Accounts ==========

     populateIfrsChart: async (): Promise<{ message: string }> => {
         const { data } = await api.post<{ message: string }>('/accounting/accounts/populate_ifrs/')
         return data
     },

     // ========== Audit Logs ==========

     getAuditLogs: async (limit = 100): Promise<GlobalAuditLog[]> => {
         const { data } = await api.get<GlobalAuditLog[]>('/core/audit/global/', { params: { limit } })
         return data
     },

     // ========== Background Jobs ==========

     getBackgroundJobs: async (): Promise<Record<string, unknown>[]> => {
         const { data } = await api.get('/core/jobs/')
         return Array.isArray(data) ? data : (data?.results ?? [])
     },
 }
