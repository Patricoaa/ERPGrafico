import type { Metadata } from "next"
import { TerminalSettlementsClientView } from "@/features/treasury"
import { getTerminalCobroSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getTerminalCobroSubTab("settlements")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Abonos del terminal de cobro | ERPGrafico" }

export default async function TerminalCobroSettlementsPage() {
  return <TerminalSettlementsClientView />
}
