import type { Metadata } from "next"
import { SubscriptionsClientView } from "@/features/purchasing"
import { ToolbarCreateButton } from "@/components/shared"
import { getPurchasingTab } from "@/features/purchasing/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getPurchasingTab("subscriptions")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Suscripciones | ERPGrafico" }

export default function PurchasingSubscriptionsPage() {
  const createAction = <ToolbarCreateButton label="Nueva Suscripción" href="/purchasing/subscriptions?modal=new" />

  return (
    <>
      <SubscriptionsClientView
        hideHeader
        createAction={createAction}
      />
    </>
  )
}