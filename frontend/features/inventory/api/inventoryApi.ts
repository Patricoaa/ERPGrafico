import type { PricingParams, ProductPricing } from "../analytics/pricing.types"
import type { CopyBomPayload, CopyBomResult } from '../utils/copyBom'
import type { CostsParams, ProductCosts } from "../analytics/costs.types"
import type { ProductSubscriptionAnalysis, SubscriptionAnalysisParams } from "../analytics/subscriptionAnalysis.types"
import type { ProductionAnalysisParams, ProductProductionAnalysis } from "../analytics/productionAnalysis.types"
import type { ProductStockAnalysis, StockAnalysisParams } from "../analytics/stockAnalysis.types"
import type { ProcurementParams, ProductProcurement } from "../analytics/procurement.types"
import type { ProductSales, SalesParams } from "../analytics/sales.types"
import type { SalesImpact, SalesImpactParams } from "../analytics/salesImpact.types"
import type { ProductCapabilities } from "../analytics/productAnalyticsRegistry"
import api from '@/lib/api'
import { errorStatus } from '@/lib/errors'
import { toServerGroups, type ServerGroup } from '@/lib/server-groups'
import type { Product, ProductFilters, ProductUpdatePayload, InventoryDocument, InventoryDocumentFilters, InventoryCount, InventoryCountFilters, InventoryCountLine } from '../types'
import type { StockMoveAnalyticsParams, StockMoveAnalyticsResponse, ProductAnalyticsParams, ProductAnalyticsResponse } from '../analyticsTypes'
import { toPage, type Page } from '@/lib/pagination'
import type { SaveVariantRow } from '../utils/variantDraft'

/** DRF serializa los decimales como texto; las líneas de conteo se consumen como números. */
function parseCount(count: InventoryCount): InventoryCount {
    const optional = (value: number | null) => (value === null ? null : Number(value))
    return {
        ...count,
        lines: (count.lines ?? []).map((line: InventoryCountLine) => ({
            ...line,
            theoretical_qty: Number(line.theoretical_qty),
            counted_qty: optional(line.counted_qty),
            unit_cost: Number(line.unit_cost),
            difference: optional(line.difference),
        })),
    }
}

/**
 * Resolves a media URL from the backend.
 * If the path is relative (starts with /media/), it prepends the backend host.
 * If the path is already absolute, it returns it as-is.
 */
export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path
  }

  // Derive backend host from baseURL (stripping /api/ if present)
  const rawBaseURL = process.env.NEXT_PUBLIC_API_URL || ''
  const backendHost = rawBaseURL.replace(/\/api\/?$/, '')

  // Ensure the path starts with a slash
  const normalizedPath = path.startsWith('/') ? path : `/${path}`

  return `${backendHost}${normalizedPath}`
}

/**
 * Centralized API service for inventory operations
 */
/** Product list params (paging included when given): shared by the rows and their groups (ADR-0158 §7). */
function productListParams(filters?: ProductFilters & { page_size?: number, fields?: string }): URLSearchParams {
    const params = new URLSearchParams()
    if (filters?.page) params.append('page', String(filters.page))
    if (filters?.is_active !== undefined) {
        // Send 'all' literally so the backend enters the correct branch.
        // An empty string '' would fall through to the default (is_active=True only).
        const val = filters.is_active === 'all' ? 'all' : String(filters.is_active)
        params.append('is_active', val)
    }
    if (filters?.can_be_sold !== undefined) params.append('can_be_sold', String(filters.can_be_sold))
    if (filters?.can_be_purchased !== undefined) params.append('can_be_purchased', String(filters.can_be_purchased))
    if (filters?.has_variants !== undefined) params.append('has_variants', String(filters.has_variants))
    if (filters?.parent_template__isnull !== undefined) params.append('parent_template__isnull', String(filters.parent_template__isnull))
    if (filters?.search) params.append('search', filters.search)
    if (filters?.product_type) params.append('product_type', filters.product_type)
    if (filters?.category !== undefined) params.append('category', String(filters.category))
    if (filters?.track_inventory !== undefined) params.append('track_inventory', String(filters.track_inventory))
    if (filters?.page_size) params.append('page_size', String(filters.page_size))
    if (filters?.fields) params.append('fields', filters.fields)
    if (filters?.ordering) params.append('ordering', filters.ordering)
    return params
}

