"use client"

import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { showApiError } from "@/lib/errors"

import type React from "react";
import { useCallback, useMemo } from "react"
import { Archive, ArchiveRestore } from "lucide-react"

import { toast } from "sonner"
import { ActionConfirmModal, type BulkAction } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useAttributes, type Attribute } from "@/features/inventory/hooks/useAttributes"
import { attributeEntity, attributeViews } from "../entity-view/attribute.entity"
import { attributeActions } from "./attributeActions"
import { useAttributeRecordActions } from "@/features/inventory/hooks/useAttributeRecordActions"
import { useRecordActions } from "@/features/_shared"
import { AttributeValuesProvider } from "./AttributeValuesSummary"
import { AttributeDrawer } from "./AttributeDrawer"

interface AttributesClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function AttributesClientView({ externalOpen, onExternalOpenChange, createAction }: AttributesClientViewProps) {
    const query = useCollectionQuery(attributeEntity, { sorting: "client" })
    const { search } = query
    const {
        attributes,
        isLoading,
        isError,
        refetch,
        archiveAttribute,
        deleteAttributeValue,
    } = useAttributes({ filters: search.filters })
    const { view, onViewChange } = useCollectionViewMode("inventory.attribute")
    const collection = useEntityCollection(
        attributeEntity,
        { rows: attributes, isLoading, error: isError, refetch, isFiltered: search.isFiltered },
        { rowTone: (r) => (r.is_active ? null : "muted"), sorting: query.sorting, groupBy: query.groupBy, pagination: query.groupBy ? { mode: "none" } : { mode: "client" } },
    )

    const panel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })
    const { openEntity } = useGlobalModals()


    const deleteValueConfirm = useConfirmAction<number>(async (id) => {
        try {
            await deleteAttributeValue(id)
            toast.success("Valor eliminado")
        } catch (error) {
            showApiError(error, "Error al eliminar valor")
        }
   })

    const handleDeleteValue = useCallback((id: number) => deleteValueConfirm.requestConfirm(id), [deleteValueConfirm])

    const recordActions = useAttributeRecordActions()
    const rowActions = useRecordActions(attributeActions, recordActions.ctx, "inventory.attribute")

    const bulkArchiveConfirm = useConfirmAction<Attribute[]>(async (items) => {
        const isArchiving = items.every(a => a.is_active)
        try {
            await Promise.all(items.map(a => archiveAttribute({ id: a.id, is_active: !isArchiving })))
            toast.success(`${items.length} atributos ${isArchiving ? "archivados" : "restaurados"}`)
        } catch (error) {
            showApiError(error, `Error al ${isArchiving ? "archivar" : "restaurar"} los atributos`)
            throw error
        }
   })

    const bulkActions = useMemo<BulkAction<Attribute>[]>(() => [
        {
            key: "restore",
            label: "Restaurar",
            icon: ArchiveRestore,
            intent: "success",
            hidden: (items) => items.length === 0 || !items.every(a => !a.is_active),
            onClick: async (items) => bulkArchiveConfirm.requestConfirm(items),
        },
        {
            key: "archive",
            label: "Archivar",
            icon: Archive,
            intent: "destructive",
            hidden: (items) => items.length === 0 || !items.every(a => a.is_active),
            onClick: async (items) => bulkArchiveConfirm.requestConfirm(items),
        },
    ], [bulkArchiveConfirm])

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <AttributeValuesProvider
                value={{
                    onDeleteValue: (valueId) => handleDeleteValue(valueId),
                    onAddValue: (attributeId) => openEntity("inventory.attribute", attributeId),
                }}
            >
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
                        table={attributeViews.table}
                        card={attributeViews.card}
                        emptyTitle="Aún no hay atributos"
                        emptyDescription="Crea atributos (color, talla…) para generar variantes de producto."
                        emptyAction={createAction}
                        onResetFilters={search.clearAll}
                    />
                    <Collection.BulkBar actions={bulkActions} />
                </Collection.Root>
            </AttributeValuesProvider>

            <EntityPanelTab label="inventory.attribute" {...panel.tab}>
                {(open) => (
                    <AttributeDrawer
                        onSuccess={() => { void refetch() }}
                        open={open}
                        onOpenChange={(open) => { if (!open) panel.close() }}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}

            <ActionConfirmModal
                open={deleteValueConfirm.isOpen}
                onOpenChange={(open) => { if (!open) deleteValueConfirm.cancel() }}
                onConfirm={deleteValueConfirm.confirm}
                title="Eliminar Valor de Atributo"
                description="¿Seguro que deseas eliminar este valor?"
                variant="destructive"
            />

            <ActionConfirmModal
                open={bulkArchiveConfirm.isOpen}
                onOpenChange={(open) => { if (!open) bulkArchiveConfirm.cancel() }}
                onConfirm={bulkArchiveConfirm.confirm}
                title={bulkArchiveConfirm.payload?.every(a => a.is_active) ? "Archivar Atributos" : "Restaurar Atributos"}
                description={`¿Está seguro de que desea ${bulkArchiveConfirm.payload?.every(a => a.is_active) ? "archivar" : "restaurar"} ${bulkArchiveConfirm.payload?.length ?? 0} atributos?`}
                variant={bulkArchiveConfirm.payload?.every(a => a.is_active) ? "warning" : "default"}
                confirmText={bulkArchiveConfirm.payload?.every(a => a.is_active) ? "Archivar" : "Restaurar"}
            />
        </div>
    )
}
