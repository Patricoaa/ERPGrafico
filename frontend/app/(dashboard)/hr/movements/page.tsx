import MovementsPageClient from "./MovementsPageClient"
import { getHRTab } from "@/features/hr/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getHRTab("movements")
export const metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Movimientos con Empleados | ERPGrafico" }

export default function MovementsPage() {
  return <MovementsPageClient />
}
