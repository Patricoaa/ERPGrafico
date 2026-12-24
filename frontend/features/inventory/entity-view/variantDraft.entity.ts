import { defineEntity } from "@/components/entity-view"
import type { VariantDraft } from "../utils/variantDraft"

/** Combinación por crear, en la lista revisada de «Crear variantes» (ADR-0239). */
export const variantDraftEntity = defineEntity<VariantDraft>()((f) => ({
    title: "Variante nueva",
    fields: {
        attributes: f.tags((d) => d.values.map((v) => v.value), { sortable: false, label: "Combinación" }),
        state: f.status((d) => (d.restores
            ? { status: "RESTORE", label: "Se restaura", intent: "info" }
            : { status: "NEW", label: "Nueva", intent: "success" }), { sortable: false, label: "Al guardar" }),
    },
}))
