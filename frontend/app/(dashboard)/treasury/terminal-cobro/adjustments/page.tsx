import type { Metadata } from "next"
import { TerminalSettlementAdjustmentsClientView } from "@/features/treasury"
import { getTerminalCobroSubTab } from "@/features/treasury/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getTerminalCobroSubTab("adjustments")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Ajustes de abonos | ERPGrafico" }

export default async function TerminalCobroAdjustmentsPage() {
  return <TerminalSettlementAdjustmentsClientView />
}
