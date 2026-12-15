"use client"

import { useState } from "react"
import { Collection, useEntityCollection, useServerPage } from "@/components/entity-view"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useTerminalSyncRunSales } from "../hooks/useTerminalSync"
import {
    TERMINAL_SYNC_RUN_SALE_OUTCOME_LABELS,
    terminalSyncRunSaleEntity,
    terminalSyncRunSaleViews,
} from "../entity-view/terminalSyncRunSale.entity"
import type { TerminalSyncRun, TerminalSyncRunSaleOutcome } from "../types"

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 20 }
const ALL = "ALL"
const OUTCOMES = Object.keys(TERMINAL_SYNC_RUN_SALE_OUTCOME_LABELS) as TerminalSyncRunSaleOutcome[]

/** Pestaña «Detalle» de una importación: cada venta que trajo y qué hizo con ella. */
export function TerminalSyncRunSalesView({ run }: { run: TerminalSyncRun }) {
    const [outcome, setOutcome] = useState<TerminalSyncRunSaleOutcome | undefined>(undefined)
    const [pageState, setPageState] = useServerPage([outcome], DEFAULT_PAGE)
    const running = run.status === "RUNNING"
    const { page, sales, isLoading, isRefetching, isError, refetch } = useTerminalSyncRunSales(
        run.id,
        { outcome, page: pageState.pageIndex + 1, page_size: pageState.pageSize },
        running,
    )
    const collection = useEntityCollection(
        terminalSyncRunSaleEntity,
        { rows: sales, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch, isFiltered: outcome !== undefined },
        { pagination: { mode: "server", state: pageState, onChange: setPageState } },
    )
    // Imports older than the per-sale record fetched rows but have none to list.
    const unrecorded = !running && run.fetched_count > 0

    return (
        <div className="flex flex-col gap-3">
            <ToggleGroup
                type="single"
                variant="segmented"
                value={outcome ?? ALL}
                onValueChange={(next) => { if (next) setOutcome(next === ALL ? undefined : (next as TerminalSyncRunSaleOutcome)) }}
                aria-label="Ventas a mostrar"
                className="self-start"
            >
                <ToggleGroupItem value={ALL} className="h-7 px-3 text-xs">Todas</ToggleGroupItem>
                {OUTCOMES.map((value) => (
                    <ToggleGroupItem key={value} value={value} className="h-7 px-3 text-xs">
                        {TERMINAL_SYNC_RUN_SALE_OUTCOME_LABELS[value]}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            <Collection.Root collection={collection} label="Ventas de la importación">
                <Collection.View
                    table={terminalSyncRunSaleViews.table}
                    empty="message"
                    emptyTitle={unrecorded ? "Sin registro por venta" : "Sin ventas"}
                    emptyDescription={
                        unrecorded
                            ? "Esta importación es anterior al registro de sus ventas."
                            : "La importación no trajo ventas."
                    }
                />
            </Collection.Root>
        </div>
    )
}
