/**
 * Centralized entity type definitions.
 * These interfaces represent the API response shapes used across selectors,
 * forms, column defs and views throughout the application.
 *
 * IMPORTANT: These are "view-layer" types — they describe the shape of data
 * as received from the Django REST API, not the database schema.
 */

// ─── Product ─────────────────────────────────────────────

export type ProductType =
    | 'STORABLE'
    | 'CONSUMABLE'
    | 'SERVICE'
    | 'MANUFACTURABLE'
    | 'SUBSCRIPTION'

export interface ProductAttributeValue {
    id: number
    attribute_name: string
    value: string
}

export interface ProductVariant {
    id: number
    name: string
    variant_display_name?: string
    current_stock?: number
    attribute_values_data?: ProductAttributeValue[]
}

export interface Product {
    /** Campos congelados por historia contable (ADR-0091) */
    frozen_fields?: string[]
    id: number
    code: string
    internal_code?: string
    name: string
    product_type: ProductType
    category?: number | { id: number; name: string }
    sale_price?: number | string
    sale_price_gross?: number | string
    is_dynamic_pricing?: boolean
    current_stock?: number
    qty_available?: number
    has_bom?: boolean
    manufacturable_quantity?: number
    requires_advanced_manufacturing?: boolean
    mfg_auto_finalize?: boolean
    requires_bom_validation?: boolean
    has_variants?: boolean
    variants?: ProductVariant[]
    uom?: number | { id: number; name: string; category?: number }
    sale_uom?: number | { id: number; name: string }
    purchase_uom?: number | { id: number; name: string }
    allowed_sale_uoms?: (number | { id: number; name: string })[]
    image?: string | null
    can_be_sold?: boolean
    can_be_purchased?: boolean
    track_inventory?: boolean
    receiving_warehouse?: number | { id: number; name: string }
    preferred_supplier?: number | { id: number; name: string }

    // Manufacturing fields
    mfg_enable_prepress?: boolean
    mfg_enable_press?: boolean
    mfg_enable_postpress?: boolean
    mfg_prepress_design?: boolean
    mfg_prepress_specs?: boolean
    mfg_prepress_folio?: boolean
    mfg_press_offset?: boolean
    mfg_press_digital?: boolean
    mfg_postpress_finishing?: boolean
    mfg_postpress_binding?: boolean
    parent_template?: number | null
    attribute_values?: number[]
    attribute_values_data?: ProductAttributeValue[]
    variant_display_name?: string
    has_active_bom?: boolean

    // Subscription fields
    recurrence_period?: string
    renewal_notice_days?: number
    is_variable_amount?: boolean
    payment_day_type?: string
    payment_day?: number
    payment_interval_days?: number
    default_invoice_type?: string
    subscription_supplier?: number | { id: number; name: string }
    subscription_amount?: number
    subscription_start_date?: string
    auto_activate_subscription?: boolean
    is_indefinite?: boolean
    contract_end_date?: string

    // BOM
    boms?: ProductBOM[]
    cost_price?: number | string
    copy_bom_from?: number | string

    // Variant price inheritance
    price_inheritance_mode?: 'INHERIT' | 'OVERRIDE' | 'SURCHARGE'
    price_surcharge?: number | string | null
    price_surcharge_gross?: number | string | null
    effective_price_net?: number | string

    // Per-UoM prices
    uom_prices?: ProductUoMPrice[]

    // Precio de venta como reglas (ADR-0163)
    /** Bruto de lista de la BASE (null si es abierto o no tiene base). */
    list_price_gross?: number | string | null
    list_price_net?: number | string | null
    price_mode?: PriceMode | null
    /** Bloque de precios del detalle, con la misma forma que la escritura. */
    pricing?: ProductPricingRead
}

/** Modo de la base de precio de un producto o variante (ADR-0163). */
export type PriceMode = "FIXED" | "OPEN" | "SURCHARGE" | "INHERIT"

