"use client"

import { EntityPanelTab } from "@/components/providers"
import { showApiError } from "@/lib/errors"
import type React from "react";
import { useMemo } from "react"

import { Archive, ArchiveRestore } from "lucide-react"
import { toast } from "sonner"
import { ActionConfirmModal, type BulkAction } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { warehouseActions } from "@/features/inventory/warehouseActions"
import { useWarehouseRecordActions } from "@/features/inventory/hooks/useWarehouseRecordActions"
import { useRecordActions } from "@/features/_shared"
import { useWarehouses, type Warehouse } from "@/features/inventory/hooks/useWarehouses"
import { warehouseEntity, warehouseViews } from "../entity-view/warehouse.entity"
import { WarehouseDrawer } from "./WarehouseDrawer"

interface WarehouseClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function WarehouseClientView({ externalOpen, onExternalOpenChange, createAction }: WarehouseClientViewProps) {
    const { warehouses, isLoading, isError, refetch, archiveWarehouse } = useWarehouses()
    const query = useCollectionQuery(warehouseEntity, { sorting: "client" })
    const { search } = query
    const { filterFn } = search
    const { view, onViewChange } = useCollectionViewMode("inventory.warehouse")
    const rows = useMemo(() => filterFn(warehouses), [filterFn, warehouses])
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        warehouseEntity,
        { rows, isLoading, error: isError && warehouses.length === 0, refetch, isFiltered: search.isFiltered },
        { sorting: query.sorting, rowTone: (r) => (r.is_active ? null : "muted") },
    )


    const bulkArchiveConfirm = useConfirmAction<Warehouse[]>(async (items) => {
        const isArchiving = items.every(w => w.is_active)
        try {
            await Promise.all(items.map(w => archiveWarehouse({ id: w.id, is_active: !isArchiving })))
            toast.success(`${items.length} bodegas ${isArchiving ? "archivadas" : "restauradas"}`)
        } catch (error) {
            showApiError(error, `Error al ${isArchiving ? "archivar" : "restaurar"} las bodegas`)
            throw error
        }
   })

    // T-106: clearSelection viene directamente del hook — no re-declarar localmente (ADR-0020)
    const panel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })

    const recordActions = useWarehouseRecordActions()
    const rowActions = useRecordActions(warehouseActions, recordActions.ctx, "inventory.warehouse")

    const bulkActions = useMemo<BulkAction<Warehouse>[]>(() => [
        {
            key: "restore",
            label: "Restaurar",
            icon: ArchiveRestore,
            intent: "success",
            hidden: (items) => items.length === 0 || !items.every(w => !w.is_active),
            onClick: async (items) => bulkArchiveConfirm.requestConfirm(items),
        },
        {
            key: "archive",
            label: "Archivar",
            icon: Archive,
            intent: "destructive",
            hidden: (items) => items.length === 0 || !items.every(w => w.is_active),
            onClick: async (items) => bulkArchiveConfirm.requestConfirm(items),
        },
    ], [bulkArchiveConfirm])

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                selection="bulk"
                view={view}
                onViewChange={onViewChange}
                actions={rowActions.forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={warehouseViews.table}
                    card={warehouseViews.card}
                    emptyTitle="Aún no hay bodegas"
                    emptyDescription="Crea una bodega para gestionar ubicaciones y existencias de inventario."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
                <Collection.BulkBar actions={bulkActions} />
            </Collection.Root>

            <EntityPanelTab label="inventory.warehouse" {...panel.tab}>
                {(open) => (
                    <WarehouseDrawer
                        onSuccess={refetch}
                        open={open}
                        onOpenChange={(open) => { if (!open) panel.close() }}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}

            <ActionConfirmModal
                open={bulkArchiveConfirm.isOpen}
                onOpenChange={(open) => { if (!open) bulkArchiveConfirm.cancel() }}
                onConfirm={bulkArchiveConfirm.confirm}
                title={bulkArchiveConfirm.payload?.every(w => w.is_active) ? "Archivar Bodegas" : "Restaurar Bodegas"}
                description={`¿Está seguro de que desea ${bulkArchiveConfirm.payload?.every(w => w.is_active) ? "archivar" : "restaurar"} ${bulkArchiveConfirm.payload?.length ?? 0} bodegas?`}
                variant={bulkArchiveConfirm.payload?.every(w => w.is_active) ? "warning" : "default"}
                confirmText={bulkArchiveConfirm.payload?.every(w => w.is_active) ? "Archivar" : "Restaurar"}
            />
        </div>
    )
}
