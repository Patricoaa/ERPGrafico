"use client"

import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { useRecordById } from "@/hooks/useRecordById"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import React from "react"
import { ActionConfirmModal } from "@/components/shared"

import { JournalEntryDrawer } from "./JournalEntryDrawer"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection, useServerPage } from "@/components/entity-view"
import { journalEntryActions, type JournalEntryActionsCtx } from './journalEntryRowActions'

import { useJournalEntries, usePostJournalEntry, useReverseJournalEntry, useDeleteJournalEntry, type JournalEntry } from "../hooks/useJournalEntries"
import { useJournalEntryGroups } from "../hooks/useJournalEntryGroups"
import { journalEntryEntity, journalEntryViews } from "../entity-view/journalEntry.entity"
import { useAccountingAccounts } from "../hooks/useAccounts"
import type { JournalEntryInitialData } from '@/types/forms'

interface EntriesClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

const DEFAULT_PAGE = { pageIndex: 0, pageSize: 20 }

export function EntriesClientView({ externalOpen, onExternalOpenChange, createAction }: EntriesClientViewProps) {
    const query = useCollectionQuery(journalEntryEntity)
    const { search, groupBy, groupKey, params } = query
    const [pageState, setPageState] = useServerPage([params, groupBy], DEFAULT_PAGE)
    const { view, onViewChange } = useCollectionViewMode("accounting.journalentry")

    // Grouping by a field with a server key groups the whole result (`groups/`, ADR-0158 §7).
    const grouped = useJournalEntryGroups({ groupKey, filters: params })
    const list = useJournalEntries({
        ...params,
        page: pageState.pageIndex + 1,
        page_size: pageState.pageSize,
    } as unknown as Parameters<typeof useJournalEntries>[0], groupKey === null)
    const { page, entries } = list
    const { isLoading, isRefetching, isError, refetch } = groupKey ? grouped : list

    const totalCount = page?.count ?? 0
    // Only the page grouping is bounded; server groups cover the whole result.


    const { accounts } = useAccountingAccounts({ filters: { is_leaf: true } })
    const { openEntity } = useGlobalModals()
    // ADR-0152: ver un asiento abre su propia pestaña; crear y editar son el panel de la página. Editar es una
    // acción, no un enlace (ADR-0168): estado de la página.
    const createPanel = useCreatePanelRoute({ external: { open: externalOpen, onOpenChange: onExternalOpenChange } })
    const [editId, setEditId] = React.useState<number | null>(null)
    const { record: editingEntry } = useRecordById<JournalEntry>('/accounting/entries', createPanel.open ? null : editId)
    const closeEditor = () => {
        setEditId(null)
        if (createPanel.open) createPanel.close()
    }
    const editorTab = {
        id: createPanel.open ? null : editId,
        open: createPanel.open || (editId !== null && !!editingEntry),
        onClose: closeEditor,
    }

    const { postEntry } = usePostJournalEntry()
    const { deleteEntry } = useDeleteJournalEntry()
    const { reverseEntry } = useReverseJournalEntry()

    const handlePost = async (id: number) => {
        await postEntry(id)
        refetch()
    }

    const [pendingConfirm, setPendingConfirm] = React.useState<{ type: "delete" | "reverse"; id: number } | null>(null)

    const handleDelete = async (id: number) => {
        await deleteEntry(id)
        refetch()
    }

    const handleReverse = async (id: number) => {
        await reverseEntry(id)
        refetch()
    }

    const journalEntryActionsCtx: JournalEntryActionsCtx = {
        onEdit: (id) => setEditId(id),
        onView: (id) => openEntity("accounting.journalentry", id),
        onPublish: (id) => handlePost(id),
        onDelete: (id) => setPendingConfirm({ type: "delete", id }),
        onReverse: (id) => setPendingConfirm({ type: "reverse", id }),
    }

    const collection = useEntityCollection(
        journalEntryEntity,
        { rows: entries, rowCount: totalCount, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        { pagination: groupBy ? { mode: "none" } : { mode: "server", state: pageState, onChange: setPageState }, sorting: query.sorting, groupBy, serverGroups: grouped.groups },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <ActionConfirmModal
                open={pendingConfirm?.type === "delete"}
                onOpenChange={(open) => { if (!open) setPendingConfirm(null) }}
                variant="destructive"
                title="Eliminar asiento"
                description="¿Está seguro de eliminar este asiento? Esta acción no se puede deshacer."
                confirmText="Eliminar"
                onConfirm={() => (pendingConfirm ? handleDelete(pendingConfirm.id) : undefined)}
            />
            <ActionConfirmModal
                open={pendingConfirm?.type === "reverse"}
                onOpenChange={(open) => { if (!open) setPendingConfirm(null) }}
                variant="warning"
                title="Reversar asiento"
                description="¿Está seguro de reversar este asiento? Se creará un asiento de reversión."
                confirmText="Reversar"
                onConfirm={() => (pendingConfirm ? handleReverse(pendingConfirm.id) : undefined)}
            />
            <div className="flex-1 min-h-0 flex flex-col">
                <Collection.Root
                    collection={collection}
                    query={query}
                    view={view}
                    onViewChange={onViewChange}
                    actions={journalEntryActions.forCollection(journalEntryActionsCtx)}
                >
                    <Collection.Toolbar action={createAction} />
                    <Collection.View
                        table={journalEntryViews.table}
                        card={journalEntryViews.card}
                        emptyTitle="Aún no hay asientos contables"
                        emptyDescription="Los asientos se registran al confirmar operaciones o puedes crear uno manualmente."
                        emptyAction={createAction}
                        onResetFilters={search.clearAll}
                    />
                </Collection.Root>

                <EntityPanelTab label="accounting.journalentry" {...editorTab}>
                    {(open) => (
                        <JournalEntryDrawer
                            accounts={accounts as unknown as Record<string, unknown>[]}
                            initialData={createPanel.open ? undefined : editingEntry as unknown as JournalEntryInitialData | undefined}
                            onSuccess={() => {
                                refetch()
                                closeEditor()
                            }}
                            open={open}
                            onOpenChange={(open) => { if (!open) closeEditor() }}
                        />
                    )}
                </EntityPanelTab>

            </div>
        </div>
    )
}
