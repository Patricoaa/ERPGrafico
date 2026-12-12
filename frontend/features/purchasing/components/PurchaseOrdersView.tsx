"use client"

import type React from "react";
import { useMemo, useState, lazy, Suspense } from "react"
import { AnalyticsPanelContent, EmptyState, SkeletonShell, type Granularity } from "@/components/shared"
import { Button } from "@/components/ui/button"
import {
    Collection,
    
    useCollectionAnalytics,
    useCollectionQuery,
    useCollectionViewMode,
    useEntityCollection,
    useServerPage,
} from "@/components/entity-view"
import { useActiveEntityId, useGlobalModals } from "@/components/providers"
import { AlertTriangle } from "lucide-react"
import type { OrderFilters } from "../api/purchasingApi"
import { purchaseOrderEntity, purchaseOrderViews } from "../entity-view/purchaseOrder.entity"
import { purchaseNoteEntity, purchaseNoteViews } from "../entity-view/purchaseNote.entity"
import { EMPTY_PURCHASING_ANALYTICS, usePurchaseOrderAnalytics } from "../hooks/usePurchaseOrderAnalytics"
import { usePurchasingNotes, usePurchasingOrders } from "../hooks/usePurchasing"
import { usePurchaseNoteGroups } from "../hooks/usePurchaseNoteGroups"
import { usePurchaseOrderGroups } from "../hooks/usePurchaseOrderGroups"
import { usePurchaseOrderFacets } from "../hooks/usePurchasingFacets"
import { buildPurchaseAnalyticsScreen } from "./purchaseOrderAnalyticsScreen"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const DocumentRowActions = lazy(() =>
    import("@/features/orders").then((m) => ({ default: m.DocumentRowActions })),
)

interface PurchaseOrdersViewProps {
    viewMode: "orders" | "notes"
    createAction?: React.ReactNode
}

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 20 }

/** Search group keys → entity field ids (grouping uses the formatted cell text). */

/** Purchase orders or their credit/debit notes (ADR-0087 lote 2c); ?selected opens the document sheet (ADR-0083). */
export function PurchaseOrdersView({ viewMode, createAction }: PurchaseOrdersViewProps) {
    // One collection per mode, each with its own hook: the hidden mode does not fetch.
    return viewMode === "orders" ? <PurchaseOrderCollection createAction={createAction} /> : <PurchaseNoteCollection />
}

