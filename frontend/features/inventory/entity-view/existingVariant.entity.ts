import { defineEntity } from "@/components/entity-view"

/** Variante activa dentro del modal de variantes, donde se corrigen sus atributos (ADR-0239). */
export interface ExistingVariantRow {
    id: number
    /** Nombre que tendrá al guardar. */
    name: string
    /** Valor de cada atributo, por id de atributo. */
    values: Record<string, number>
    correcting: boolean
    corrected: boolean
}

export const existingVariantEntity = defineEntity<ExistingVariantRow>()((f) => ({
    title: "Variante",
    fields: {
        name: f.text((v) => v.name, { sortable: false, label: "Nombre" }),
        state: f.status((v) => (v.corrected
            ? { status: "CORRECTED", label: "Se corrige", intent: "info" }
            : { status: "EXISTS", label: "Existe", intent: "neutral" }), { sortable: false, label: "Estado" }),
    },
}))
