"use client"

import { useMemo, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import type { MultiSelectOption } from '@/types/unified-search'
import { stockReportActions, type StockReportActionsCtx } from './stockReportActions'
import { useStockReport } from "@/features/inventory/hooks/useStockReport"
import { useCategories } from '../hooks/useCategories'
import { useWarehouses } from '../hooks/useWarehouses'
import { stockReportEntity, stockReportViews, type StockReportItem } from "@/features/inventory/entity-view/stockReport.entity"
import { ProductAnalyticsModal } from "./ProductAnalyticsModal"

export interface StockReportExternalFilters {
    search?: string
    category?: string
    product_type?: string
    is_active?: string
    can_be_sold?: string
    can_be_purchased?: string
    has_variants?: string
}

/** Product list filters the embedded report matches by equality. */
const EMBEDDED_FIELDS = ["product_type", "is_active", "can_be_sold", "can_be_purchased", "has_variants"] as const

interface StockReportProps {
    externalFilters?: StockReportExternalFilters
    onSelectProduct?: (item: StockReportItem) => void
    selectedProduct?: StockReportItem | null
}

export function StockReport({ externalFilters, onSelectProduct, selectedProduct }: StockReportProps = {}) {
    const embedded = externalFilters !== undefined
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    const { categories } = useCategories()
    const { warehouses } = useWarehouses()

    const filterOptions: Record<string, MultiSelectOption[]> = useMemo(() => ({
        category: categories.map((c) => ({ label: c.name, value: String(c.id) })),
        warehouse: warehouses.map((w) => ({ label: w.name, value: String(w.id) })),
    }), [categories, warehouses])

    // Embedded in the product analytics, the URL belongs to the product list: its query state is ignored.
    const query = useCollectionQuery(stockReportEntity, { filterOptions, sorting: "client" })
    const { search } = query
    const handleReset = useCallback(() => { search.clearAll() }, [search])

    const urlProductId = embedded ? null : searchParams.get('product_id')
    const urlProductName = embedded ? null : searchParams.get('product_name')

    // Standalone drill-down: the URL is the drawer's state (shareable, survives reload)
    const detailProductId = urlProductId ? Number(urlProductId) : null
    const detailProductName = urlProductName

    const warehouseId = embedded ? null : (search.paramValues.warehouse_id as string | null)
    const { report, isLoading } = useStockReport(warehouseId)

    const handleSelectProduct = (item: StockReportItem) => {
        if (embedded && onSelectProduct) {
            onSelectProduct(item)
        } else {
            const params = new URLSearchParams(searchParams.toString())
            params.set('product_id', String(item.id))
            params.set('product_name', item.name ?? '')
            router.push(`${pathname}?${params.toString()}`, { scroll: false })
        }
    }

    const handleCloseDrawer = (open: boolean) => {
        if (!open && !embedded) {
            const params = new URLSearchParams(searchParams.toString())
            params.delete('product_id')
            params.delete('product_name')
            const query = params.toString()
            router.push(query ? `${pathname}?${query}` : pathname, { scroll: false })
        }
    }

    const stockReportActionsCtx: StockReportActionsCtx = {
        onHistory: (product) => handleSelectProduct(product),
    }

    const activeFilters = useMemo(
        () => embedded
            ? { search: externalFilters?.search, category: externalFilters?.category }
            : search.filters,
        [embedded, externalFilters?.search, externalFilters?.category, search.filters],
    )

    const isFiltered = embedded
        ? Object.values(externalFilters ?? {}).some(Boolean)
        : search.isFiltered

    const filteredReport = useMemo(() => {
        const items = report as unknown as StockReportItem[]
        if (!isFiltered) return items

        return items.filter((item: StockReportItem) => {
            if (activeFilters.search) {
                const searchVal = String(activeFilters.search).toLowerCase()
                const matchesSearch =
                    item.name?.toLowerCase().includes(searchVal) ||
                    item.code?.toLowerCase().includes(searchVal) ||
                    item.internal_code?.toLowerCase().includes(searchVal)
                if (!matchesSearch) return false
            }

            if (activeFilters.category) {
                if (String(item.category_id) !== activeFilters.category) return false
            }

            if (embedded) {
                return EMBEDDED_FIELDS.every((field) => !externalFilters?.[field] || String(item[field]) === externalFilters[field])
            } else {
                const sf = search.filters
                if (sf.stock_qty_from && Number(item.stock_qty) < Number(sf.stock_qty_from)) return false
                if (sf.stock_qty_to && Number(item.stock_qty) > Number(sf.stock_qty_to)) return false
                if (sf.qty_available_from && Number(item.qty_available) < Number(sf.qty_available_from)) return false
                if (sf.qty_available_to && Number(item.qty_available) > Number(sf.qty_available_to)) return false
                if (sf.qty_reserved_from && Number(item.qty_reserved) < Number(sf.qty_reserved_from)) return false
                if (sf.qty_reserved_to && Number(item.qty_reserved) > Number(sf.qty_reserved_to)) return false
                if (sf.total_value_from && Number(item.total_value) < Number(sf.total_value_from)) return false
                if (sf.total_value_to && Number(item.total_value) > Number(sf.total_value_to)) return false
            }

            return true
        })
    }, [activeFilters, externalFilters, search.filters, report, isFiltered, embedded])

    const collection = useEntityCollection(
        stockReportEntity,
        { rows: isLoading ? [] : filteredReport },
        { pagination: { mode: "client", pageSize: 50 }, sorting: embedded ? undefined : query.sorting },
    )

    // Embedded: if parent drives drill-down, render nothing here
    if (embedded && selectedProduct !== undefined && selectedProduct !== null) {
        return null
    }

    return (
        <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 flex flex-col min-h-0">
                <Collection.Root
                    collection={collection}
                    query={embedded ? undefined : query}
                    onOpen={(item) => handleSelectProduct(item)}
                    actions={stockReportActions.forCollection(stockReportActionsCtx)}
                >
                    {!embedded && (
                        <Collection.Toolbar />
                    )}
                    <Collection.View
                        table={stockReportViews.table}
                        card={embedded ? undefined : stockReportViews.card}
                        emptyTitle="Sin productos para reportar"
                        emptyDescription="Cuando registres productos almacenables, su stock aparecerá aquí."
                        onResetFilters={!embedded && isFiltered ? handleReset : undefined}
                    />
                </Collection.Root>
            </div>

            {!embedded && (
                <ProductAnalyticsModal
                    productId={detailProductId}
                    productName={detailProductName}
                    open={!!detailProductId}
                    onOpenChange={handleCloseDrawer}
                    onProductChange={(id, name) => {
                        const params = new URLSearchParams(searchParams.toString())
                        params.set('product_id', String(id))
                        params.set('product_name', name)
                        router.push(`${pathname}?${params.toString()}`, { scroll: false })
                    }}
                />
            )}
        </div>
    )
}
