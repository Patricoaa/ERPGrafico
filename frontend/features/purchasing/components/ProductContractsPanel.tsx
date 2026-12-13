"use client"

import { useState } from "react"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { PageHeaderButton } from "@/components/shared"
import { useGlobalModals } from "@/components/providers"
import { subscriptionEntity, subscriptionViews } from "../entity-view/subscription.entity"
import { useSubscriptions } from "../hooks/useSubscriptions"
import { SubscriptionDrawer } from "./SubscriptionDrawer"

interface ProductContractsPanelProps {
    productId: number
}

/**
 * Contratos recurrentes de un servicio, en la ficha del producto (ADR-0215). Solo lista: cada
 * contrato se edita en su propia ficha y «Nuevo contrato» lo crea con el servicio ya elegido.
 */
export function ProductContractsPanel({ productId }: ProductContractsPanelProps) {
    const { subscriptions, isLoading, isError, refetch } = useSubscriptions(undefined, { productId })
    const { openEntity } = useGlobalModals()
    const [creating, setCreating] = useState(false)
    const collection = useEntityCollection(
        subscriptionEntity,
        { rows: subscriptions, isLoading, error: isError, refetch },
        { pagination: { mode: "none" } },
    )
    const createAction = <PageHeaderButton onClick={() => setCreating(true)} iconName="plus" circular title="Nuevo contrato" />

    return (
        <div className="h-full flex flex-col">
            <Collection.Root
                collection={collection}
                label="Contratos del servicio"
                onOpen={(sub) => openEntity("inventory.subscription", sub.id, sub)}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={subscriptionViews.table}
                    emptyTitle="Sin contratos"
                    emptyDescription="Crea un contrato para que cada período genere su orden de compra."
                    emptyAction={createAction}
                />
            </Collection.Root>
            <SubscriptionDrawer
                open={creating}
                onOpenChange={setCreating}
                subscription={null}
                productId={productId}
                onSaved={() => refetch()}
            />
        </div>
    )
}
