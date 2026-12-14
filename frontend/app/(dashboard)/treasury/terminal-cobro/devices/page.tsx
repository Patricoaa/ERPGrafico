import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { PaymentHardwareClientView } from "@/features/treasury"
import { getTerminalCobroSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getTerminalCobroSubTab("devices")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Terminales de cobro | ERPGrafico" }

export default function TerminalCobroDevicesPage() {
  const createAction = <ToolbarCreateButton label="Nuevo terminal de cobro" href="/treasury/terminal-cobro/devices?modal=new-device" />

  return (
    <>
      <PaymentHardwareClientView
        activeTab="devices"
        createAction={createAction}
      />
    </>
  )
}