"use client"

import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { useMemo } from "react"
import { useSearchParams, usePathname, useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { Button } from "@/components/ui/button"
import { usePosTerminals } from "../hooks/usePosTerminals"
import { useRecordActions } from "@/features/_shared"
import { posTerminalActions } from "../posTerminalActions"
import { usePosTerminalRecordActions } from "../hooks/usePosTerminalRecordActions"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { posTerminalEntity, posTerminalViews } from "../entity-view/posTerminal.entity"
import { PosTerminalDrawer } from "./PosTerminalDrawer"

interface PosTerminalClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function PosTerminalClientView({ externalOpen, onExternalOpenChange, createAction }: PosTerminalClientViewProps) {
    const { terminals, refetch, isLoading, isError } = usePosTerminals()
    const query = useCollectionQuery(posTerminalEntity, { sorting: "client" })
    const { status, search: text } = query.search.filters
    const searchParams = useSearchParams()
    const pathname = usePathname()
    const router = useRouter()

    // Cada terminal abre su ficha en una pestaña propia (ADR-0152); esta pestaña de página solo crea.
    const panel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })
    const { openEntity } = useGlobalModals()

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = usePosTerminalRecordActions()
    const { forCollection } = useRecordActions(posTerminalActions, recordActions.ctx, "treasury.posterminal")

    // The management list returns every terminal, archived included: status and free text filter here.
    const filteredTerminals = useMemo(() => {
        const needle = text?.trim().toLowerCase()
        return terminals.filter((t) => {
            if (status && (status === "ACTIVE") !== t.is_active) return false
            if (!needle) return true
            return [t.name, t.code, t.location].some((value) => value?.toLowerCase().includes(needle))
        })
    }, [terminals, status, text])

    const { view, onViewChange } = useCollectionViewMode("treasury.terminal")
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        posTerminalEntity,
        { rows: filteredTerminals, isLoading, error: isError && terminals.length === 0, refetch, isFiltered: query.search.isFiltered },
        { rowTone: (r) => (r.is_active ? null : "muted"), pagination: { mode: "client", pageSize: 20 }, sorting: query.sorting },
    )
    const toolbarAction = createAction || (
        <Button onClick={() => {
            const params = new URLSearchParams(searchParams.toString())
            params.set("modal", "new")
            router.replace(`${pathname}?${params.toString()}`, { scroll: false })
        }} className="h-control-md">
            <Plus className="mr-2 h-4 w-4" /> Crear Punto de Venta
        </Button>
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                view={view}
                onViewChange={onViewChange}
                onOpen={(terminal) => openEntity("treasury.posterminal", terminal.id, terminal)}
                actions={forCollection}
                query={query}
            >
                <Collection.Toolbar action={toolbarAction} />
                <Collection.View
                    table={posTerminalViews.table}
                    card={posTerminalViews.card}
                    emptyAction={toolbarAction}
                    onResetFilters={query.search.clearAll}
                />
            </Collection.Root>

            <EntityPanelTab label="treasury.terminal" {...panel.tab}>
                {(open) => (
                    <PosTerminalDrawer
                        open={open}
                        onOpenChange={(open: boolean) => {
                            if (!open) panel.close()
                        }}
                        terminal={null}
                        onSuccess={() => { panel.close(); refetch() }}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}
        </div>
    )
}

export default PosTerminalClientView