function PurchaseOrderCollection({ createAction }: { createAction?: React.ReactNode }) {
    // Abrir una fila es su pestaña (ADR-0152); la fila activa la marca el proveedor (ADR-0168).
    const { openEntity } = useGlobalModals()
    const sheet = { selectedId: useActiveEntityId("purchasing.purchaseorder"), toggle: (id: number, data?: unknown) => openEntity("purchasing.purchaseorder", id, data) }
    const query = useCollectionQuery(purchaseOrderEntity)
    const { groupBy, groupKey, params } = query
    const [pageState, setPageState] = useServerPage([params, groupBy], DEFAULT_PAGE)
    const { view, onViewChange } = useCollectionViewMode("purchasing.purchaseorder", "card")

    // Grouping by a field with a server key groups the whole result (`groups/`, ADR-0158 §7).
    const grouped = usePurchaseOrderGroups({ groupKey, params })
    // Option counts and view totals (`facets/`, ADR-0158 §8).
    const facets = usePurchaseOrderFacets({ fields: query.facetFields, views: query.facetViews, params })
    const list = usePurchasingOrders({
        filters: {
            ...params,
            page: pageState.pageIndex + 1,
            page_size: pageState.pageSize,
        },
        enabled: groupKey === null,
    })
    const { page, orders } = list
    const { isLoading, isRefetching, isError, refetch } = groupKey ? grouped : list

    // Figures over the filtered list (or everything, «Analizar sin filtros»), fetched only while the modal is open.
    const analyticsUi = useCollectionAnalytics("financiero")
    const analyticsFilters = useMemo<OrderFilters | undefined>(() => {
        if (analyticsUi.scope === "all") return undefined
        // Sorting does not change the figures: leave it out so a sort does not refetch.
        const filters: OrderFilters = { ...params }
        delete filters.ordering
        return filters
    }, [params, analyticsUi.scope])
    const [granularity, setGranularity] = useState<Granularity>("month")
    const { analytics, isLoading: isLoadingAnalytics, isError: isAnalyticsError, refetch: refetchAnalytics } = usePurchaseOrderAnalytics({ filters: analyticsFilters, granularity, enabled: analyticsUi.open })
    const analyticsScreen = useMemo(
        () => buildPurchaseAnalyticsScreen(analytics ?? EMPTY_PURCHASING_ANALYTICS, { activeTab: analyticsUi.tab, onTabChange: analyticsUi.onTabChange, granularity, onGranularityChange: setGranularity }),
        [analytics, analyticsUi.tab, analyticsUi.onTabChange, granularity],
    )

    const collection = useEntityCollection(
        purchaseOrderEntity,
        { rows: orders, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch, isFiltered: query.search.isFiltered },
        {
            pagination: groupBy ? { mode: "none" } : { mode: "server", state: pageState, onChange: setPageState },
            sorting: query.sorting,
            groupBy,
            serverGroups: grouped.groups,
        },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                selection="panel"
                selectedId={sheet.selectedId ?? null}
                onOpen={(order) => sheet.toggle(order.id, order)}
                actions={(order) => <Suspense fallback={null}><DocumentRowActions id={order.id} kind="purchase-order" onOpen={sheet.toggle} /></Suspense>}
                view={view}
                onViewChange={onViewChange}
                analytics={analyticsUi}
                query={{ ...query, facets }}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={purchaseOrderViews.table}
                    card={purchaseOrderViews.card}
                    emptyTitle="Aún no hay órdenes de compra"
                    emptyDescription="Crea una orden de compra para registrar tus adquisiciones a proveedores."
                    emptyAction={createAction}
                    onResetFilters={query.search.clearAll}
                />
                <Collection.Analytics>
                    {isAnalyticsError ? (
                        <EmptyState
                            icon={AlertTriangle}
                            context="generic"
                            title="No pudimos cargar la analítica"
                            description="Revisa tu conexión e intenta nuevamente."
                            action={<Button variant="outline" size="sm" onClick={() => void refetchAnalytics()}>Reintentar</Button>}
                        />
                    ) : (
                        // Zeros under a shimmer while loading: never shown as real figures.
                        <SkeletonShell isLoading={isLoadingAnalytics} ariaLabel="Cargando analítica" className="flex min-h-0 flex-1 flex-col">
                            <AnalyticsPanelContent {...analyticsScreen} />
                        </SkeletonShell>
                    )}
                </Collection.Analytics>
            </Collection.Root>
        </div>
    )
}

function PurchaseNoteCollection() {
    // Abrir una fila es su pestaña (ADR-0152); la fila activa la marca el proveedor (ADR-0168).
    const { openEntity } = useGlobalModals()
    const sheet = { selectedId: useActiveEntityId("billing.invoice"), toggle: (id: number, data?: unknown) => openEntity("billing.invoice", id, data) }
    const query = useCollectionQuery(purchaseNoteEntity)
    const { search, groupBy, groupKey } = query
    const filters = query.params
    const [pageState, setPageState] = useServerPage([filters, groupBy], DEFAULT_PAGE)
    const { view, onViewChange } = useCollectionViewMode("billing.invoice", "card")

    // Grouping by a field with a server key groups the whole result (`groups/`, ADR-0158 §7).
    const grouped = usePurchaseNoteGroups({ groupKey, params: filters })
    const list = usePurchasingNotes({
        filters,
        page: pageState.pageIndex + 1,
        page_size: pageState.pageSize,
        enabled: groupKey === null,
    })
    const { page, notes } = list
    const { isLoading, isRefetching, isError, refetch } = groupKey ? grouped : list

    const collection = useEntityCollection(
        purchaseNoteEntity,
        { rows: notes, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        {
            pagination: groupBy ? { mode: "none" } : { mode: "server", state: pageState, onChange: setPageState },
            // No `sorting`: with server pagination the core disables sorting (invoices have no server ordering yet).
            groupBy,
            serverGroups: grouped.groups,
        },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                selection="panel"
                selectedId={sheet.selectedId ?? null}
                onOpen={(note) => sheet.toggle(note.id, note)}
                actions={(note) => <Suspense fallback={null}><DocumentRowActions id={note.id} kind="invoice" onOpen={sheet.toggle} /></Suspense>}
                view={view}
                onViewChange={onViewChange}
            >
                <Collection.Toolbar />
                <Collection.View
                    table={purchaseNoteViews.table}
                    card={purchaseNoteViews.card}
                    emptyTitle="Aún no hay notas de compra"
                    emptyDescription="Las notas asociadas a tus documentos de compra aparecerán aquí."
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>
        </div>
    )
}
