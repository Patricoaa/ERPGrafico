import EmployeesPageClient from "./EmployeesPageClient"
import { getHRTab } from "@/features/hr/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getHRTab("employees")
export const metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Nómina de Personal | ERPGrafico" }

export default function EmployeesPage() {
  return <EmployeesPageClient />
}
