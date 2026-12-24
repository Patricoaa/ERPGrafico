import { defineEntity } from "@/components/entity-view"
import type { VariantBarcodeRow } from "../utils/variantBarcodes"

/** Código de barras de una variante, en la ficha de su plantilla (ADR-0221). */
export const variantBarcodeEntity = defineEntity<VariantBarcodeRow>()((f) => ({
    title: "Código de barras",
    fields: {
        variant: f.text((r) => r.variant.name, { sortable: false, label: "Variante" }),
        stock: f.number((r) => (r.index === 0 ? r.variant.current_stock ?? 0 : null), { sortable: false, label: "Stock" }),
    },
}))
