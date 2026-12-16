import { redirect } from "next/navigation"

/** Los ajustes ahora son una pestaña de Abonos; se conserva la URL por los enlaces guardados. */
export default function TerminalCobroAdjustmentsPage() {
  redirect("/treasury/terminal-cobro/settlements?vista=ajustes")
}
