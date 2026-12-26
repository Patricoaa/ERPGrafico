"use client"

import React, { useState, useEffect, useMemo } from 'react'
import { ToolbarCreateButton, StaleDataBanner } from '@/components/shared'
import { useRecordActions } from '@/features/_shared'
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from '@/components/entity-view'
import { useCreditLines } from '../hooks/useCreditLines'
import { useCreditLineRecordActions } from '../hooks/useCreditLineRecordActions'
import { creditLineEntity, creditLineViews } from '../entity-view/creditLine.entity'
import { CreditLineDrawer } from './CreditLineDrawer'
import { creditLineActions } from './creditLineActions'
import type { CreditLine } from './types'
import type { TreasuryAccount } from '../types'
import { treasuryApi } from '../api/treasuryApi'

interface Props {
    bankId?: number
}

/** Search group keys → entity field ids (grouping uses the formatted cell text). */

export function CreditLinesClientView({ bankId }: Props) {
    const { data: creditLines, isLoading, isError, error, refetch } = useCreditLines({ bank_id: bankId })
    const [drawerOpen, setDrawerOpen] = useState(false)
    const [editingLine, setEditingLine] = useState<CreditLine | null>(null)
    const [bankCheckingAccounts, setBankCheckingAccounts] = useState<TreasuryAccount[]>([])

    const query = useCollectionQuery(creditLineEntity, { sorting: 'client' })
    const { search, groupBy } = query
    const { filterFn } = search
    const filteredData = useMemo(() => filterFn(creditLines ?? []), [filterFn, creditLines])
    const { view, onViewChange } = useCollectionViewMode('treasury.creditline')
    // Rows are filtered here: a failed refetch with cached data must read "no results", not "error".
    const collection = useEntityCollection(
        creditLineEntity,
        { rows: filteredData, isLoading, error: (creditLines ?? []).length === 0 ? error : null, refetch, isFiltered: search.isFiltered },
        { pagination: groupBy ? { mode: 'none' } : { mode: 'client' }, groupBy, sorting: query.sorting },
    )

    useEffect(() => {
        if (bankId && !editingLine) {
            treasuryApi.getAccounts({ account_type: 'CHECKING', bank_id: bankId }).then(setBankCheckingAccounts).catch(() => {})
        }
    }, [bankId, editingLine])

    const handleNewLine = () => {
        setEditingLine(null)
        setDrawerOpen(true)
    }

    // Record actions: same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useCreditLineRecordActions({
        onEdit: (line) => {
            setEditingLine((creditLines ?? []).find((l) => l.id === line.id) ?? null)
            setDrawerOpen(true)
        },
    })
    const rowActions = useRecordActions(creditLineActions, recordActions.ctx, 'treasury.creditline')
    const createAction = <ToolbarCreateButton label="Nueva Línea" onClick={handleNewLine} />

    return (
        <div className="space-y-4">
            {/* Without rows the collection shows its own error state; with cached rows they stay, flagged as stale. */}
            {isError && (creditLines?.length ?? 0) > 0 && <StaleDataBanner className="mx-4 mt-2" />}
            <Collection.Root
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                onOpen={(line) => recordActions.ctx.onEdit(line)}
                actions={rowActions.forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={creditLineViews.table}
                    card={creditLineViews.card}
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>

            <CreditLineDrawer
                open={drawerOpen}
                onOpenChange={setDrawerOpen}
                creditLine={editingLine}
                treasuryAccountId={
                    !editingLine && bankCheckingAccounts.length === 1
                        ? bankCheckingAccounts[0].id
                        : undefined
                }
            />

            {recordActions.dialogs}
        </div>
    )
}
