import { type Invoice } from "@/features/billing"
import type { PageParams } from "@/lib/pagination"

/** Ciclo de la OV (ADR-0084); facturación, entrega y pago son ejes aparte. */
export type SaleOrderStatus = 'DRAFT' | 'CONFIRMED' | 'PAYMENT_PENDING' | 'CANCELLED'
export type DeliveryStatus = 'PENDING' | 'PARTIAL' | 'DELIVERED'

export interface SaleOrderLine {
    id?: number
    /** Id of the persisted line when a checkout reuses `id` for the product (existing order). */
    line_id?: number
    /** Plain product ID returned by SaleLineSerializer (always present when line has a product). */
    product_id?: number
    product?: string | number | {
        id: number;
        name: string;
        code: string;
        image_thumbnail?: string;
    }
    product_name?: string
    product_code?: string
    description: string
    quantity: number
    subtotal?: number
    uom: string | number
    uom_name?: string
    unit_price: number
    unit_price_net?: number
    unit_price_gross?: number
    tax_rate: number
    total_gross?: number
    discount_amount?: number
    discount_percentage?: number
    custom_specs?: Record<string, unknown>
    manufacturing_data?: Record<string, unknown>
    product_type?: string
    has_bom?: boolean
    mfg_enable_prepress?: boolean
    mfg_enable_press?: boolean
    mfg_enable_postpress?: boolean
    mfg_prepress_design?: boolean
    mfg_prepress_folio?: boolean
    mfg_press_offset?: boolean
    mfg_press_digital?: boolean
    mfg_press_special?: boolean
    allows_immediate_delivery?: boolean
    /** ADR-0204: the line's own mode, frozen at confirmation (null when not manufacturable). */
    fulfillment_mode?: "QUICK" | "WORKSHOP" | "STOCK" | null
    // Inventory and Dispatch fields
    qty?: number
    qty_available?: number
    manufacturable_quantity?: number
    track_inventory?: boolean
    internal_code?: string
    code?: string
    work_order_summary?: {
        total_steps: number
        completed_steps: number
        status: string
        id: number
    }
}

export interface SaleNoteLine extends SaleOrderLine {
    note_quantity: number
    note_unit_price: number
}

export type SaleNote = Invoice

export interface SaleOrder {
    id: number
    display_id?: string
    number: string
    customer_name: string
    date: string
    /** Marca de creación: aporta la hora que `date` (DateField) no trae. */
    created_at?: string | null
    status: SaleOrderStatus | string
    /** Ejes independientes del estado (ADR-0081, ADR-0084). */
    invoicing_status?: 'PENDING' | 'PARTIAL' | 'INVOICED'
    payment_status?: 'UNPAID' | 'PARTIAL' | 'PAID'
    total: string | number
    total_net: string | number
    total_paid: number
    pending_amount: number
    customer: number
    channel_display: string
    channel?: string
    payment_method?: string
    delivery_status: DeliveryStatus
    has_pending_work_orders?: boolean
    /** Resumen tipado de documentos (ADR-0083 U6; reemplaza `related_documents`). */
    invoices?: Invoice[]
    notes?: SaleNote[]
    deliveries?: Array<{ id: number; display_id: string; status: string; date: string }>
    lines?: SaleOrderLine[]
    pos_session_display?: string
    pos_session?: number
}

export interface SaleOrderFilters extends PageParams {
    customer_name?: string
    date_after?: string
    date_before?: string
    total_min?: string
    total_max?: string
    number?: string
    product_name?: string
    search?: string
    delivery_status?: string
    origin_status?: string
    billing_status?: string
    payment_status?: string
    production_status?: string
    pos_session?: number
    /** Rows of one server group (ADR-0158 §7): exact date, customer pk, status, channel. */
    date?: string
    customer?: string
    status?: string
    channel?: string
    /** DRF ordering (`orderingParam` of the sale order entity, ADR-0087 lote 2b). */
    ordering?: string
}

export interface SaleOrderPayload {
    customer: number | null
    payment_method?: string
    channel?: string
    total_discount_amount?: number
    date: string
    lines: Partial<SaleOrderLine>[]
}

export interface PendingDebt {
    id: number
    number: string
    balance: number
    days_overdue: number
}

// Checkout Wizard Types
export interface CheckoutDTEData {
    type: string
    number: string
    date: string
    attachment: File | null
    isPending: boolean
    pickedFiscalMatchId?: number | null
    pickedFiscalMatchDate?: string | null
}

import type { PaymentAllocation } from "@/features/treasury"

export interface CheckoutPaymentData {
    method: string | null
    amount: number
    treasuryAccountId: number | null
    isPending: boolean
    paymentMethodId?: number
    checkNumber?: string
    /** true cuando el método es CARD_TERMINAL — activa flujo TUU automatizado */
    isTerminalIntegration?: boolean
    /** CHECK: banco emisor del cheque (obligatorio para registrar) */
    checkBankId?: number | null
    /** CHECK: fecha de vencimiento del cheque (ISO date string) */
    checkDueDate?: string
    /** Multi-pago: lista de pagos asignados */
    payments?: PaymentAllocation[]
    /** Efectivo entregado cuando supera `amount`; el vuelto es `tendered - amount` y no se envía al servidor. */
    tendered?: number
}

export interface CheckoutDeliveryData {
    type: 'IMMEDIATE' | 'SCHEDULED' | 'PARTIAL'
    date: string | null
    partialQuantities?: Array<{
        /** Position of the line in the checkout: the same product may be in several. */
        lineIndex: number
        productId: number
        dispatchedQty: number
        uom: string | number
    }>
    /** Notas de la OV: se imprimen en su PDF (ADR-0169 §6). */
    notes?: string
}

export interface AccountingSettings {
    currency: string
    tax_rate: number
    tax_name: string
    financial_period_locked: boolean
    last_closing_date: string | null
}

export interface CheckoutDocument {
    id: number
    display_id: string
    dte_type: string
    total: string
}

export interface CheckoutResponse {
    order_id: number
    order_number: string
    invoice_id?: number
    invoice_number?: string
    payment_id?: number
    delivery_id?: number
    status: string
    /** Documentos generados por el cobro; 2 o más cuando el pago es mixto. */
    documents?: CheckoutDocument[]
}

export interface CreditApprovalTask {
    id: number
    status: 'PENDING' | 'APPROVED' | 'REJECTED'
    requested_amount: number
    reason: string
    created_at: string
}

