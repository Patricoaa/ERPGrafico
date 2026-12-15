import type { Metadata } from "next"
import AuditPageClient from "@/app/(dashboard)/settings/audit/AuditPageClient"

export const metadata: Metadata = {
  title: "Auditoría | Seguridad",
  description: "Trazabilidad completa de acciones y cambios en el sistema",
}

export default function SecurityAuditPage() {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <AuditPageClient />
    </div>
  )
}
