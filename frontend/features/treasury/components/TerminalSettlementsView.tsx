"use client"

import { useMemo, useState } from "react"
import { FileSpreadsheet, HandCoins } from "lucide-react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection, useServerPage } from "@/components/entity-view"
import { Can } from "@/components/auth"
import { ToolbarCreateButton } from "@/components/shared"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useTerminalSettlements } from "../hooks/useTerminalSettlements"
import { useTerminalProviders } from "../hooks/useTerminalProviders"
import { useTerminalSettlementRecordActions } from "../hooks/useTerminalSettlementRecordActions"
import { terminalSettlementActions } from "../terminalSettlementActions"
import { terminalSettlementEntity, terminalSettlementViews } from "../entity-view/terminalSettlement.entity"
import type { TerminalSettlementFilters, TerminalSettlementSource, TerminalSettlementStatus } from "../types"
import { CommissionInvoiceModal } from "./CommissionInvoiceModal"
import { ManualTerminalSettlementModal } from "./ManualTerminalSettlementModal"

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 50 }

const STATUSES: readonly TerminalSettlementStatus[] = ["DRAFT", "CONFIRMED", "CANCELLED"]
const SOURCES: readonly TerminalSettlementSource[] = ["AUTO", "MANUAL"]

const isStatus = (v: string | undefined): v is TerminalSettlementStatus => STATUSES.some((s) => s === v)
const isSource = (v: string | undefined): v is TerminalSettlementSource => SOURCES.some((s) => s === v)
const toId = (v: string | undefined): number | undefined => {
    const n = Number(v)
    return v && Number.isInteger(n) && n >= 0 ? n : undefined
}

/** URL search params → typed API filters. */
function toSettlementFilters(params: Record<string, string>): TerminalSettlementFilters {
    return {
        date_from: params.date_from || undefined,
        date_to: params.date_to || undefined,
        provider: toId(params.provider),
        status: isStatus(params.status) ? params.status : undefined,
        source: isSource(params.source) ? params.source : undefined,
        ordering: params.ordering || undefined,
    }
}

/** Abonos del terminal (ADR-0224): los arma el sistema tras cada importación; se confirman contra el banco. */
export function TerminalSettlementsView() {
    const [manualOpen, setManualOpen] = useState(false)
    const [invoiceOpen, setInvoiceOpen] = useState(false)
    const { openEntity } = useGlobalModalActions()
    const recordActions = useTerminalSettlementRecordActions()
    const rowActions = useMemo(() => terminalSettlementActions.forCollection(recordActions.ctx), [recordActions.ctx])

    const { providers } = useTerminalProviders()
    const providerOptions = useMemo(
        () => providers.map((p) => ({ label: p.name, value: String(p.id) })),
        [providers],
    )
    const query = useCollectionQuery(terminalSettlementEntity, { filterOptions: { provider: providerOptions } })
    const { search } = query
    const filters = useMemo(() => toSettlementFilters(query.params), [query.params])
    const { view, onViewChange } = useCollectionViewMode("treasury.terminalsettlement")

    const [pageState, setPageState] = useServerPage([filters], DEFAULT_PAGE)
    const { page, settlements, isLoading, isRefetching, isError, refetch } = useTerminalSettlements({
        ...filters,
        page: pageState.pageIndex + 1,
        page_size: pageState.pageSize,
    })

    const collection = useEntityCollection(
        terminalSettlementEntity,
        { rows: settlements, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        {
            pagination: { mode: "server", state: pageState, onChange: setPageState },
            sorting: query.sorting,
            rowTone: (s) => (s.status === "CANCELLED" ? "muted" : s.status === "DRAFT" && s.is_complete ? "attention" : null),
        },
    )

    const manualAction = (
        <Can permission="treasury.add_terminalsettlement">
            <ToolbarCreateButton label="Abono manual" icon={HandCoins} onClick={() => setManualOpen(true)} />
        </Can>
    )
    const toolbarActions = (
        <div className="flex items-center gap-2">
            <Can permission="billing.add_invoice">
                <ToolbarCreateButton label="Facturar mes" icon={FileSpreadsheet} onClick={() => setInvoiceOpen(true)} />
            </Can>
            {manualAction}
        </div>
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root collection={collection} query={query} selection="bulk" view={view} onViewChange={onViewChange} actions={rowActions}>
                <Collection.Toolbar action={toolbarActions} />
                <Collection.View
                    table={terminalSettlementViews.table}
                    card={terminalSettlementViews.card}
                    emptyTitle="Aún no hay abonos"
                    emptyDescription="Se arman solos tras importar las ventas de TUU. Para un depósito que TUU no informó, registre un abono manual."
                    emptyAction={manualAction}
                    onResetFilters={search.clearAll}
                />
                <Collection.BulkBar actions={recordActions.bulkActions} />
            </Collection.Root>
            {recordActions.dialogs}

            <ManualTerminalSettlementModal
                open={manualOpen}
                onOpenChange={setManualOpen}
                onCreated={(id) => openEntity("treasury.terminalsettlement", id)}
            />
            <CommissionInvoiceModal open={invoiceOpen} onOpenChange={setInvoiceOpen} />
        </div>
    )
}

export default TerminalSettlementsView
