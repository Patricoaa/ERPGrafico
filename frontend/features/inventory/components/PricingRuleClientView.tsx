"use client"

import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { showApiError } from "@/lib/errors"

import type React from "react"

import { toast } from "sonner"
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { PricingRuleDrawer } from "./pricing/PricingRuleDrawer"
import { pricingRuleActions, type PricingRuleActionsCtx } from "@/features/inventory/pricingRuleActions"
import { usePricingRules, type PricingRule } from "@/features/inventory/hooks/usePricingRules"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { useDeepLinkEntity } from "@/hooks/useDeepLinkEntity"
import { pricingRuleEntity, pricingRuleViews } from "../entity-view/pricingRule.entity"

interface PricingRuleClientViewProps {
    externalOpen?: boolean
    onExternalOpenChange?: (open: boolean) => void
    createAction?: React.ReactNode
}

export function PricingRuleClientView({ externalOpen, onExternalOpenChange, createAction }: PricingRuleClientViewProps) {
    const query = useCollectionQuery(pricingRuleEntity, { sorting: "client" })
    const { search } = query
    const { rules, isLoading, isError, refetch, setPricingRuleActive } = usePricingRules(search.filters)
    const { view, onViewChange } = useCollectionViewMode("inventory.pricingrule")
    const collection = useEntityCollection(pricingRuleEntity, { rows: rules, isLoading, error: isError, refetch, isFiltered: search.isFiltered }, { sorting: query.sorting, groupBy: query.groupBy, pagination: query.groupBy ? { mode: "none" } : { mode: "client" } })

    const panel = useCreatePanelRoute({ resolved: false, external: { open: externalOpen, onOpenChange: onExternalOpenChange } })
    const { openEntity } = useGlobalModals()
    // ADR-0152: cada registro abre su propia pestaña; `?selected` solo es enlace profundo.
    useDeepLinkEntity("inventory.pricingrule")

    const toggleActive = async (item: PricingRule) => {
        try {
            // setPricingRuleActive invalida PRICING_RULES + PRODUCTS_KEYS.
            await setPricingRuleActive({ id: item.id, active: !item.active })
            toast.success(item.active ? "Regla desactivada." : "Regla reactivada.")
        } catch (error) {
            showApiError(error, item.active ? "Error al desactivar la regla." : "Error al reactivar la regla.")
        }
    }

    const actionsCtx: PricingRuleActionsCtx = {
        onEdit: (item) => openEntity("inventory.pricingrule", item.id, item),
        onToggleActive: (item) => { void toggleActive(item) },
    }

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <EntityPanelTab label="inventory.pricingrule" {...panel.tab}>
                {(open) => (
                    <PricingRuleDrawer
                        onSuccess={() => { panel.close(); refetch() }}
                        open={open}
                        onOpenChange={(open: boolean) => {
                            if (!open) panel.close()
                        }}
                    />
                )}
            </EntityPanelTab>

            <Collection.Root
                collection={collection}
                query={query}
                view={view}
                onViewChange={onViewChange}
                actions={pricingRuleActions.forCollection(actionsCtx)}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={pricingRuleViews.table}
                    card={pricingRuleViews.card}
                    emptyTitle="Aún no hay reglas de precio"
                    emptyDescription="Crea reglas para automatizar descuentos y precios por producto o categoría."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
            </Collection.Root>
        </div>
    )
}
