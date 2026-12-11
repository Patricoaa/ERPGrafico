"use client"

import { EntityPanelTab } from "@/components/providers"
import { showApiError } from "@/lib/errors"

import type React from "react";
import { useMemo } from "react"

import { Archive, ArchiveRestore } from "lucide-react"
import { toast } from "sonner"
import { ActionConfirmModal, type BulkAction } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { uomActions } from "@/features/inventory/uomActions"
import { useUoMRecordActions } from "@/features/inventory/hooks/useUoMRecordActions"
import { useRecordActions } from "@/features/_shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useUoMs, type UoM } from "@/features/inventory/hooks/useUoMs"
import { uomEntity, uomViews } from "../entity-view/uom.entity"
import { UoMDrawer } from "./UoMDrawer"

interface UoMClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function UoMClientView({ externalOpen, onExternalOpenChange, createAction }: UoMClientViewProps) {
    const query = useCollectionQuery(uomEntity, { sorting: "client" })
    const { search } = query
    const { uoms, isLoading, isError, refetch, archiveUoM } = useUoMs(search.filters)
    const panel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })
    const { view, onViewChange } = useCollectionViewMode("inventory.uom")
    const collection = useEntityCollection(uomEntity, { rows: uoms, isLoading, error: isError, refetch, isFiltered: search.isFiltered }, { rowTone: (r) => (r.is_active ? null : "muted"), sorting: query.sorting, groupBy: query.groupBy, pagination: query.groupBy ? { mode: "none" } : { mode: "client" } })

    const bulkArchiveConfirm = useConfirmAction<UoM[]>(async (items) => {
        const isArchiving = items.every(u => u.is_active)
        try {
            await Promise.all(items.map(u => archiveUoM({ id: u.id, is_active: !isArchiving })))
            toast.success(`${items.length} unidades ${isArchiving ? "archivadas" : "restauradas"}`)
        } catch (error) {
            showApiError(error, `Error al ${isArchiving ? "archivar" : "restaurar"} las unidades`)
            throw error
        }
   })
    const recordActions = useUoMRecordActions()
    const rowActions = useRecordActions(uomActions, recordActions.ctx, "inventory.uom")

    const bulkActions = useMemo<BulkAction<UoM>[]>(() => [
        {
            key: "restore",
            label: "Restaurar",
            icon: ArchiveRestore,
            intent: "success",
            hidden: (items) => items.length === 0 || !items.every(u => !u.is_active),
            onClick: async (items) => bulkArchiveConfirm.requestConfirm(items),
        },
        {
            key: "archive",
            label: "Archivar",
            icon: Archive,
            intent: "destructive",
            hidden: (items) => items.length === 0 || !items.every(u => u.is_active),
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
                    table={uomViews.table}
                    card={uomViews.card}
                    emptyTitle="Aún no hay unidades de medida"
                    emptyDescription="Define unidades para medir, comprar y vender tus productos."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
                <Collection.BulkBar actions={bulkActions} />
            </Collection.Root>

            {/* Panel de creación de la página; editar abre la pestaña del registro (ADR-0152). */}
            <EntityPanelTab label="inventory.uom" {...panel.tab}>
                {(open) => (
                    <UoMDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) panel.close() }}
                        onSuccess={() => { refetch() }}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}

            <ActionConfirmModal
                open={bulkArchiveConfirm.isOpen}
                onOpenChange={(open) => { if (!open) bulkArchiveConfirm.cancel() }}
                onConfirm={bulkArchiveConfirm.confirm}
                title={bulkArchiveConfirm.payload?.every(u => u.is_active) ? "Archivar Unidades de Medida" : "Restaurar Unidades de Medida"}
                description={`¿Está seguro de que desea ${bulkArchiveConfirm.payload?.every(u => u.is_active) ? "archivar" : "restaurar"} ${bulkArchiveConfirm.payload?.length ?? 0} unidades de medida?`}
                variant={bulkArchiveConfirm.payload?.every(u => u.is_active) ? "warning" : "default"}
                confirmText={bulkArchiveConfirm.payload?.every(u => u.is_active) ? "Archivar" : "Restaurar"}
            />
        </div>
    )
}
