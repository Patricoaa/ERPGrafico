import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { TreasuryAccountsClientView } from "@/features/treasury"
import { getOperacionesSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getOperacionesSubTab("accounts")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Cuentas de Tesorería | ERPGrafico" }

export default function OperacionesAccountsPage() {
  const action = <ToolbarCreateButton label="Nueva Cuenta" href="/treasury/operaciones/accounts?modal=new" />

  return (
    <>
      <TreasuryAccountsClientView activeTab="accounts" createAction={action} />
    </>
  )
}