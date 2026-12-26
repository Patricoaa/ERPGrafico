"use client"

import type React from "react";
import { useState, useEffect, useEffectEvent } from "react"
import { useTreasuryAccounts } from "../hooks/useTreasuryAccounts"
import { treasuryAccountActions } from "../treasuryAccountActions"
import { useRecordActions } from "@/features/_shared"
import { useTreasuryAccountRecordActions } from "../hooks/useTreasuryAccountRecordActions"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { treasuryAccountEntity, treasuryAccountViews } from "../entity-view/treasuryAccount.entity"

import { Tabs, TabsContent } from "@/components/ui/tabs"
import { BankCenterClientView } from "./BankCenterClientView"
import { PaymentMethodClientView } from "./PaymentMethodClientView"
import { TreasuryAccountWizard } from "./TreasuryAccountWizard"

import { FadeIn } from '@/components/shared'

import { useRouter, usePathname, useSearchParams } from "next/navigation"

/** Search group keys → entity field ids (grouping uses the formatted cell text). */


interface TreasuryAccountsClientViewProps {
    activeTab: string
    createAction?: React.ReactNode
}

export const TreasuryAccountsClientView: React.FC<TreasuryAccountsClientViewProps> = ({ activeTab, createAction }) => {
    const query = useCollectionQuery(treasuryAccountEntity, { sorting: "client" })
    const { search, groupBy } = query
    const { accounts, isLoading, isRefetching, isError, refetch } = useTreasuryAccounts({ filters: query.params })
    const { view, onViewChange } = useCollectionViewMode("treasury.treasuryaccount", "card")
    const [isBankModalOpen, setIsBankModalOpen] = useState(false)
    const [isMethodModalOpen, setIsMethodModalOpen] = useState(false)
    const [isLocalAccountModalOpen, setIsLocalAccountModalOpen] = useState(false)


    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const externalOpen = searchParams.get("modal") === "new"


    const handleCloseModal = () => {
        setIsBankModalOpen(false)
        setIsMethodModalOpen(false)
        setIsLocalAccountModalOpen(false)

        if (externalOpen || searchParams.get("modal")) {
            const params = new URLSearchParams(searchParams.toString())
            params.delete("modal")
            router.replace(`${pathname}?${params.toString()}`, { scroll: false })
        }
    }

    const handleExternalAction = () => {
        switch (activeTab) {
            case "accounts":
                setIsLocalAccountModalOpen(true)
                break
            case "banks":
                setIsBankModalOpen(true)
                break
            case "methods":
                setIsMethodModalOpen(true)
                break
        }
    }

    const onExternalOpen = useEffectEvent(() => handleExternalAction())

    // T-105: cancelAnimationFrame cleanup prevents setState on unmounted component
    useEffect(() => {
        if (externalOpen) {
            const handle = requestAnimationFrame(() => onExternalOpen())
            return () => cancelAnimationFrame(handle)
        }
    }, [externalOpen])

    // Same definition, confirmation and permission as the drawer's ⋮ (ADR-0171).
    const recordActions = useTreasuryAccountRecordActions()
    const { forCollection } = useRecordActions(treasuryAccountActions, recordActions.ctx, "treasury.treasuryaccount")

    const collection = useEntityCollection(
        treasuryAccountEntity,
        { rows: accounts, isLoading, isRefetching, error: isError, refetch, isFiltered: search.isFiltered },
        { rowTone: (r) => (r.is_active ? null : "muted"), pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 20 }, groupBy, sorting: query.sorting },
    )

    return (
        <>
        <Tabs value={activeTab} className="flex-1 min-h-0 flex flex-col">
            <TabsContent value="accounts" className="mt-0 outline-none flex-1 min-h-0 flex flex-col">
                <Collection.Root
                    collection={collection}
                    query={query}
                    view={view}
                    onViewChange={onViewChange}
                    actions={forCollection}
                >
                    <Collection.Toolbar action={activeTab === "accounts" ? createAction : undefined} />
                    <Collection.View
                        table={treasuryAccountViews.table}
                        card={treasuryAccountViews.card}
                        emptyTitle="Aún no hay cuentas de tesorería"
                        emptyDescription="Crea cuentas de caja o banco para registrar y controlar tus fondos."
                        emptyAction={activeTab === "accounts" ? createAction : undefined}
                        onResetFilters={search.clearAll}
                    />
                </Collection.Root>
            </TabsContent>

            <TabsContent value="banks" className="mt-0 outline-none flex-1 min-h-0 flex flex-col">
                <FadeIn className="h-full">
                    <BankCenterClientView
                        externalOpen={isBankModalOpen || (activeTab === "banks" && externalOpen)}
                        onOpenChange={(open) => {
                            if (!open) {
                                handleCloseModal()
                            } else {
                                setIsBankModalOpen(true)
                            }
                        }}
                        createAction={activeTab === "banks" ? createAction : undefined}
                    />
                </FadeIn>
            </TabsContent>

            <TabsContent value="methods" className="mt-0 outline-none flex-1 min-h-0 flex flex-col">
                <FadeIn className="h-full">
                    <PaymentMethodClientView
                        externalOpen={isMethodModalOpen || (activeTab === "methods" && externalOpen)}
                        onOpenChange={(open) => {
                            if (!open) {
                                handleCloseModal()
                            } else {
                                setIsMethodModalOpen(true)
                            }
                        }}
                        createAction={activeTab === "methods" ? createAction : undefined}
                    />
                </FadeIn>
            </TabsContent>

        </Tabs>

        {recordActions.dialogs}

        <TreasuryAccountWizard
            open={isLocalAccountModalOpen}
            onOpenChange={(open) => {
                if (!open) {
                    setIsLocalAccountModalOpen(false)
                    if (searchParams.get("modal")) {
                        const params = new URLSearchParams(searchParams.toString())
                        params.delete("modal")
                        router.replace(`${pathname}?${params.toString()}`, { scroll: false })
                    }
                }
            }}
            onSuccess={() => {
                setIsLocalAccountModalOpen(false)
                refetch()
                const params = new URLSearchParams(searchParams.toString())
                params.delete("modal")
                router.replace(`${pathname}?${params.toString()}`, { scroll: false })
            }}
        />
        </>
    )
}

export default TreasuryAccountsClientView
