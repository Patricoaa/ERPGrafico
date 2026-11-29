import type { VariantPricingWrite } from "../components/product/variantPricing"
import type { PriceMode, ProductPricingRead } from "@/types/entities"
// ─── Shared product selector foundation types ────────────────────────────────
// These types are used by @/components/selectors/ProductGridPicker and can be
// safely imported by any feature without pulling in POS-specific context.

/**
 * Minimal category shape used by ProductGridPicker.
 * Features that need richer category data should extend this.
 */
export interface ProductCategory {
    id: number
    name: string
    icon?: string | null
}

/**
 * Minimal product shape required by ProductSelector components
 * (SearchBar, CategoryFilter, ProductGrid, VariantSelectorModal).
 *
 * - POS: uses the full Product from @/types/pos (which has POS-specific fields).
 * - Other consumers (cost calculator, purchasing…): can pass BaseProduct directly.
 */
export interface ProductAttributeValueDisplay {
    id: number
    attribute_name: string
    value: string
}

export interface BaseProduct {
    /** ADR-0163: bruto de lista de la BASE (null si es abierto o no tiene base). */
    list_price_gross?: string | number | null
    list_price_net?: string | number | null
    price_mode?: PriceMode | null
    id: number
    code: string
    internal_code?: string
    name: string
    sale_price?: string | number
    sale_price_gross?: string | number
    /** Resolved gross price actually charged (inheritance, UoM prices, rules); use this to display variants (ADR-0151) */
    effective_price?: string | number
    product_type?: 'STORABLE' | 'CONSUMABLE' | 'SERVICE' | 'MANUFACTURABLE' | 'SUBSCRIPTION' | string
    image?: string | null
    image_thumbnail?: string | null
    /** Category as object OR as numeric FK */
    category?: { id: number; name: string; icon?: string | null } | number
    category_name?: string
    uom?: number
    uom_name?: string
    is_favorite?: boolean
    has_variants?: boolean
    variants_count?: number
    /** Attribute shared by every variant ("Gramaje"); null when mixed or absent */
    variant_axis_label?: string | null
    /** @deprecated Lowest net sale price among active variants; display uses min_variant_price_gross (ADR-0151) */
    min_variant_price?: string | number | null
    /** Lowest resolved gross sale price among active variants (templates only) */
    min_variant_price_gross?: string | number | null
    /** Disponibilidad sumada de las variantes (templates); 0 = ninguna variante tiene existencias */
    variants_qty_available?: number | null
    // Display fields used by ProductGrid and VariantSelectorModal visual badges
    qty_available?: number
    manufacturable_quantity?: number | null
    has_bom?: boolean
    has_active_bom?: boolean
    requires_advanced_manufacturing?: boolean
    mfg_auto_finalize?: boolean
    /**
     * Whether finished-good stock is tracked in the warehouse.
     * Always false for Express; toggleable for Advanced.
     * Drives the MANUFACTURABLE_STOCKED vs MANUFACTURABLE_ON_DEMAND distinction.
     */
    track_inventory?: boolean
    is_dynamic_pricing?: boolean
    variant_display_name?: string
    attribute_values_data?: ProductAttributeValueDisplay[]
}

// ─── Existing inventory types ─────────────────────────────────────────────────

export interface Restriction {
    type: string
    label: string
    description: string
    action_hint?: string
    count: number
    link: string
}

