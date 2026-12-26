"use client"

import { ActionConfirmModal } from "@/components/shared"
import type { BOM } from "@/features/production"

export interface BomRemoval {
    action: "archive" | "delete"
    bom: BOM
}

interface BomRemovalModalProps {
    removal: BomRemoval | null
    onClose: () => void
    onArchive: (id: number) => Promise<unknown>
    onDelete: (id: number) => Promise<unknown>
}

/** Confirma archivar una LdM (deja de ser la vigente y se conserva) o eliminarla del todo. */
export function BomRemovalModal({ removal, onClose, onArchive, onDelete }: BomRemovalModalProps) {
    const isArchive = removal?.action === "archive"
    const name = removal?.bom.name ?? ""
    const noCurrent = "El producto queda sin LdM vigente: si es de entrega inmediata, no se podrá vender hasta elegir otra."
    return (
        <ActionConfirmModal
            open={removal !== null}
            onOpenChange={(open) => { if (!open) onClose() }}
            onConfirm={async () => {
                if (removal?.bom.id != null) await (isArchive ? onArchive : onDelete)(removal.bom.id)
            }}
            title={isArchive ? "Archivar LdM" : "Eliminar LdM"}
            description={isArchive
                ? `¿Archivar «${name}»? ${noCurrent} Se conserva y puedes volver a marcarla como vigente.`
                : `¿Eliminar «${name}»? Esta acción no se puede deshacer.${removal?.bom.active ? ` ${noCurrent}` : ""}`}
            variant={isArchive ? "warning" : "destructive"}
            confirmText={isArchive ? "Archivar" : "Eliminar"}
        />
    )
}
