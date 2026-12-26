import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { TreasuryMovementsClientView } from "@/features/treasury"
import { getOperacionesSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getOperacionesSubTab("movements")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Movimientos de Tesorería | ERPGrafico" }

export default function OperacionesMovementsPage() {
  const createAction = (
    <ToolbarCreateButton label="Nuevo Movimiento" href="/treasury/operaciones/movements?modal=new" />
  )

  return (
    <>
      <TreasuryMovementsClientView createAction={createAction} />
    </>
  )
}