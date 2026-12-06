"use client"

import { EntityPanelTab } from "@/components/providers"
import { useRecordActions } from "@/features/_shared"
import React, { useMemo } from "react"

import { ToolbarCreateButton } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { AbsenceDrawer } from "./AbsenceDrawer"
import { useAbsences } from "../hooks/useAbsences"
import { absenceActions } from "../absenceActions"
import { useEmployees } from "../hooks/useEmployees"
import { useAbsenceRecordActions } from "../hooks/useAbsenceRecordActions"
import type { Absence } from "@/types/hr"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { absenceEntity, absenceViews } from "../entity-view/absence.entity"

interface AbsenceClientViewProps {
    initialAbsences?: Absence[]
}


export function AbsenceClientView({ initialAbsences }: AbsenceClientViewProps) {
    const createAction = <ToolbarCreateButton label="Nueva Inasistencia" href="/hr/absences?modal=new" />
    const query = useCollectionQuery(absenceEntity, { sorting: "client" })
    const { search, groupBy } = query
    const { absences, isLoading: loading, isRefetching, isError, refetch: fetchAbsences } = useAbsences(query.params, initialAbsences)
    const { filterFn } = search
    const rows = useMemo(() => filterFn(absences), [filterFn, absences])
    const { view, onViewChange } = useCollectionViewMode("hr.absence")
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        absenceEntity,
        { rows, isLoading: loading, isRefetching, error: isError && absences.length === 0, refetch: fetchAbsences, isFiltered: search.isFiltered },
        // Groups span the whole list, not one page.
        { pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 20 }, groupBy, sorting: query.sorting },
    )
    const { employees } = useEmployees()

    const panel = useCreatePanelRoute()
    // Record actions: same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useAbsenceRecordActions()
    const rowActions = useRecordActions(absenceActions, recordActions.ctx, "hr.absence")

    return (
        <div className="flex-1 min-h-0 flex flex-col">

            <EntityPanelTab label="hr.absence" {...panel.tab}>
                {(open) => (
                    <AbsenceDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) panel.close() }}
                        absence={null}
                        employees={employees}
                        onSaved={() => { panel.close(); fetchAbsences() }}
                    />
                )}
            </EntityPanelTab>

            <Collection.Root
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                actions={rowActions.forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={absenceViews.table}
                    card={absenceViews.card}
                    emptyTitle="Aún no hay inasistencias"
                    emptyDescription="Las ausencias, permisos y licencias que registres aparecerán aquí."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>
            {recordActions.dialogs}
        </div>
    )
}
