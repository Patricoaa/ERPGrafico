// POS Type Definitions
// Centralized TypeScript types for the POS system

/**
 * Full POS product shape.
 * Structurally satisfies BaseProduct from @/features/inventory/types —
 * pass Product wherever BaseProduct is expected (duck-typing compatible).
 * Do NOT import BaseProduct here to avoid circular dependency risk.
 */
export interface Product {
    id: number
    code: string
    internal_code?: string
    name: string
    /** ADR-0163: bruto de lista de la BASE (null si abierto). */
    list_price_gross?: string | number | null
    price_mode?: 'FIXED' | 'OPEN' | 'SURCHARGE' | 'INHERIT' | null
    effective_price?: string | number
    current_stock?: number
    qty_reserved?: number
    qty_available?: number
    manufacturable_quantity?: number | null
    product_type?: 'STORABLE' | 'CONSUMABLE' | 'SERVICE' | 'MANUFACTURABLE' | 'SUBSCRIPTION' | string
    track_inventory?: boolean
    variants_count?: number
    has_variants?: boolean
    image?: string | null
    requires_advanced_manufacturing?: boolean
    mfg_auto_finalize?: boolean
    mfg_enable_prepress?: boolean
    mfg_enable_press?: boolean
    mfg_enable_postpress?: boolean
    is_favorite?: boolean
    has_bom?: boolean
    category?: {
        id: number
        name: string
        icon?: string | null
    } | number
    uom?: number
    sale_uom?: number
    uom_name?: string
    allowed_sale_uoms?: number[]
    available_uoms?: Array<{ id: number; name: string; category: number; ratio: string | number; uom_type?: string; category_name?: string }>
    // Variant fields
    variant_display_name?: string
    attribute_values_data?: {
        id: number
        attribute_name: string
        value: string
    }[]
    has_active_bom?: boolean
    boms?: BOM[]
}

export type Variant = Product;

export interface Category {
    id: number
    name: string
    icon?: string | null
}

export interface Customer {
    id: number
    name: string
    full_name?: string
    tax_id?: string
    email?: string
    phone?: string
    address?: string
    is_default_customer?: boolean
}

export interface DTEData {
    type: 'FACTURA' | 'BOLETA' | 'GUIA_DESPACHO' | 'NOTA_CREDITO' | 'NOTA_DEBITO' | string
    number: string
    date: string
    attachment?: string | null
    isPending?: boolean
}

export interface PaymentData {
    method: 'CASH' | 'CARD' | 'TRANSFER' | 'CREDIT' | string
    amount: number
    transaction_number?: string
    details?: Record<string, unknown>
}

export interface DeliveryData {
    type: 'IMMEDIATE' | 'SCHEDULED' | 'PICKUP' | string
    date?: string | null
    notes?: string
}

export interface WizardState {
    step: number
    dteData?: DTEData & { attachment?: File | string | null }
    paymentData?: PaymentData
    deliveryData?: DeliveryData
    approvalTaskId?: number | null
    isWaitingApproval?: boolean
    isApproved?: boolean
    isLoading?: boolean
    isQuickSale?: boolean
    selectedCustomerName?: string
    selectedCustomerId?: string | number | null
    isWaitingPayment?: boolean
    phaseId?: string
    [key: string]: unknown
}

export interface CartItem extends Product {
    cartItemId: string
    qty: number
    total_net: number
    total_gross: number
    unit_price_net: number
    unit_price_gross: number
    discount_percentage?: number
    discount_amount?: number
    uom?: number
    manufacturing_data?: unknown
    uom_name?: string
}

export interface BOMLine {
    id: number
    component: number
    quantity: number
    uom: number | null
    component_stock?: number | null
}

export interface BOM {
    id: number
    product: number
    lines: BOMLine[]
    active: boolean
}

export interface UoM {
    id: number
    name: string
    abbreviation?: string
    category: number
    ratio: string
}

export interface POSTerminal {
    id: number
    name: string
    code: string
    location: string
    is_active: boolean
    default_treasury_account: number
    default_treasury_account_name: string
    default_treasury_account_balance: number
    allowed_payment_methods: string[]
}

/** Modo de caja del dispositivo (no de la sesión): SINGLE opera la cuenta logueada; MULTI identifica al operador por transacción. */
export type POSSessionMode = 'SINGLE' | 'MULTI'

export interface POSSession {
    id: number
    /** Modo de caja de ESTE dispositivo en la sesión: el que eligió al abrirla o el heredado al unirse. */
    my_mode: POSSessionMode
    /** Modo de quien abrió: el que hereda quien se une (ADR-0195). */
    opener_mode?: POSSessionMode
    terminal: number
    terminal_name?: string
    terminal_details?: {
        id: number
        name: string
        payment_terminal_device?: number
        payment_terminal_device_name?: string
    } | null
    treasury_account: number | { id: number; name: string } | null
    treasury_account_name: string | null
    user: number
    user_name: string
    status: 'OPEN' | 'CLOSED'
    status_display: string
    opened_at: string
    closed_at?: string | null
    opening_balance: number
    total_cash_sales: number
    total_card_sales: number
    total_transfer_sales: number
    total_credit_sales: number
    total_check_sales: number
    expected_cash: number
    total_other_cash_inflow: number
    total_other_cash_outflow: number
    cash_movements?: Record<string, unknown>[]
    sales_by_category?: Array<{ name: string; value: number }>
}

export interface POSSessionAudit {
    id: number
    session: number
    expected_amount: number | string
    actual_amount: number | string
    difference: number | string
    notes: string
    created_at: string
}

export interface AccountingSettings {
    id: number
    pos_partner_withdrawal_account?: number
    pos_theft_account?: number
    pos_rounding_adjustment_account?: number
}

export interface TreasuryAccount {
    id: number
    name: string
    code: string
    current_balance: number
    account_type: string
    active: boolean
}

export interface StockLimits {
    [key: string]: number // Keyed by `cart_${cartItemId}` or `prod_${productId}`
}

export interface ComponentCache {
    [componentId: number]: {
        stock: number
        uom: number
    }
}

export interface BOMCache {
    [productId: number]: BOM
}

export interface DraftCart {
    id: number
    session_local_id?: number
    name: string
    items: CartItem[]
    customer_id?: number
    created_at: string
    updated_at: string
}