export type PricingOperator = "GT" | "LT" | "EQ" | "GE" | "LE" | "BT"
export type PricingRuleType = "FIXED" | "DISCOUNT_PERCENTAGE" | "PACKAGE_FIXED"

export interface PricingBaseRead {
    id: number | null
    mode: PriceMode
    gross: number | null
    net: number | null
}

/** Ajuste de precio leído del detalle de producto (`pricing.adjustments`/`inherited_adjustments`). */
export interface PricingAdjustmentRead {
    id: number
    name: string
    uom: number | null
    operator: PricingOperator
    min_quantity: string | number
    max_quantity: string | number | null
    rule_type: PricingRuleType
    fixed_price_gross: string | number | null
    discount_percentage: string | number | null
    start_date?: string | null
    end_date?: string | null
    priority?: number
    active?: boolean
    /** Solo en heredadas: de dónde viene la regla. */
    scope?: "category" | "template"
}

export interface ProductPricingRead {
    base: PricingBaseRead | null
    adjustments: PricingAdjustmentRead[]
    inherited_adjustments: PricingAdjustmentRead[]
}

export interface ProductUoMPrice {
    id?: number
    uom: number | UoM
    price_net: number | string
    price_gross: number | string
}

export interface ProductBOMLine {
    id?: number
    component: string
    quantity: number
    uom?: string
    notes?: string
}

export interface ProductBOM {
    id?: number
    name: string
    active: boolean
    lines: ProductBOMLine[]
}

// ─── Account (Chart of Accounts) ────────────────────────

export type AccountType =
    | 'ASSET'
    | 'LIABILITY'
    | 'EQUITY'
    | 'INCOME'
    | 'EXPENSE'

export interface Account {
    /** Campos congelados por historia contable (ADR-0091) */
    frozen_fields?: string[]
    id: number
    code: string
    name: string
    account_type: AccountType
    is_selectable?: boolean
    is_reconcilable?: boolean
    parent?: number | null
    balance?: number
    level?: number
}

// ─── Contact ─────────────────────────────────────────────

export type ContactType = 'PERSON' | 'COMPANY'

export interface Contact {
    id: number
    name: string
    display_id?: string
    tax_id: string | null
    email: string | null
    phone: string | null
    address?: string | null
    city?: string | null
    contact_type?: ContactType | 'CUSTOMER' | 'SUPPLIER' | 'BOTH' | 'RELATED' | 'OTHER'
    active_roles?: string[]
    code?: string | null
    is_default_customer?: boolean
    is_default_vendor?: boolean
    credit_blocked?: boolean
    credit_available?: string | number | null
    credit_balance_used?: string | number | null
    credit_balance?: string | number | null
    last_sale_date?: string | null
}

// ─── Treasury Account ────────────────────────────────────

export type TreasuryAccountType = 'BANK' | 'CASH' | 'CARD'

export interface TreasuryAccount {
    /** Campos congelados por historia contable (ADR-0091) */
    frozen_fields?: string[]
    id: number
    name: string
    account_type: TreasuryAccountType
    current_balance?: number
    accounting_account?: number
    terminal?: number | null
    is_active?: boolean
}

// ─── Sale Order ──────────────────────────────────────────

export interface SaleOrder {
    id: number
    display_id?: string
    number: string
    customer_name: string
    created_at: string
    total: string | number
    status: string
    date?: string
    customer?: { id: number; name: string }
    lines?: SaleOrderLine[]
}

export interface SaleOrderLine {
    id?: number
    product?: string | number | {
        id: number;
        name: string;
        code: string;
        image_thumbnail?: string;
        requires_advanced_manufacturing?: boolean;
    }
    product_name?: string
    description?: string
    quantity?: number
    uom?: string | number
    uom_name?: string
    unit_price?: number
    product_type?: string
    requires_advanced_manufacturing?: boolean
    work_order_summary?: {
        total_steps: number
        completed_steps: number
        status: string
        id: number
    }
}

// ─── Work Order ──────────────────────────────────────────

