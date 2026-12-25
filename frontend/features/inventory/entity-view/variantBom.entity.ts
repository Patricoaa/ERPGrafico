import { defineEntity } from "@/components/entity-view"
import type { BOM } from "@/features/production"

/** Una variante con su LdM vigente, en la pestaña Fabricación de su plantilla (#851). */
export interface VariantBomRow {
    id: number
    name: string
    bom?: BOM
    /** Entrega inmediata: sin LdM no se puede vender. */
    required: boolean
    /** La fila de la plantilla: su LdM sirve de modelo para copiar y no se fabrica. */
    model?: boolean
    /** Todas sus versiones, la vigente primero. */
    versions?: BOM[]
}

const fixed = { sortable: false } as const

export const variantBomEntity = defineEntity<VariantBomRow>()((f) => ({
    title: "LdM de la variante",
    fields: {
        name: f.text((r) => r.name, { ...fixed, label: "Variante" }),
        status: f.status((r) => r.model
            ? { status: "MODEL", label: "Modelo", intent: "neutral" }
            : r.bom
            ? { status: "ACTIVE", label: "Vigente", intent: "success" }
            : r.required
                ? { status: "MISSING", label: "Falta", intent: "warning" }
                : { status: "NONE", label: "Sin LdM", intent: "neutral" }, { ...fixed, label: "Estado" }),
        bom: f.text((r) => r.bom?.name ?? null, { ...fixed, label: "LdM vigente" }),
        components: f.number((r) => r.bom?.lines_count ?? null, { ...fixed, label: "Componentes" }),
        cost: f.money((r) => r.bom?.total_cost ?? null, { ...fixed, label: "Costo de la LdM" }),
    },
}))

export const variantBomViews = variantBomEntity.views({
    table: { columns: ["name", "bom", "components", "cost", "status"], primary: "name" },
})
