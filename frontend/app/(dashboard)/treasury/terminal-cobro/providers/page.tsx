import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { PaymentHardwareClientView } from "@/features/treasury"
import { getTerminalCobroSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getTerminalCobroSubTab("providers")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Proveedores de terminal de cobro | ERPGrafico" }

export default function TerminalCobroProvidersPage() {
  const createAction = <ToolbarCreateButton label="Nuevo Proveedor" href="/treasury/terminal-cobro/providers?modal=new-provider" />

  return (
    <>
      <PaymentHardwareClientView
        activeTab="providers"
        createAction={createAction}
      />
    </>
  )
}