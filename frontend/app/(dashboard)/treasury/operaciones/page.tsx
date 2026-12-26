import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { TreasuryMovementsClientView } from "@/features/treasury"
import { getTreasuryTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getTreasuryTab("operaciones")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Operaciones de Tesorería | ERPGrafico" }

export default function OperacionesPage() {
  const createAction = (
    <ToolbarCreateButton label="Nuevo Movimiento" href="/treasury/operaciones/movements?modal=new" />
  )

  return (
    <>
      <TreasuryMovementsClientView createAction={createAction} />
    </>
  )
}