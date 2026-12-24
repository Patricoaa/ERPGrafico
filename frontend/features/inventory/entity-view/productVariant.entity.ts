import { defineEntity } from "@/components/entity-view"
import type { Product } from "@/types/entities"
import { GAP_LABEL, variantGaps } from "../utils/variantMissing"

/**
 * Variants of a product template, in the product record's Variants tab (ADR-0087): SKU, attribute
 * values, effective price, availability and what each one still lacks. Rows are selected
 * to edit them in the side panel (one or several at once).
 */

const stock = (v: Product) => v.current_stock ?? 0
const fixed = { sortable: false } as const

export const productVariantEntity = defineEntity<Product>()((f) => ({
    title: "Variante",
    fields: {
        sku: f.code((v) => v.internal_code || v.code || "Sin SKU", { ...fixed, label: "SKU" }),
        name: f.text((v) => v.name, { ...fixed, label: "Variante" }),
        attributes: f.tags((v) => (v.attribute_values_data ?? []).map((av) => String(av.value)), { ...fixed, label: "Atributos" }),
        // Bruto de lista (ADR-0151); un precio abierto no tiene monto.
        price: f.money((v) => (v.list_price_gross == null ? null : Number(v.list_price_gross)), { ...fixed, label: "Precio c/IVA" }),
        missing: f.tags((v) => variantGaps(v).map((gap) => GAP_LABEL[gap]), { ...fixed, label: "Falta" }),
        availability: f.status((v) => {
            // Made to order without a BOM: available on demand, not from stock.
            if (!v.has_active_bom && v.product_type === "MANUFACTURABLE") {
                return { status: "ON_DEMAND", label: "Disponible", intent: "primary" }
            }
            return { status: stock(v) > 0 ? "IN_STOCK" : "OUT_OF_STOCK", label: `Stock: ${stock(v)}`, intent: stock(v) > 0 ? "success" : "destructive" }
        }, { ...fixed, label: "Disp." }),
    },
}))

export const productVariantViews = productVariantEntity.views({
    table: { columns: ["name", "sku", "attributes", "price", "availability", "missing"], primary: "name" },
})
