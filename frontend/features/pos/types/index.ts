// POS Type Definitions

import type { PriceMode } from '@/types/entities'
import type { OperatorPurpose } from '@/lib/pos-operator'

/** Modo de caja del dispositivo (no de la sesión): SINGLE opera la cuenta logueada; MULTI identifica al operador por transacción. */
export type POSSessionMode = 'SINGLE' | 'MULTI'

export interface Product {
    id: number
    code: string
    internal_code?: string
    barcodes?: { code: string; description: string }[]
    name: string
    current_stock?: number
    qty_reserved?: number
    qty_available?: number
    manufacturable_quantity?: number | null
    product_type?: 'STORABLE' | 'SERVICE' | 'MANUFACTURABLE' | string
    track_inventory?: boolean
    variants_count?: number
    has_variants?: boolean
    /** Plantilla de la que es variante. */
    parent_template?: number | null
    /** Disponibilidad sumada de las variantes (templates); 0 = ninguna tiene existencias. */
    variants_qty_available?: number | null
    image?: string | null
    allows_immediate_delivery?: boolean
    mfg_enable_prepress?: boolean
    mfg_enable_press?: boolean
    mfg_enable_postpress?: boolean
    /** ADR-0163: bruto de lista de la BASE (null si abierto). */
    list_price_gross?: string | number | null
    price_mode?: PriceMode | null
    /** Bruto con ajustes para cantidad 1. */
    effective_price?: string | number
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

export interface PaymentDisplayItem {
    method: string
    amount: number
}

export interface PaymentData {
    method: 'CASH' | 'CARD' | 'TRANSFER' | 'CREDIT' | string
    amount: number
    transaction_number?: string
    details?: Record<string, unknown>
    payments?: PaymentDisplayItem[]
    /** Efectivo entregado cuando supera `amount`. */
    tendered?: number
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

/** Línea enviada a `validate-cart/` (orden del carrito: el reparto entre equivalentes depende de él). */
export interface CartValidationItem {
    product_id: number
    quantity: number
    uom_id?: number | null
    /** Pide también el precio de esta línea (ADR-0274). */
    with_price?: boolean
}

/** Precio de la línea `line` (posición en `items`), o por qué no lo tiene; `source` OPEN no trae montos. */
export interface CartLinePrice {
    line: number
    error?: string
    source?: string
    price_net?: number | null
    price_gross?: number | null
}

export interface CartValidationResult {
    valid: boolean
    /** Consumo agregado por id de material, en su unidad base. */
    consumption: Record<string, number>
    shortages: { component_id: number; component_name: string; required_qty: number; available_qty: number }[]
    /** Productos que la venta rechazaría: apagados, archivados o plantillas. */
    unsellable: { product_id: number; reason: string }[]
    prices?: CartLinePrice[]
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
    /** Unidad propia del producto; `uom` es la de venta. Las existencias se expresan en esta. */
    base_uom?: number
    manufacturing_data?: unknown
    uom_name?: string
}

/** Equivalent material of a line: used, in `priority` order, when the primary runs short. */
export interface BOMLineSubstitute {
    component: number
    priority: number
    /** Multiplies the line quantity when this equivalent is used. */
    quantity_factor: number | string
    component_stock?: number | null
    component_uom?: number | null
}

export interface BOMLine {
    id: number
    component: number
    quantity: number
    uom: number | null
    /** Available stock (on hand minus reserved) in the component's base unit. */
    component_stock?: number | null
    /** The component's base unit: `component_stock` is expressed in it, not in `uom`. */
    component_uom?: number | null
    /** Bought per order, never from stock: it does not limit what can be made. */
    is_outsourced?: boolean
    substitutes?: BOMLineSubstitute[]
}

export interface BOM {
    id: number
    product: number
    lines: BOMLine[]
    active: boolean
    /** Units one batch of the recipe makes, in `yield_uom` (the product's unit when absent). */
    yield_quantity?: number | string | null
    yield_uom?: number | null
}

export interface UoM {
    id: number
    name: string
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

export interface POSSession {
    /** Modo de caja de este dispositivo en la sesión. */
    my_mode: POSSessionMode
    /** Modo de quien abrió: el que hereda quien se une (ADR-0195). */
    opener_mode?: POSSessionMode
    id: number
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
    [key: string]: number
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

export interface PosDraftFilters {
    [key: string]: unknown
}

// ── Operador de caja multiusuario (spec 2026-11-10) ──

/** Operador elegible para una caja multiusuario. */
export interface PosOperator {
    id: number
    /** Usuario: de él se genera el blobatar, igual que en el menú de usuario. */
    username: string
    full_name: string
    initials: string
}

export interface IdentifyOperatorPayload {
    operator_id: number
    /** Pestaña del navegador (misma clave que el bloqueo de borradores). */
    tab_key: string
    purpose: OperatorPurpose
    target_type?: string
    target_id?: number
}

/** Respuesta de identify: el token en claro solo se entrega aquí. */
export interface OperatorPassResponse {
    token: string
    pass_id: number
    operator: { id: number; full_name: string }
    purpose: OperatorPurpose
    expires_at: string | null
}

/** ADR-0128: `GET /treasury/pos-sessions/justify_options/`. */
export interface POSJustifyAccount {
    id: number
    name: string
    account_type: 'CASH' | 'CHECKING'
    /** Solo cajas físicas; en bancos el cajero no ve el saldo (`null`). */
    current_balance: number | null
}

/** Socio que puede retirar efectivo desde la caja (ADR-0131). */
export interface POSJustifyPartner {
    id: number
    name: string
}

export interface POSJustifyOptions {
    /**
     * Por motivo, si su cuenta contable está configurada. `UNEXPLAINED_GAIN` / `UNEXPLAINED_LOSS`:
     * cuentas genéricas de sobrante / faltante de caja (diferencia sin explicar, ADR-0130).
     */
    reasons: Partial<Record<string, boolean>>
    /** Cuentas que pueden ser origen o destino de un traspaso. */
    accounts: POSJustifyAccount[]
    /** Socios activos: quién retira cuando el motivo es «Retiro de socio». */
    partners: POSJustifyPartner[]
}

// ── Reporte de caja (movido desde components/POSReport) ──
export interface POSReportData {
    session_id: number
    treasury_account_id?: number
    opening_balance: number
    total_cash_sales: number
    total_card_sales: number
    total_transfer_sales: number
    total_credit_sales: number
    total_check_sales: number
    total_sales: number
    expected_cash: number
    total_manual_inflow?: number
    total_manual_outflow?: number
    manual_movements?: Array<{
        id: number
        amount: string | number
        movement_type: string
        movement_type_display: string
        notes: string
        created_at: string
        justify_reason?: string
        to_account?: number
        from_account?: number
    }>
    /** ADR-0109: true si el efectivo esperado sale del libro de caja (movimientos de la cuenta). */
    cash_ledger_mode?: boolean
    cash_breakdown?: POSCashBreakdown | null
    out_of_session_movements?: POSOutOfSessionMovement[]
    total_card_terminal_sales?: number
    sales_by_category?: Array<{ name: string, value: number }>
    sale_order_count?: number
    dte_breakdown?: Array<{ dte_type: string, count: number }>
    generated_at?: string
    user_name?: string
    terminal_name?: string
    opened_at?: string
    closed_at?: string
}

type Amount = number | string

export interface POSCashBreakdown {
    cash_sales: Amount
    cash_refunds: Amount
    manual_inflow: Amount
    manual_outflow: Amount
    external_inflow: Amount
    external_outflow: Amount
    /** Neto con signo de las anulaciones hechas durante la sesión. */
    annulments: Amount
    net: Amount
}

export interface POSOutOfSessionMovement {
    id: number
    display_id: string
    event: "EXTERNAL" | "ANNULMENT"
    direction: "IN" | "OUT"
    amount: Amount
    at: string
    document: string
    contact_name: string
    notes: string
    reason: string
    created_by_name: string
}

// ── Sincronización de borradores (movido desde hooks/useDraftSync) ──
export interface SyncDraftWizardState {
    step?: number
    isWaitingPayment?: boolean
    isWaitingApproval?: boolean
    isApproved?: boolean
    phaseId?: string
}

export interface SyncDraft {
    id: number
    session_local_id: number
    name: string
    customer_name: string | null
    item_count: number
    total_gross: number
    is_locked: boolean
    locked_by_name: string | null
    locked_by_id: number | null
    lock_session_key: string
    locked_at: string | null
    created_by_full_name: string | null
    last_modified_by_full_name: string | null
    wizard_state: SyncDraftWizardState | null
    updated_at: string
    created_at: string
}

export interface SyncResponse {
    drafts: SyncDraft[]
    session_status: 'OPEN' | 'CLOSED'
    closed_by_name: string | null
    server_time: string
}

/** Producto tal como lo lee el POS desde /inventory/products/:id/ (solo los campos usados). */
export interface PosProductDetail {
    name: string
    current_stock?: number
    uom?: number
    [key: string]: unknown
}
