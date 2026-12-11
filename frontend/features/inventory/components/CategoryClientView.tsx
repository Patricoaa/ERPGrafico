"use client"

import { EntityPanelTab } from "@/components/providers"
import { showApiError } from "@/lib/errors"
import type React from "react";
import { useMemo } from "react"

import { Archive, ArchiveRestore } from "lucide-react"
import { toast } from "sonner"
import { ActionConfirmModal, type BulkAction } from "@/components/shared"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { categoryActions } from "@/features/inventory/categoryActions"
import { useCategoryRecordActions } from "@/features/inventory/hooks/useCategoryRecordActions"
import { useRecordActions } from "@/features/_shared"
import { useCategories, type Category } from "@/features/inventory/hooks/useCategories"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { categoryEntity, categoryViews } from "../entity-view/category.entity"
import { CategoryDrawer } from "./CategoryDrawer"

interface CategoryClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function CategoryClientView({ externalOpen, onExternalOpenChange, createAction }: CategoryClientViewProps) {
    const { categories, isLoading, isRefetching, isError, refetch, archiveCategory } = useCategories()
    const query = useCollectionQuery(categoryEntity, { sorting: "client" })
    const { search } = query
    const { filterFn } = search
    const { view, onViewChange } = useCollectionViewMode("inventory.category")
    const rows = useMemo(() => filterFn(categories), [filterFn, categories])
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        categoryEntity,
        { rows, isLoading, isRefetching, error: isError && categories.length === 0, refetch, isFiltered: search.isFiltered },
        { rowTone: (r) => (r.is_active ? null : "muted"), sorting: query.sorting, groupBy: query.groupBy, pagination: query.groupBy ? { mode: "none" } : { mode: "client" } },
    )

    const panel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })


    const bulkArchiveConfirm = useConfirmAction<Category[]>(async (items) => {
        const isArchiving = items.every(c => c.is_active)
        try {
            await Promise.all(items.map(c => archiveCategory({ id: c.id, is_active: !isArchiving })))
            toast.success(`${items.length} categorías ${isArchiving ? "archivadas" : "restauradas"}`)
        } catch (error) {
            showApiError(error, `Error al ${isArchiving ? "archivar" : "restaurar"} las categorías`)
            throw error
        }
   })

    const recordActions = useCategoryRecordActions()
    const rowActions = useRecordActions(categoryActions, recordActions.ctx, "inventory.category")

    const bulkActions = useMemo<BulkAction<Category>[]>(() => [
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
                    table={categoryViews.table}
                    card={categoryViews.card}
                    emptyTitle="Aún no hay categorías"
                    emptyDescription="Crea categorías para organizar y clasificar tu catálogo de productos."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
                <Collection.BulkBar actions={bulkActions} />
            </Collection.Root>

            {/* Unified Modal — CategoryDrawer keeps rich selectors + audit for both create and edit */}
            <EntityPanelTab label="inventory.category" {...panel.tab}>
                {(open) => (
                    <CategoryDrawer
                        onSuccess={() => { void refetch() }}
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
                title={bulkArchiveConfirm.payload?.every(c => c.is_active) ? "Archivar Categorías" : "Restaurar Categorías"}
                variant={bulkArchiveConfirm.payload?.every(c => c.is_active) ? "warning" : "default"}
                confirmText={bulkArchiveConfirm.payload?.every(c => c.is_active) ? "Archivar" : "Restaurar"}
                description={`¿Está seguro de que desea ${bulkArchiveConfirm.payload?.every(c => c.is_active) ? "archivar" : "restaurar"} ${bulkArchiveConfirm.payload?.length ?? 0} categorías?`}
            />
        </div>
    )
}
