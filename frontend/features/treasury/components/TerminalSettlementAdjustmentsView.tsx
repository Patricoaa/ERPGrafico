"use client"

import { useMemo } from "react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection, useServerPage } from "@/components/entity-view"
import { useTerminalSettlementAdjustments } from "../hooks/useTerminalSettlements"
import { useTerminalProviders } from "../hooks/useTerminalProviders"
import { useTerminalSettlementAdjustmentRecordActions } from "../hooks/useTerminalSettlementAdjustmentRecordActions"
import { terminalSettlementAdjustmentActions } from "../terminalSettlementAdjustmentActions"
import {
    terminalSettlementAdjustmentEntity, terminalSettlementAdjustmentViews,
} from "../entity-view/terminalSettlementAdjustment.entity"
import type {
    TerminalSettlementAdjustmentFilters, TerminalSettlementAdjustmentKind, TerminalSettlementAdjustmentStatus,
} from "../types"

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 50 }

const STATUSES: readonly TerminalSettlementAdjustmentStatus[] = ["OPEN", "RESOLVED", "DISMISSED"]
const KINDS: readonly TerminalSettlementAdjustmentKind[] = ["LATE_PAYOUT", "REVERSED_SALE"]

const isStatus = (v: string | undefined): v is TerminalSettlementAdjustmentStatus => STATUSES.some((s) => s === v)
const isKind = (v: string | undefined): v is TerminalSettlementAdjustmentKind => KINDS.some((k) => k === v)
const toId = (v: string | undefined): number | undefined => {
    const n = Number(v)
    return v && Number.isInteger(n) && n >= 0 ? n : undefined
}

/** URL search params → typed API filters. */
function toAdjustmentFilters(params: Record<string, string>): TerminalSettlementAdjustmentFilters {
    return {
        provider: toId(params.provider),
        status: isStatus(params.status) ? params.status : undefined,
        kind: isKind(params.kind) ? params.kind : undefined,
        ordering: params.ordering || undefined,
    }
}

/** Mesa de ajustes de abonos (ADR-0224, fase 3): incidencias que abre el recálculo de abonos. */
export function TerminalSettlementAdjustmentsView() {
    const { providers } = useTerminalProviders()
    const providerOptions = useMemo(
        () => providers.map((p) => ({ label: p.name, value: String(p.id) })),
        [providers],
    )
    const query = useCollectionQuery(terminalSettlementAdjustmentEntity, { filterOptions: { provider: providerOptions } })
    const { search } = query
    const filters = useMemo(() => toAdjustmentFilters(query.params), [query.params])
    const { view, onViewChange } = useCollectionViewMode("treasury.terminalsettlementadjustment")
    const recordActions = useTerminalSettlementAdjustmentRecordActions()
    const rowActions = useMemo(() => terminalSettlementAdjustmentActions.forCollection(recordActions.ctx), [recordActions.ctx])

    const [pageState, setPageState] = useServerPage([filters], DEFAULT_PAGE)
    const { page, adjustments, isLoading, isRefetching, isError, refetch } = useTerminalSettlementAdjustments({
        ...filters,
        page: pageState.pageIndex + 1,
        page_size: pageState.pageSize,
    })

    const collection = useEntityCollection(
        terminalSettlementAdjustmentEntity,
        { rows: adjustments, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        {
            pagination: { mode: "server", state: pageState, onChange: setPageState },
            sorting: query.sorting,
            rowTone: (a) => (a.status === "OPEN" ? "attention" : a.status === "DISMISSED" ? "muted" : null),
        },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root collection={collection} query={query} selection="bulk" view={view} onViewChange={onViewChange} actions={rowActions}>
                <Collection.Toolbar />
                <Collection.View
                    table={terminalSettlementAdjustmentViews.table}
                    card={terminalSettlementAdjustmentViews.card}
                    emptyTitle="Sin ajustes"
                    emptyDescription="Aquí aparecen los pagos que TUU informa después de confirmar un abono y las ventas anuladas tras abonarse."
                    onResetFilters={search.clearAll}
                />
                <Collection.BulkBar actions={recordActions.bulkActions} />
            </Collection.Root>
            {recordActions.dialogs}
        </div>
    )
}

export default TerminalSettlementAdjustmentsView
