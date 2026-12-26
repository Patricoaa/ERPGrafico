import type { Metadata } from "next"
import { ToolbarCreateButton } from "@/components/shared"
import { EntriesClientView } from "@/features/accounting"
import { getAccountingTab } from "@/features/accounting/navigation"
import { buildMetadataFromTab } from "@/lib/navigation-helpers"

const tabConfig = getAccountingTab("entries")
export const metadata: Metadata = tabConfig ? buildMetadataFromTab(tabConfig) : { title: "Asientos Contables | ERPGrafico" }

export default function EntriesPage() {
  const createAction = (
    <ToolbarCreateButton label="Nuevo Asiento" href="/accounting/entries?modal=new" />
  )

  return (
    <>
      <EntriesClientView createAction={createAction} />
    </>
  )
}