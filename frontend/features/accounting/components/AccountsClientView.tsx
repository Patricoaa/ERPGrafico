"use client"

import { EntityPanelTab } from "@/components/providers"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import React, { lazy, Suspense } from "react"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { useAccounts } from "@/features/accounting/hooks/useAccounts"
import { useRecordActions } from "@/features/_shared"
import { useAccountRecordActions } from "../hooks/useAccountRecordActions"
import { accountActions } from "./accountActions"
import { buildAccountTree } from "../utils/accountTree"
import { accountEntity, accountViews } from "../entity-view/account.entity"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const AccountDrawer = lazy(() =>
    import("@/features/finance").then((m) => ({ default: m.AccountDrawer })),
)

interface AccountsClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function AccountsClientView({ externalOpen, onExternalOpenChange, createAction }: AccountsClientViewProps) {
    const query = useCollectionQuery(accountEntity, { sorting: "client" })
    const { search } = query
    const { accounts: flatAccounts, isLoading, isError, refetch } = useAccounts({ filters: query.params })

    const accounts = React.useMemo(() => {
        if (flatAccounts.length > 0) {
            return buildAccountTree(flatAccounts)
        }
        return []
    }, [flatAccounts])

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useAccountRecordActions()
    const { forCollection } = useRecordActions(accountActions, recordActions.ctx, "accounting.account")
    // ADR-0152: cada cuenta abre su propia pestaña; esta pestaña de página solo crea.
    const panel = useCreatePanelRoute({
        external: { open: externalOpen, onOpenChange: (open) => { onExternalOpenChange?.(open) } },
    })


    // The whole chart in one page (it is a tree: pages would split branches by top-level count).
    const collection = useEntityCollection(
        accountEntity,
        { rows: accounts, isLoading, error: isError, refetch, isFiltered: search.isFiltered },
        { rowTone: (r) => (r.is_active ? null : "muted"), pagination: { mode: "none" }, sorting: query.sorting },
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
                    <Suspense fallback={null}>
                        <AccountDrawer
                            accounts={flatAccounts}
                            onSuccess={() => {
                                refetch()
                            }}
                            open={open}
                            onOpenChange={(open) => { if (!open) panel.close() }}
                        />
                    </Suspense>
                )}
            </EntityPanelTab>

            {recordActions.dialogs}
        </div>
    )
}
