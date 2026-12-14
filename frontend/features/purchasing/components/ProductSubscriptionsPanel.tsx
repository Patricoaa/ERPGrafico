"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Section } from "@/components/shared"
import { useGlobalModals } from "@/components/providers"
import { subscriptionEntity, subscriptionViews } from "../entity-view/subscription.entity"
import { useSubscriptions } from "../hooks/useSubscriptions"
import { SubscriptionDrawer } from "./SubscriptionDrawer"

interface ProductSubscriptionsPanelProps {
    productId: number
}

/**
 * Suscripciones de un servicio, en la ficha del producto (ADR-0215). Solo lista: cada una se edita
 * en su propia ficha y «Nueva suscripción» la crea con el servicio ya elegido.
 */
export function ProductSubscriptionsPanel({ productId }: ProductSubscriptionsPanelProps) {
    const { subscriptions, isLoading, isError, refetch } = useSubscriptions(undefined, { productId })
    const { openEntity } = useGlobalModals()
    const [creating, setCreating] = useState(false)
    const collection = useEntityCollection(
        subscriptionEntity,
        { rows: subscriptions, isLoading, error: isError, refetch },
        { pagination: { mode: "none" } },
    )

    return (
        <div className="h-full flex flex-col gap-3">
            <Section.Header
                title="Suscripciones"
                actions={<Section.Action text="Nueva suscripción" icon={Plus} variant="outline" onClick={() => setCreating(true)} />}
            />
            <Collection.Root
                collection={collection}
                label="Suscripciones del servicio"
                onOpen={(sub) => openEntity("inventory.subscription", sub.id, sub)}
            >
                <Collection.View
                    table={subscriptionViews.table}
                    emptyTitle="Sin suscripciones"
                    emptyDescription="Crea una suscripción para que cada período genere su orden de compra."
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
