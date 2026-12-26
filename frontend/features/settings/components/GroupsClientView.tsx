"use client"

import { EntityPanelTab } from "@/components/providers"
import { useEffect, useMemo, useState } from "react"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { GroupDrawer, groupActions, useGroupRecordActions } from "@/features/users"
import { useRecordActions } from "@/features/_shared"
import { useGroups } from "../hooks"
import { groupEntity, groupViews } from "../entity-view/group.entity"

interface GroupsClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function GroupsClientView({ externalOpen, onExternalOpenChange, createAction }: GroupsClientViewProps) {
    const { groups, loading, error, refetch, fetchGroups } = useGroups()
    const query = useCollectionQuery(groupEntity, { sorting: "client" })
    const { search } = query
    const { filterFn } = search
    const { view, onViewChange } = useCollectionViewMode("settings.group")
    const rows = useMemo(() => filterFn(groups), [filterFn, groups])
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        groupEntity,
        { rows, isLoading: loading, error: groups.length === 0 ? error : null, refetch, isFiltered: search.isFiltered },
        { sorting: query.sorting },
    )
    const [showCreateModal, setShowCreateModal] = useState(false)

    useEffect(() => {
        if (externalOpen) {
            requestAnimationFrame(() => {
                setShowCreateModal(true)
            })
        }
    }, [externalOpen])

    const closeCreate = () => {
        setShowCreateModal(false)
        onExternalOpenChange?.(false)
    }

    // Record actions: same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useGroupRecordActions()
    const rowActions = useRecordActions(groupActions, recordActions.ctx, "settings.group")

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                onOpen={(group) => recordActions.ctx.onEdit(group)}
                actions={rowActions.forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={groupViews.table}
                    card={groupViews.card}
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>

            <EntityPanelTab label="settings.group" id={null} open={showCreateModal} onClose={closeCreate}>
                {(open) => (
                    <GroupDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) closeCreate() }}
                        onSuccess={() => {
                            closeCreate()
                            fetchGroups()
                        }}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}
        </div>
    )
}
