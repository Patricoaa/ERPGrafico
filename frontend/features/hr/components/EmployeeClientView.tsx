"use client"

import { EntityPanelTab } from "@/components/providers"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import React from "react"
import { ToolbarCreateButton } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { EmployeeDrawer } from "./EmployeeDrawer"
import { useEmployees } from "../hooks/useEmployees"
import { useRecordActions } from "@/features/_shared"
import { employeeActions } from "@/features/hr/employeeActions"
import { useEmployeeRecordActions } from "../hooks/useEmployeeRecordActions"
import type { Employee } from "@/types/hr"
import { employeeEntity, employeeViews } from "../entity-view/employee.entity"

interface EmployeeClientViewProps {
    initialEmployees?: Employee[]
}


export function EmployeeClientView({ initialEmployees }: EmployeeClientViewProps) {
    const createAction = <ToolbarCreateButton label="Nuevo Empleado" href="/hr/employees?modal=new" />
    const query = useCollectionQuery(employeeEntity, { sorting: "client" })
    const { search, groupBy } = query
    const { employees, isLoading: loading, isRefetching, refetch: fetchEmployees, error } = useEmployees(query.params, initialEmployees)
    const { view, onViewChange } = useCollectionViewMode("hr.employee", "card")
    const collection = useEntityCollection(
        employeeEntity,
        { rows: employees, isLoading: loading, isRefetching, error, refetch: fetchEmployees, isFiltered: search.isFiltered },
        // Groups span the whole list, not one page.
        { rowTone: (r) => (r.is_active ? null : "muted"), pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 20 }, groupBy, sorting: query.sorting },
    )
    const panel = useCreatePanelRoute()

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useEmployeeRecordActions()
    const { forCollection } = useRecordActions(employeeActions, recordActions.ctx, "hr.employee")

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                actions={forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={employeeViews.table}
                    card={employeeViews.card}
                    emptyTitle="Aún no hay empleados"
                    emptyDescription="Registra a tu personal para gestionar nóminas, anticipos e inasistencias."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>
            <EntityPanelTab label="hr.employee" {...panel.tab}>
                {(open) => (
                    <EmployeeDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) panel.close() }}
                        employee={null}
                        onSaved={() => {
                            panel.close()
                            fetchEmployees()
                        }}
                    />
                )}
            </EntityPanelTab>
            {recordActions.dialogs}
        </div>
    )
}
