import AbsencesPageClient from "./AbsencesPageClient"
import { getHRTab } from "@/features/hr/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getHRTab("absences")
export const metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Inasistencias y Licencias | ERPGrafico" }

export default function AbsencesPage() {
  return <AbsencesPageClient />
}
