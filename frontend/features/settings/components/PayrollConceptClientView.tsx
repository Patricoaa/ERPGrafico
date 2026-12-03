"use client"

import { useMemo, useState } from "react"
import { EntityPanelTab } from "@/components/providers"
import { ToolbarCreateButton } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { useHrSettings } from "@/features/hr"
import { useRecordActions } from "@/features/_shared"
import { payrollConceptEntity, payrollConceptViews } from "../entity-view/payrollConcept.entity"
import { payrollConceptActions } from "./payrollConceptActions"
import { usePayrollConceptRecordActions } from "../hooks/usePayrollConceptRecordActions"
import { PayrollConceptDrawer } from "./PayrollConceptDrawer"

/** Catálogo de conceptos de nómina (/hr/settings/concepts): tabla/tarjetas, buscador y drawer de mantenimiento. */
export function PayrollConceptClientView() {
    const { concepts, isLoading, refetch } = useHrSettings()
    const query = useCollectionQuery(payrollConceptEntity, { sorting: "client" })
    const { search, groupBy } = query
    const { filterFn } = search
    const rows = useMemo(() => filterFn(concepts), [filterFn, concepts])
    const { view, onViewChange } = useCollectionViewMode("hr.payrollconcept")
    const collection = useEntityCollection(
        payrollConceptEntity,
        { rows, isLoading, refetch, isFiltered: search.isFiltered },
        { pagination: { mode: "none" }, sorting: query.sorting, groupBy },
    )
    const [creating, setCreating] = useState(false)

    // Record actions: same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = usePayrollConceptRecordActions()
    const rowActions = useRecordActions(payrollConceptActions, recordActions.ctx, "hr.payrollconcept")
    const createAction = <ToolbarCreateButton label="Nuevo Concepto" onClick={() => setCreating(true)} />

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                label="Conceptos de nómina"
                view={view}
                onViewChange={onViewChange}
                onOpen={(concept) => recordActions.ctx.onEdit(concept)}
                actions={rowActions.forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={payrollConceptViews.table}
                    card={payrollConceptViews.card}
                    emptyTitle="Sin conceptos"
                    emptyDescription="Cree el primer concepto de nómina."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>

            <EntityPanelTab label="hr.payrollconcept" id={null} open={creating} onClose={() => setCreating(false)}>
                {(open) => (
                    <PayrollConceptDrawer open={open} onOpenChange={(o) => { if (!o) setCreating(false) }} concept={null} onSuccess={() => { setCreating(false); void refetch() }} />
                )}
            </EntityPanelTab>
            {recordActions.dialogs}
        </div>
    )
}
