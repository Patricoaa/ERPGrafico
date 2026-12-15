"use client"

import { useState } from "react"
import { Collection, useEntityCollection, useServerPage } from "@/components/entity-view"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useRcvImportDocuments } from "../../hooks/useRcvImports"
import {
    RCV_IMPORT_DOCUMENT_OUTCOME_LABELS,
    rcvImportDocumentEntity,
    rcvImportDocumentViews,
} from "../../entity-view/rcvImportDocument.entity"
import type { RcvImportDetail, RcvImportDocumentOutcome } from "../../types/rcv"

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 20 }
const ALL = "ALL"
const OUTCOMES = Object.keys(RCV_IMPORT_DOCUMENT_OUTCOME_LABELS) as RcvImportDocumentOutcome[]

/** Pestaña «Detalle» de una importación: cada documento que trajo y qué pasó con él. */
export function RcvImportDocumentsView({ rcvImport }: { rcvImport: RcvImportDetail }) {
    const [outcome, setOutcome] = useState<RcvImportDocumentOutcome | undefined>(undefined)
    const [pageState, setPageState] = useServerPage([outcome], DEFAULT_PAGE)
    const running = rcvImport.status === "QUEUED" || rcvImport.status === "RUNNING"
    const { page, documents, isLoading, isRefetching, isError, refetch } = useRcvImportDocuments(
        rcvImport.id,
        { outcome, page: pageState.pageIndex + 1, page_size: pageState.pageSize },
        running,
    )
    const collection = useEntityCollection(
        rcvImportDocumentEntity,
        { rows: documents, rowCount: page?.count, isLoading, isRefetching, error: isError, refetch, isFiltered: outcome !== undefined },
        { pagination: { mode: "server", state: pageState, onChange: setPageState } },
    )
    // Imports older than the per-document record received rows but have none to list.
    const unrecorded = !running && rcvImport.received_count > 0

    return (
        <div className="flex flex-col gap-3">
            <ToggleGroup
                type="single"
                variant="segmented"
                value={outcome ?? ALL}
                onValueChange={(next) => { if (next) setOutcome(next === ALL ? undefined : (next as RcvImportDocumentOutcome)) }}
                aria-label="Documentos a mostrar"
                className="self-start"
            >
                <ToggleGroupItem value={ALL} className="h-7 px-3 text-xs">Todos</ToggleGroupItem>
                {OUTCOMES.map((value) => (
                    <ToggleGroupItem key={value} value={value} className="h-7 px-3 text-xs">
                        {RCV_IMPORT_DOCUMENT_OUTCOME_LABELS[value]}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            <Collection.Root collection={collection} label="Documentos de la importación">
                <Collection.View
                    table={rcvImportDocumentViews.table}
                    empty="message"
                    emptyTitle={unrecorded ? "Sin registro por documento" : "Sin documentos"}
                    emptyDescription={
                        unrecorded
                            ? "Esta importación es anterior al registro de sus documentos."
                            : "La importación no trajo documentos."
                    }
                />
            </Collection.Root>
        </div>
    )
}
