"use client"

import { EntityPanelTab } from "@/components/providers"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import React, { useState } from "react"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { AccountDrawer } from "@/features/finance"
import { useAccounts } from "@/features/accounting/hooks/useAccounts"
import { useRecordActions } from "@/features/_shared"
import { useAccountRecordActions } from "../hooks/useAccountRecordActions"
import { accountActions } from "./accountActions"
import { buildAccountTree } from "../utils/accountTree"
import { accountEntity, accountViews } from "../entity-view/account.entity"

interface AccountsClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function AccountsClientView({ externalOpen, onExternalOpenChange, createAction }: AccountsClientViewProps) {
    const query = useCollectionQuery(accountEntity, { sorting: "client" })
    const { search } = query
    const { accounts: flatAccounts, isLoading, isError, refetch } = useAccounts({ filters: query.params })
    const [formParentId, setFormParentId] = useState<string | null>(null)

    const accounts = React.useMemo(() => {
        if (flatAccounts.length > 0) {
            return buildAccountTree(flatAccounts)
        }
        return []
    }, [flatAccounts])

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useAccountRecordActions()
    const { forCollection } = useRecordActions(accountActions, recordActions.ctx, "accounting.account")
    // ADR-0152: cada cuenta abre su propia pestaña; esta pestaña de página solo crea (con cuenta padre).
    const panel = useCreatePanelRoute({
        external: { open: externalOpen, onOpenChange: (open) => { onExternalOpenChange?.(open); if (!open) setFormParentId(null) } },
    })


    // The whole chart in one page (it is a tree: pages would split branches by top-level count).
    const collection = useEntityCollection(
        accountEntity,
        { rows: accounts, isLoading, error: isError, refetch, isFiltered: search.isFiltered },
        { pagination: { mode: "none" }, sorting: query.sorting },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <Collection.Root
                collection={collection}
                query={query}
                actions={forCollection}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={accountViews.table}
                    emptyTitle="Aún no hay cuentas contables"
                    emptyDescription="El plan de cuentas se crea en la configuración inicial; también puedes agregar cuentas manualmente."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>

            <EntityPanelTab label="accounting.account" {...panel.tab}>
                {(open) => (
                    <AccountDrawer
                        accounts={flatAccounts}
                        parentId={formParentId || undefined}
                        onSuccess={() => {
                            refetch()
                        }}
                        open={open}
                        onOpenChange={(open) => { if (!open) panel.close() }}
                    />
                )}
            </EntityPanelTab>

            {recordActions.dialogs}
        </div>
    )
}
