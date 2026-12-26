"use client"

import type React from "react";
import { lazy, Suspense } from "react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection, useServerPage } from "@/components/entity-view"
import { useActiveEntityId, useGlobalModals } from "@/components/providers"
import { usePurchaseInvoices } from "@/features/billing/hooks/usePurchaseInvoices"
import { useInvoiceGroups } from "@/features/billing/hooks/useInvoiceGroups"
import { type InvoiceFilters } from "@/features/billing/types"
import { purchaseInvoiceEntity, purchaseInvoiceViews } from "../entity-view/purchaseInvoice.entity"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const DocumentRowActions = lazy(() =>
    import("@/features/orders").then((m) => ({ default: m.DocumentRowActions })),
)

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 20 }

interface Props {
    createAction?: React.ReactNode
}

export function PurchaseInvoicesClientView({ createAction }: Props) {
    const query = useCollectionQuery(purchaseInvoiceEntity)
    const { search, groupBy, groupKey } = query

    // ?selected abre la ficha documental de la factura de compra (ADR-0083)
    // Abrir una fila es su pestaña (ADR-0152); la fila activa la marca el proveedor (ADR-0168).
    const { openEntity } = useGlobalModals()
    const sheet = { selectedId: useActiveEntityId("billing.invoice"), toggle: (id: number, data?: unknown) => openEntity("billing.invoice", id, data) }
    const { view, onViewChange } = useCollectionViewMode("billing.invoice", "table")

    const filters = { ...query.params } as InvoiceFilters
    const [pageState, setPageState] = useServerPage([filters, groupBy], DEFAULT_PAGE)

    // Grouping by a field with a server key groups the whole result (`groups/`, ADR-0158 §7).
    const grouped = useInvoiceGroups({ groupKey, params: query.params, mode: "purchase" })
    const list = usePurchaseInvoices({
        filters: {
            ...filters,
            page: pageState.pageIndex + 1,
            page_size: pageState.pageSize,
        },
        enabled: groupKey === null,
    })
    const { page, invoices: documents } = list
    const { isLoading, isRefetching, isError, refetch: fetchDocuments } = groupKey ? grouped : list

    const collection = useEntityCollection(
        purchaseInvoiceEntity,
        { rows: documents, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch: fetchDocuments, isFiltered: search.isFiltered },
        { pagination: groupBy ? { mode: "none" } : { mode: "server", state: pageState, onChange: setPageState }, sorting: query.sorting, groupBy, serverGroups: grouped.groups },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                selection="panel"
                selectedId={sheet.selectedId ?? null}
                onOpen={(doc) => sheet.toggle(doc.id, doc)}
                view={view}
                onViewChange={onViewChange}
                actions={(inv) => <Suspense fallback={null}><DocumentRowActions id={inv.id} kind="invoice" onOpen={sheet.toggle} /></Suspense>}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={purchaseInvoiceViews.table}
                    card={purchaseInvoiceViews.card}
                    emptyTitle="Aún no hay documentos de compra"
                    emptyDescription="Los documentos de compra registrados aparecerán aquí."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>
        </div>
    )
}
