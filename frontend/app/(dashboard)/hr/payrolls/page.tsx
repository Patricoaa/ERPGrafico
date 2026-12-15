import PayrollsPageClient from "./PayrollsPageClient"
import { getHRTab } from "@/features/hr/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getHRTab("payrolls")
export const metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Liquidaciones | ERPGrafico" }

export default function PayrollsPage() {
  return <PayrollsPageClient />
}