/** Inventory document list params: shared by the rows and their groups (ADR-0158 §7). */
function inventoryDocumentParams(filters?: InventoryDocumentFilters): URLSearchParams {
    const params = new URLSearchParams()
    if (filters?.page) params.append('page', String(filters.page))
    if (filters?.page_size) params.append('page_size', String(filters.page_size))
    if (filters?.document_type) params.append('document_type', filters.document_type)
    if (filters?.status) params.append('status', filters.status)
    if (filters?.search) params.append('search', filters.search)
    if (filters?.date_from) params.append('date_from', filters.date_from)
    if (filters?.date_to) params.append('date_to', filters.date_to)
    if (filters?.ordering) params.append('ordering', filters.ordering)
    return params
}

/** Respuesta de `save-variants/`: id de las variantes afectadas. */
export interface SaveVariantsResult {
    created: number[]
    updated: number[]
    restored: number[]
}

/** Cuerpo de `convert-to-variants/`: la primera fila es el producto; las demás se crean. */
export interface ConvertToVariantsPayload {
    template_name?: string
    variants: Array<Omit<SaveVariantRow, 'id'>>
}

export interface ConvertToVariantsResult {
    template: number
    variant: number
    created: number[]
}

export const inventoryApi = {
    /**
     * Fetch products with optional filtering
     */
    /** Products grouped on the server (ADR-0158 §7). */
    getProductGroups: async (filters: ProductFilters, groupBy: string): Promise<ServerGroup[]> => {
        const params = productListParams(filters)
        params.append('group_by', groupBy)
        const { data } = await api.get<unknown>('inventory/products/groups/', { params })
        return toServerGroups(data)
    },

    getProducts: async (filters?: ProductFilters & { page_size?: number, fields?: string }): Promise<Page<Product>> => {
        const params = productListParams(filters)

        const { data } = await api.get<{ count: number; results: Product[] }>('inventory/products/', { params })
        return toPage<Product>(data, filters?.page ?? 1, filters?.page_size ?? 50)
    },

    /** Producto o variante que responde a un código exacto (ADR-0221); null si ninguno. */
    getProductByCode: async (code: string): Promise<Product | null> => {
        try {
            const { data } = await api.get<Product>('inventory/products/by-code/', { params: { code } })
            return data
        } catch (error) {
            if (errorStatus(error) === 404) return null
            throw error
        }
    },

    /**
     * Fetch a single product by id (detail view).
     */
    getProduct: async (id: number): Promise<Product> => {
        const { data } = await api.get<Product>(`inventory/products/${id}/`)
        return data
    },

    /**
     * Update a product (partial — PATCH). Use for inline edits (toggle active,
     * change a single field). For full-form submits with potential file uploads,
     * use `saveProduct` instead.
     */
    updateProduct: async (id: number, payload: ProductUpdatePayload): Promise<Product> => {
        const { data } = await api.patch<Product>(`inventory/products/${id}/`, payload)
        return data
    },

    /**
     * Create or replace a product. Accepts a JSON payload or FormData (for
     * image uploads). `id === null` → POST (create); otherwise PUT (full
     * replacement). This is the path used by ProductForm.
     */
    saveProduct: async (
        id: number | null,
        payload: ProductUpdatePayload | FormData,
    ): Promise<Product> => {
        const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData
        const config = isFormData
            ? { headers: { 'Content-Type': 'multipart/form-data' as const } }
            : undefined
        const { data } = id !== null
            ? await api.put<Product>(`inventory/products/${id}/`, payload, config)
            : await api.post<Product>('inventory/products/', payload, config)
        return data
    },

    /**
     * Delete a product. Backend is responsible for cascading or refusing
     * if the product is referenced by transactions.
     */
    deleteProduct: async (id: number): Promise<void> => {
        await api.delete(`inventory/products/${id}/`)
    },

    /** Copia una LdM vigente a variantes de la plantilla (#851). Requiere Idempotency-Key. */
    copyBom: async (templateId: number, payload: CopyBomPayload, idempotencyKey: string): Promise<CopyBomResult> => {
        const { data } = await api.post<CopyBomResult>(`inventory/products/${templateId}/bulk-clone-bom/`, payload, {
            headers: { 'Idempotency-Key': idempotencyKey },
        })
        return data
    },

    /** Capabilities of a product (which analytics tabs apply), without loading the insights bundle. */
    getProductCapabilities: async (id: number): Promise<ProductCapabilities> => {
        const { data } = await api.get<ProductCapabilities>(`inventory/products/${id}/capabilities/`)
        return data
    },

    /** Margin and price-rule impact aggregation (ADR-0145); server aggregates, segmentable. */
    getProductSalesImpact: async (id: number, params: SalesImpactParams): Promise<SalesImpact> => {
        const { data } = await api.get<SalesImpact>(`inventory/products/${id}/sales-impact/`, { params })
        return data
    },

    /** Price, realized margin and effect of price changes on sales. */
    getProductPricing: async (id: number, params: PricingParams): Promise<ProductPricing> => {
        const { data } = await api.get<ProductPricing>(`inventory/products/${id}/pricing/`, { params })
        return data
    },

    /** Sales volume, customers and mix by channel, variant and unit. */
    getProductSales: async (id: number, params: SalesParams): Promise<ProductSales> => {
        const { data } = await api.get<ProductSales>(`inventory/products/${id}/sales/`, { params })
        return data
    },

    /** Cost by cost mode: weighted, purchases, theoretical BOM and real cost per work order. */
    getProductCosts: async (id: number, params: CostsParams): Promise<ProductCosts> => {
        const { data } = await api.get<ProductCosts>(`inventory/products/${id}/costs/`, { params })
        return data
    },

    /** Coverage, purchases with previous period, suppliers and pending receipts. */
    getProductProcurement: async (id: number, params: ProcurementParams): Promise<ProductProcurement> => {
        const { data } = await api.get<ProductProcurement>(`inventory/products/${id}/procurement/`, { params })
        return data
    },

    /** Production as manufactured (orders, rework, input consumption) and as input (consumption, BOM usage). */
    getProductProductionAnalysis: async (id: number, params: ProductionAnalysisParams): Promise<ProductProductionAnalysis> => {
        const { data } = await api.get<ProductProductionAnalysis>(`inventory/products/${id}/production-analysis/`, { params })
        return data
    },

    /** Recurring cost, payments in the period, price increases and due dates of a subscription. */
    getProductSubscriptionAnalysis: async (id: number, params: SubscriptionAnalysisParams): Promise<ProductSubscriptionAnalysis> => {
        const { data } = await api.get<ProductSubscriptionAnalysis>(`inventory/products/${id}/subscription-analysis/`, { params })
        return data
    },

    /** On hand, reserved, rotation, flows, adjustments, warehouses and variants. */
    getProductStockAnalysis: async (id: number, params: StockAnalysisParams): Promise<ProductStockAnalysis> => {
        const { data } = await api.get<ProductStockAnalysis>(`inventory/products/${id}/stock-analysis/`, { params })
        return data
    },
    /** Crea, corrige y restaura variantes desde una lista revisada; todo o nada (ADR-0239). */
    saveVariants: async (templateId: number, variants: SaveVariantRow[]): Promise<SaveVariantsResult> => {
        const { data } = await api.post<SaveVariantsResult>(`inventory/products/${templateId}/save-variants/`, { variants })
        return data
    },

    /** El producto pasa a ser la primera variante de una plantilla nueva (ADR-0241). Requiere Idempotency-Key. */
    convertToVariants: async (productId: number, payload: ConvertToVariantsPayload, idempotencyKey: string): Promise<ConvertToVariantsResult> => {
        const { data } = await api.post<ConvertToVariantsResult>(`inventory/products/${productId}/convert-to-variants/`, payload, {
            headers: { 'Idempotency-Key': idempotencyKey },
        })
        return data
    },

    /**
     * Fetch product categories
     */
    getCategories: async (): Promise<Array<{ id: number; name: string; icon?: string | null }>> => {
        const { data } = await api.get<Array<{ id: number; name: string; icon?: string | null }>>('inventory/categories/')
        return data
    },

    /**
     * Fetch inventory documents with filtering
     */
    /** Inventory documents grouped on the server (ADR-0158 §7). */
    getInventoryDocumentGroups: async (filters: InventoryDocumentFilters, groupBy: string): Promise<ServerGroup[]> => {
        const params = inventoryDocumentParams(filters)
        params.append('group_by', groupBy)
        const { data } = await api.get<unknown>('inventory/documents/groups/', { params })
        return toServerGroups(data)
    },

    /** Stock moves grouped on the server (ADR-0158 §7): the move list sends its params as-is. */
    getStockMoveGroups: async (params: Record<string, string>): Promise<ServerGroup[]> => {
        const { data } = await api.get<unknown>('/inventory/moves/groups/', { params })
        return toServerGroups(data)
    },

    getInventoryDocuments: async (filters?: InventoryDocumentFilters): Promise<Page<InventoryDocument>> => {
        const params = inventoryDocumentParams(filters)

        const { data } = await api.get<{ count: number; results: InventoryDocument[] }>('inventory/documents/', { params })
        return toPage<InventoryDocument>(data, filters?.page ?? 1, filters?.page_size ?? 50)
    },

    /**
     * Fetch a single inventory document by ID
     */
    getInventoryDocument: async (id: number | string): Promise<InventoryDocument> => {
        const { data } = await api.get<InventoryDocument>(`inventory/documents/${id}/`)
        return data
    },

    /**
     * Confirm a draft inventory document (posts movements and stock)
     */
    confirmInventoryDocument: async (id: number | string): Promise<InventoryDocument> => {
        const { data } = await api.post<InventoryDocument>(`inventory/documents/${id}/confirm/`)
        return data
    },

    /**
     * Annul/cancel a confirmed inventory document (reverses movements and stock)
     */
    annulInventoryDocument: async (id: number | string): Promise<InventoryDocument> => {
        const { data } = await api.post<InventoryDocument>(`inventory/documents/${id}/annul/`)
        return data
    },

    createAdjustment: async (payload: { adjustment_type: string, warehouse: number, notes?: string }) => {
        const { data } = await api.post<unknown>('inventory/adjustments/', payload)
        return data
    },

    startCount: async (id: number | string) => {
        const { data } = await api.post<unknown>(`inventory/adjustments/${id}/start_count/`)
        return data
    },

    applyAdjustment: async (id: number | string) => {
        const { data } = await api.post<unknown>(`inventory/adjustments/${id}/apply/`)
        return data
    },

    getPickingTypes: async () => {
        const { data } = await api.get<unknown>('inventory/picking-types/')
        return data
    },

    createPicking: async (payload: { picking_type: number, warehouse: number, partner?: number, origin?: string }) => {
        const { data } = await api.post<unknown>('inventory/pickings/', payload)
        return data
    },

    // ─── Inventory Counts ─────────────────────────────────────────────────

    getInventoryCounts: async (filters?: InventoryCountFilters): Promise<Page<InventoryCount>> => {
        const params = new URLSearchParams()
        if (filters?.page) params.append('page', String(filters.page))
        if (filters?.page_size) params.append('page_size', String(filters.page_size))
        if (filters?.status) params.append('status', filters.status)
        if (filters?.warehouse) params.append('warehouse', String(filters.warehouse))
        if (filters?.ordering) params.append('ordering', filters.ordering)
        const { data } = await api.get<{ count: number; results: InventoryCount[] }>('inventory/counts/', { params })
        return toPage<InventoryCount>({ ...data, results: data.results.map(parseCount) }, filters?.page ?? 1, filters?.page_size ?? 50)
    },

    getInventoryCount: async (id: number): Promise<InventoryCount> => {
        const { data } = await api.get<InventoryCount>(`inventory/counts/${id}/`)
        return parseCount(data)
    },

    createInventoryCount: async (payload: { warehouse: number, notes?: string }): Promise<InventoryCount> => {
        const { data } = await api.post<InventoryCount>('inventory/counts/', payload)
        return parseCount(data)
    },

    saveInventoryCountLines: async (id: number, lines: Array<{ line_id: number, counted_qty: number }>): Promise<InventoryCount> => {
        const { data } = await api.post<InventoryCount>(`inventory/counts/${id}/save_lines/`, { lines })
        return parseCount(data)
    },

    applyInventoryCount: async (id: number): Promise<InventoryCount> => {
        const { data } = await api.post<InventoryCount>(`inventory/counts/${id}/apply/`)
        return parseCount(data)
    },

    addInventoryCountLine: async (id: number, productId: number): Promise<InventoryCount> => {
        const { data } = await api.post<InventoryCount>(`inventory/counts/${id}/add_line/`, { product: productId })
        return parseCount(data)
    },

    addStorableCountLines: async (id: number): Promise<InventoryCount> => {
        const { data } = await api.post<InventoryCount>(`inventory/counts/${id}/add_storables/`)
        return parseCount(data)
    },

    removeInventoryCountLine: async (id: number, lineId: number): Promise<InventoryCount> => {
        const { data } = await api.post<InventoryCount>(`inventory/counts/${id}/remove_line/`, { line_id: lineId })
        return parseCount(data)
    },

    // ========== Kardex Analytics (server-aggregated hub) ==========

    getStockMoveAnalytics: async (
        params?: StockMoveAnalyticsParams,
    ): Promise<StockMoveAnalyticsResponse> => {
        const cleanParams: Record<string, string> = {}
        if (params?.months !== undefined && params?.months !== null) cleanParams.months = String(params.months)
        if (params?.granularity) cleanParams.granularity = params.granularity
        if (params?.product_id !== undefined && params?.product_id !== null && params?.product_id !== '') {
            cleanParams.product_id = String(params.product_id)
        }
        if (params?.product_name) cleanParams.product_name = params.product_name
        if (params?.source_location_id !== undefined && params?.source_location_id !== null && params?.source_location_id !== '') {
            cleanParams.source_location_id = String(params.source_location_id)
        }
        if (params?.destination_location_id !== undefined && params?.destination_location_id !== null && params?.destination_location_id !== '') {
            cleanParams.destination_location_id = String(params.destination_location_id)
        }
        if (params?.date_from) cleanParams.date_from = params.date_from
        if (params?.date_to) cleanParams.date_to = params.date_to
        const { data } = await api.get<StockMoveAnalyticsResponse>('inventory/moves/analytics/', { params: cleanParams })
        return data
    },

    // ========== Product catalog analytics (server-aggregated hub) ==========

    getProductAnalytics: async (
        params?: ProductAnalyticsParams,
    ): Promise<ProductAnalyticsResponse> => {
        const cleanParams: Record<string, string> = {}
        if (params?.search) cleanParams.search = params.search
        if (params?.category !== undefined && params?.category !== null && params?.category !== '') {
            cleanParams.category = String(params.category)
        }
        if (params?.product_type) cleanParams.product_type = params.product_type
        if (params?.can_be_sold !== undefined && params?.can_be_sold !== null && params?.can_be_sold !== '') {
            cleanParams.can_be_sold = String(params.can_be_sold)
        }
        if (params?.can_be_purchased !== undefined && params?.can_be_purchased !== null && params?.can_be_purchased !== '') {
            cleanParams.can_be_purchased = String(params.can_be_purchased)
        }
        if (params?.is_active !== undefined && params?.is_active !== null && params?.is_active !== '') {
            cleanParams.is_active = String(params.is_active)
        }
        if (params?.has_variants !== undefined && params?.has_variants !== null && params?.has_variants !== '') {
            cleanParams.has_variants = String(params.has_variants)
        }
        if (params?.price_field) cleanParams.price_field = params.price_field
        const { data } = await api.get<ProductAnalyticsResponse>('inventory/products/analytics/', { params: cleanParams })
        return data
    },
}
