import { redirect } from "next/navigation"

export default function AccountingSettingsCuadrePage() {
    redirect("/accounting/ledger?modal=settings&tab=cuadre")
}
