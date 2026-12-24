import { defineEntity } from "@/components/entity-view"
import type { VariantDraft } from "../utils/variantDraft"

const status = (d: VariantDraft) => {
    if (d.current) return { status: "CURRENT", label: "Producto actual", intent: "info" } as const
    return d.restores
        ? { status: "RESTORE", label: "Archivada", intent: "warning" } as const
        : { status: "NEW", label: "Nueva", intent: "success" } as const
}

/** Combinación por crear, en la lista revisada de «Crear variantes» (ADR-0239). */
export const variantDraftEntity = defineEntity<VariantDraft>()((f) => ({
    title: "Variante nueva",
    fields: {
        // Texto y no etiquetas: estas muestran dos valores, y aquí hay que distinguir por el tercero.
        attributes: f.text((d) => d.values.map((v) => v.value).join(" · "), { sortable: false, label: "Combinación" }),
        state: f.status(status, { sortable: false, label: "Estado" }),
    },
}))