export interface Product {
    /** Campos congelados por historia contable (ADR-0091) */
    frozen_fields?: string[]
    /** ADR-0163: bruto de lista de la BASE (null si es abierto o no tiene base). */
    list_price_gross?: string | number | null
    list_price_net?: string | number | null
    price_mode?: PriceMode | null
    /** Bloque de precios del detalle (base y ajustes). */
    pricing?: ProductPricingRead
    id: number
    code: string
    internal_code: string
    name: string
    product_type: string
    category_id: number
    category_name: string
    sale_price: string
    sale_price_gross: string
    current_stock: number
    qty_reserved?: number
    qty_available?: number
    total_stock: number
    manufacturable_quantity?: number | null
    uom_name: string
    purchase_uom_name: string
    uom?: number
    track_inventory: boolean
    can_be_sold: boolean
    can_be_purchased: boolean
    image?: string | null
    image_thumbnail?: string
    image_catalog?: string
    is_active: boolean
    is_dynamic_pricing?: boolean
    cost_price?: string
    uom_category?: number
    price_inheritance_mode?: 'INHERIT' | 'OVERRIDE' | 'SURCHARGE'
    price_surcharge?: string | number | null
    price_surcharge_gross?: string | number | null
    effective_price_net?: string | number
    qty_on_hand?: number
    has_variants?: boolean
    variants_count?: number
    variant_axis_label?: string | null
    min_variant_price?: string | number | null
    min_variant_price_gross?: string | number | null
    variants_qty_available?: number | null
    variants?: Product[]
    is_child_variant?: boolean
    variant_display_name?: string
    requires_advanced_manufacturing?: boolean
    has_bom?: boolean
    mfg_enable_prepress?: boolean
    mfg_enable_press?: boolean
    mfg_enable_postpress?: boolean
    mfg_prepress_design?: boolean
    mfg_prepress_folio?: boolean
    mfg_press_offset?: boolean
    mfg_press_digital?: boolean
    mfg_press_special?: boolean
    mfg_auto_finalize?: boolean
    allowed_sale_uoms?: number[]
    uom_prices?: ProductUoMPrice[]
}

export interface ProductUoMPrice {
    id?: number
    uom: number
    price_net: number | string
    price_gross: number | string
}

export interface ProductFilters {
    is_active?: string | boolean
    can_be_sold?: boolean
    can_be_purchased?: boolean
    has_variants?: boolean
    parent_template__isnull?: boolean
    search?: string
    product_type?: string
    category?: number
    page?: number
    page_size?: number
    fields?: string
    track_inventory?: boolean
    /** DRF ordering (`orderingParam` of the product entity, ADR-0087 lote 2). */
    ordering?: string
}

export interface ProductUpdatePayload {
    is_active?: boolean;
    code?: string;
    /** ADR-0163: base (y ajustes, en un no-variante) del precio de venta. */
    pricing?: VariantPricingWrite["pricing"];
    /** Edición en bloque de variantes desde el template: solo `id` + `pricing` por variante. */
    variant_updates?: Array<{ id: number } & VariantPricingWrite>;
}

// ─── Inventory Document types ──────────────────────────────────────────────────

export interface InventoryDocumentDetail {
    id: number
    product: number
    product_name: string
    product_code: string
    product_internal_code?: string
    uom_name: string
    warehouse: number
    warehouse_name: string
    source_warehouse?: number | null
    source_warehouse_name?: string | null
    quantity: string
    unit_cost: string
}

export interface InventoryDocument {
    id: number
    display_id: string
    document_type: 'RECEIPT' | 'DELIVERY' | 'TRANSFER' | 'ADJUSTMENT' | 'PRODUCTION' | 'PARTNER_CONTRIBUTION' | 'PARTNER_WITHDRAWAL' | 'MANUAL_RECEIPT' | 'MANUAL_DELIVERY' | 'MANUAL_PRODUCTION'
    document_type_display: string
    status: 'DRAFT' | 'APPROVED' | 'CONFIRMED' | 'CANCELLED'
    status_display: string
    date: string
    partner?: number | null
    partner_name?: string | null
    reference: string
    source_document_type?: string | null
    source_document_id?: number | null
    source_document?: unknown | null
    notes: string
    created_by?: number | null
    created_by_name?: string | null
    confirmed_by?: number | null
    confirmed_by_name?: string | null
    created_at: string
    updated_at: string
    details: InventoryDocumentDetail[]
}

export interface InventoryDocumentFilters {
    page?: number
    page_size?: number
    document_type?: string
    status?: string
    search?: string
    date_from?: string
    date_to?: string
}

// ─── Inventory Count types ──────────────────────────────────────────────────

export interface InventoryCountLine {
    id: number
    product: number
    product_name: string
    product_code: string
    product_internal_code?: string
    theoretical_qty: number
    counted_qty: number | null
    unit_cost: number
    uom_name: string
    difference: number | null
    has_difference: boolean
}

export interface InventoryCount {
    id: number
    warehouse: number
    warehouse_name: string
    status: 'DRAFT' | 'IN_PROGRESS' | 'APPLIED' | 'CANCELLED'
    status_display: string
    notes: string
    created_by: number
    created_by_name: string | null
    applied_at: string | null
    document_id: number | null
    lines: InventoryCountLine[]
    total_products: number
    counted_products: number
    products_with_difference: number
}

export interface InventoryCountFilters {
    page?: number
    page_size?: number
    status?: string
    warehouse?: number
}