export interface WorkOrder {
    id: number
    number: string
    product_name: string
    created_at: string
    status: string
    product_description?: string
    prepress_archive?: string
    start_date?: string
    sale_order_delivery_date?: string
    sale_customer_name?: string
    sale_customer_rut?: string
}

// ─── UoM (Unit of Measure) ───────────────────────────────

export interface UoM {
    /** Campos congelados por historia contable (ADR-0091) */
    frozen_fields?: string[]
    id: number
    name: string
    name_singular?: string
    name_plural?: string
    abbreviation?: string
    category: number
    ratio: number
    uom_type?: string
    active?: boolean
    category_name?: string
}

export interface ProductMinimal {
    id: number | string
    name: string
    code?: string
    internal_code?: string
    variant_display_name?: string
    product_type?: string
    uom?: UoM | number | string | { name: string }
    uom_name?: string
    uom_category?: number
    cost_price?: number | string
    last_purchase_price?: string | number
    purchase_uom?: number | string | { id: number; name: string }
    has_variants?: boolean
    track_inventory?: boolean
    requires_bom_validation?: boolean
    requires_advanced_manufacturing?: boolean
    mfg_auto_finalize?: boolean
    receiving_warehouse?: number | string | { id: number; name: string }
    preferred_supplier?: number | string | { id: number; name: string }
    preferred_supplier_name?: string
}

// ─── User ────────────────────────────────────────────────

export interface AppUser {
    id: number
    username: string
    email: string
    first_name?: string
    last_name?: string
    is_active?: boolean
    is_superuser?: boolean
    groups?: AppGroup[]
    contact?: number
}

// ─── Group ───────────────────────────────────────────────

export interface AppGroup {
    id: number
    name: string
    kind?: 'ROLE' | 'TEAM'
    is_system?: boolean
    description?: string
    user_count?: number
    bundles?: string[]
}

// ─── Treasury View Row Types ─────────────────────────────

export interface TreasuryAccountRow {
    id: number
    name: string
    account_type: TreasuryAccountType
    current_balance: number
    accounting_account?: { id: number; code: string; name: string } | null
    terminal?: { id: number; name: string } | null
    is_active: boolean
}

export interface TerminalBatchRow {
    id: number
    business_date: string
    terminal: { id: number; name: string }
    net_deposit: number | string
    total_commission: number | string
    status: string
    batch_count?: number
    deposit_account?: { id: number; name: string } | null
}

// ─── Workflow Types ──────────────────────────────────────

export interface WorkflowRule {
    id?: number
    task_type: string
    assigned_user?: number | null
    assigned_group?: number | null
    assigned_group_data?: { id: number; name: string } | null
}

export interface NotificationRule {
    id?: number
    notification_type: string
    description?: string
    assigned_user?: number | null
    assigned_group?: number | null
    assigned_user_data?: { id: number; username: string; first_name?: string; last_name?: string } | null
    assigned_group_name?: string | null
    notify_creator?: boolean
}

// ─── Pricing Rule ────────────────────────────────────────

export interface PricingRule {
    id: number
    name: string
    product?: number | null
    is_category_rule?: boolean
    start_date?: string | null
    end_date?: string | null
    min_quantity: number | string
    max_quantity?: number | string | null
    operator?: 'GT' | 'LT' | 'EQ' | 'GE' | 'LE' | 'BT'
    operator_display?: string
    uom?: number | null
    uom_name?: string | null
    rule_type: string
    rule_type_display?: string
    fixed_price?: number | string
    discount_percentage?: number | string
    active: boolean
}

// ─── Product Category ────────────────────────────────

export interface ProductCategory {
    id: number
    name: string
    prefix?: string | null
    icon?: string
    parent?: number | null
    asset_account?: number | string | null
    income_account?: number | string | null
    expense_account?: number | string | null
}

// ─── Warehouse ──────────────────────────────────────

export interface Warehouse {
    id: number
    name: string
    code?: string
    is_active?: boolean
}
