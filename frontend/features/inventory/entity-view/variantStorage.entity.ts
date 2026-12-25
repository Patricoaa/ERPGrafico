import { defineEntity } from "@/components/entity-view"
import type { Product } from "@/types/entities"

/** Existencias y códigos de una variante, en la ficha de su plantilla (#851). */
export interface VariantStorageRow {
    key: string
    variant: Product
    /** Códigos vigentes (los guardados con lo editado). */
    codes: string[]
}

export const variantStorageEntity = defineEntity<VariantStorageRow>()((f) => ({
    title: "Variante",
    fields: {
        name: f.text((r) => r.variant.variant_display_name || r.variant.name, { sortable: false, label: "Nombre" }),
        more: f.text((r) => (r.codes.filter((c) => c.trim() !== "").length > 1 ? `+${r.codes.filter((c) => c.trim() !== "").length - 1}` : ""), { sortable: false, label: "Más" }),
        onHand: f.number((r) => r.variant.current_stock ?? 0, { sortable: false, label: "A mano" }),
        reserved: f.number((r) => r.variant.qty_reserved ?? 0, { sortable: false, label: "Reservado" }),
        available: f.number((r) => (r.variant.current_stock ?? 0) - (r.variant.qty_reserved ?? 0), { sortable: false, label: "Disponible" }),
    },
}))
