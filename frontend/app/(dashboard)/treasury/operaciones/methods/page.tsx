import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { TreasuryAccountsClientView } from "@/features/treasury"
import { getOperacionesSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getOperacionesSubTab("methods")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Métodos de Pago | ERPGrafico" }

export default function OperacionesMethodsPage() {
  const action = <ToolbarCreateButton label="Nuevo Método" href="/treasury/operaciones/methods?modal=new" />

  return (
    <>
      <TreasuryAccountsClientView activeTab="methods" createAction={action} />
    </>
  )
}