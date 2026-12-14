import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { SalesPosLayout } from "@/features/sales"
import { getSalesPosSubTab } from "@/features/sales/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getSalesPosSubTab("cajas")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Puntos de Venta | ERPGrafico" }

export default function PosCajasPage() {
  const createAction = <ToolbarCreateButton label="Nuevo Punto de Venta" href="/sales/pos/cajas?modal=new" />

  return (
    <>
      <SalesPosLayout activeTab="cajas" createAction={createAction} />
    </>
  )
}