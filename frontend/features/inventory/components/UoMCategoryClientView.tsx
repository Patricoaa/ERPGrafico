"use client"

import { EntityPanelTab } from "@/components/providers"
import { showApiError } from "@/lib/errors"

import type React from "react";
import { useMemo } from "react"

import { Archive, ArchiveRestore } from "lucide-react"
import { toast } from "sonner"
import { ActionConfirmModal, type BulkAction } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { uomCategoryActions } from "@/features/inventory/uomCategoryActions"
import { useUoMCategoryRecordActions } from "@/features/inventory/hooks/useUoMCategoryRecordActions"
import { useRecordActions } from "@/features/_shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useUoMs, type UoMCategory } from "@/features/inventory/hooks/useUoMs"
import { uomCategoryEntity, uomCategoryViews } from "../entity-view/uomCategory.entity"
import { UoMCategoryDrawer } from "./UoMCategoryDrawer"

interface UoMCategoryClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function UoMCategoryClientView({ externalOpen, onExternalOpenChange, createAction }: UoMCategoryClientViewProps) {
    const { categories, isCategoriesLoading, categoriesError, refetchCategories, archiveUoMCategory } = useUoMs()
    const query = useCollectionQuery(uomCategoryEntity, { sorting: "client" })
    const { search } = query
    const { filterFn } = search
    const { view, onViewChange } = useCollectionViewMode("inventory.uomcategory")
    const rows = useMemo(() => filterFn(categories), [filterFn, categories])
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        uomCategoryEntity,
        { rows, isLoading: isCategoriesLoading, error: categories.length === 0 ? categoriesError : null, refetch: refetchCategories, isFiltered: search.isFiltered },
        { sorting: query.sorting, rowTone: (r) => (r.is_active ? null : "muted") },
    )

    const panel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })

    const handleSave = async (category?: UoMCategory) => {
        if (category) {
            panel.close()
            void refetchCategories()
        }
    }


    const bulkArchiveConfirm = useConfirmAction<UoMCategory[]>(async (items) => {
        const isArchiving = items.every(c => c.is_active)
        try {
            await Promise.all(items.map(c => archiveUoMCategory({ id: c.id, is_active: !isArchiving })))
            toast.success(`${items.length} categorías ${isArchiving ? "archivadas" : "restauradas"}`)
        } catch (error) {
            showApiError(error, `Error al ${isArchiving ? "archivar" : "restaurar"} las categorías`)
            throw error
        }
   })

    const recordActions = useUoMCategoryRecordActions()
    const rowActions = useRecordActions(uomCategoryActions, recordActions.ctx, "inventory.uomcategory")

    const bulkActions = useMemo<BulkAction<UoMCategory>[]>(() => [
        {
            key: "restore",
            label: "Restaurar",
            icon: ArchiveRestore,
            intent: "success",
            hidden: (items) => items.length === 0 || !items.every(c => !c.is_active),
            onClick: async (items) => bulkArchiveConfirm.requestConfirm(items),
        },
        {
            key: "archive",
            label: "Archivar",
            icon: Archive,
            intent: "destructive",
            hidden: (items) => items.length === 0 || !items.every(c => c.is_active),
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
                    table={uomCategoryViews.table}
                    card={uomCategoryViews.card}
                    emptyTitle="Aún no hay categorías de medida"
                    emptyDescription="Agrupa unidades de medida relacionadas (peso, longitud, volumen…)."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
                <Collection.BulkBar actions={bulkActions} />
            </Collection.Root>

            <EntityPanelTab label="inventory.uomcategory" {...panel.tab}>
                {(open) => (
                    <UoMCategoryDrawer
                        open={open}
                        onOpenChange={(open) => {
                            if (!open) panel.close()
                        }}
                        onSuccess={handleSave}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}

            <ActionConfirmModal
                open={bulkArchiveConfirm.isOpen}
                onOpenChange={(open) => { if (!open) bulkArchiveConfirm.cancel() }}
                onConfirm={bulkArchiveConfirm.confirm}
                title={bulkArchiveConfirm.payload?.every(c => c.is_active) ? "Archivar Categorías" : "Restaurar Categorías"}
                description={`¿Está seguro de que desea ${bulkArchiveConfirm.payload?.every(c => c.is_active) ? "archivar" : "restaurar"} ${bulkArchiveConfirm.payload?.length ?? 0} categorías de unidades?`}
                variant={bulkArchiveConfirm.payload?.every(c => c.is_active) ? "warning" : "default"}
                confirmText={bulkArchiveConfirm.payload?.every(c => c.is_active) ? "Archivar" : "Restaurar"}
            />
        </div>
    )
}
